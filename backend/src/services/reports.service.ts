import { Prisma, PrismaClient } from '@prisma/client';
import { assessRetailProductRisks } from './risk-assessment.analytics';

const prisma = new PrismaClient();

export class ReportsService {
  async getRetailRiskAssessment(businessId: number, branchId: number | undefined, periodDays: number) {
    const today = new Date();
    const currentStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - periodDays + 1);
    const previousStart = new Date(currentStart);
    previousStart.setDate(previousStart.getDate() - periodDays);
    const endExclusive = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const branchFilter = branchId ? Prisma.sql`AND s.branch_id = ${branchId}` : Prisma.empty;
    const discountedLineRevenue = Prisma.sql`
      CASE
        WHEN s.subtotal > 0 THEN GREATEST(0, si.total_price * (1 - s.discount_amount / s.subtotal))
        ELSE si.total_price
      END
    `;

    type ProductSalesRow = {
      productId: number | bigint;
      unitsSold: number | bigint | null;
      revenue: Prisma.Decimal | number | null;
      previousRevenue: Prisma.Decimal | number | null;
    };

    const [products, salesRows, business] = await Promise.all([
      prisma.product.findMany({
        where: { businessId, status: 'active' },
        select: {
          id: true,
          name: true,
          sku: true,
          unit: true,
          costPrice: true,
          sellingPrice: true,
          reorderLevel: true,
          currentStock: true,
          category: { select: { name: true } },
          inventory: {
            where: branchId ? { branchId } : undefined,
            select: { quantity: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.$queryRaw<ProductSalesRow[]>(Prisma.sql`
        SELECT
          si.product_id AS productId,
          SUM(CASE WHEN s.sale_date >= ${currentStart} THEN si.quantity ELSE 0 END) AS unitsSold,
          SUM(CASE WHEN s.sale_date >= ${currentStart} THEN ${discountedLineRevenue} ELSE 0 END) AS revenue,
          SUM(CASE WHEN s.sale_date < ${currentStart} THEN ${discountedLineRevenue} ELSE 0 END) AS previousRevenue
        FROM sales s
        JOIN sale_items si ON si.sale_id = s.id AND si.business_id = s.business_id
        WHERE s.business_id = ${businessId}
          AND s.status = 'completed'
          AND s.sale_date >= ${previousStart}
          AND s.sale_date < ${endExclusive}
          ${branchFilter}
        GROUP BY si.product_id
      `),
      prisma.business.findUnique({
        where: { id: businessId },
        select: { name: true, currency: true },
      }),
    ]);

    const salesByProduct = new Map(salesRows.map((row) => [
      Number(row.productId),
      {
        unitsSold: Number(row.unitsSold ?? 0),
        revenue: Number(row.revenue ?? 0),
        previousRevenue: Number(row.previousRevenue ?? 0),
      },
    ]));

    const productRisks = assessRetailProductRisks(products.map((product) => {
      const sales = salesByProduct.get(product.id);
      const currentStock = branchId
        ? product.inventory.reduce((total, item) => total + item.quantity, 0)
        : product.inventory.length > 0
          ? product.inventory.reduce((total, item) => total + item.quantity, 0)
          : product.currentStock;

      return {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        categoryName: product.category?.name ?? null,
        unit: product.unit,
        currentStock,
        reorderLevel: product.reorderLevel,
        costPrice: Number(product.costPrice),
        sellingPrice: Number(product.sellingPrice),
        unitsSold: sales?.unitsSold ?? 0,
        revenue: sales?.revenue ?? 0,
        previousRevenue: sales?.previousRevenue ?? 0,
      };
    }), periodDays);

    const hasMissingSalesCost = productRisks.some((product) => product.revenue > 0 && product.costPrice <= 0);
    const hasMissingStockCost = productRisks.some((product) => product.currentStock > 0 && product.costPrice <= 0);
    const productsWithCost = productRisks.filter((product) => product.costPrice > 0);

    return {
      generatedAt: new Date().toISOString(),
      periodDays,
      business: {
        name: business?.name ?? '',
        currency: business?.currency ?? 'USD',
      },
      summary: {
        activeProducts: productRisks.length,
        productsNeedingAttention: productRisks.filter((product) => product.riskLevel !== 'low').length,
        highRiskProducts: productRisks.filter((product) => product.riskLevel === 'high').length,
        lowStockProducts: productRisks.filter((product) => product.reorderLevel > 0 && product.currentStock <= product.reorderLevel).length,
        slowMovingProducts: productRisks.filter((product) => product.riskReasons.some((reason) => reason.includes('sales were recorded') || reason.includes('below the'))).length,
        decliningProducts: productRisks.filter((product) => product.riskReasons.some((reason) => reason.includes('fell by at least'))).length,
        salesRevenue: productRisks.reduce((total, product) => total + product.revenue, 0),
        estimatedGrossProfit: hasMissingSalesCost
          ? null
          : productRisks.reduce((total, product) => total + (product.estimatedGrossProfit ?? 0), 0),
        stockValueAtCost: hasMissingStockCost
          ? null
          : productRisks.reduce((total, product) => total + (product.stockValueAtCost ?? 0), 0),
        costPricedProducts: productsWithCost.length,
      },
      products: productRisks.sort((left, right) => {
        const riskOrder = { high: 0, medium: 1, low: 2 };
        const riskDifference = riskOrder[left.riskLevel] - riskOrder[right.riskLevel];
        if (riskDifference !== 0) return riskDifference;
        const capitalDifference = (right.stockValueAtCost ?? 0) - (left.stockValueAtCost ?? 0);
        if (capitalDifference !== 0) return capitalDifference;
        return right.unitsSold - left.unitsSold;
      }),
      limitations: [
        'Profit and stock values are estimates using each product’s currently recorded cost price. Historical purchase costs are not stored against each sale, so this is not FIFO or weighted-average accounting.',
        'Risk signals are transparent rules for review, not guarantees or automatic purchasing instructions. Verify records, seasonality, supplier lead times, and product condition before acting.',
        'Damaged or expired stock cannot be identified unless it has been recorded as a stock movement.',
      ],
    };
  }

  // ============ DASHBOARD OVERVIEW ============

  async getDashboardMetrics(businessId: number, branchId?: number) {
    const where = { businessId, ...(branchId ? { branchId } : {}) };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const openInvoiceWhere = {
      ...where,
      status: { in: ['sent', 'partial', 'overdue'] },
      balance: { gt: 0 },
    } satisfies Prisma.InvoiceWhereInput;

    const [
      totalCustomers,
      totalSuppliers,
      totalProducts,
      totalEmployees,
      todaySales,
      monthSales,
      pendingOrders,
      overdueInvoices,
      lowStockProducts,
      pendingExpenses,
      outstandingInvoices,
      overdueInvoiceBalances,
      pendingExpenseBalances,
      recentSales,
      lowStockItems,
      business,
    ] = await Promise.all([
      prisma.customer.count({ where: { businessId, status: 'active' } }),
      prisma.supplier.count({ where: { businessId, status: 'active' } }),
      prisma.product.count({ where: { businessId, status: 'active' } }),
      prisma.employee.count({ where: { businessId, status: 'active' } }),
      
      prisma.sale.aggregate({
        where: { ...where, saleDate: { gte: today }, status: 'completed' },
        _sum: { totalAmount: true },
        _count: true,
      }),
      
      prisma.sale.aggregate({
        where: { ...where, saleDate: { gte: thisMonth }, status: 'completed' },
        _sum: { totalAmount: true },
        _count: true,
      }),
      
      prisma.order.count({
        where: { ...where, orderStatus: { in: ['pending', 'confirmed'] } },
      }),
      
      prisma.invoice.count({
        where: { ...openInvoiceWhere, dueDate: { lt: today } },
      }),
      
      prisma.product.count({
        where: { 
          businessId, 
          status: 'active',
          currentStock: { lte: prisma.product.fields.reorderLevel },
        },
      }),
      
      prisma.expense.count({
        where: { ...where, approvalStatus: 'pending' },
      }),
      prisma.invoice.aggregate({
        where: openInvoiceWhere,
        _sum: { balance: true },
      }),
      prisma.invoice.aggregate({
        where: { ...openInvoiceWhere, dueDate: { lt: today } },
        _sum: { balance: true },
      }),
      prisma.expense.aggregate({
        where: { ...where, approvalStatus: 'pending' },
        _sum: { amount: true },
      }),
      prisma.sale.findMany({
        where,
        orderBy: { saleDate: 'desc' },
        take: 5,
        select: {
          id: true,
          saleNumber: true,
          saleDate: true,
          totalAmount: true,
          status: true,
          paymentStatus: true,
          customer: { select: { fullName: true } },
        },
      }),
      prisma.product.findMany({
        where: {
          businessId,
          status: 'active',
          currentStock: { lte: prisma.product.fields.reorderLevel },
        },
        orderBy: { currentStock: 'asc' },
        take: 5,
        select: {
          id: true,
          name: true,
          productCode: true,
          currentStock: true,
          reorderLevel: true,
          unit: true,
        },
      }),
      prisma.business.findUnique({
        where: { id: businessId },
        select: { name: true, currency: true },
      }),
    ]);

    return {
      business: {
        name: business?.name ?? '',
        currency: business?.currency ?? 'USD',
      },
      counts: {
        customers: totalCustomers,
        suppliers: totalSuppliers,
        products: totalProducts,
        employees: totalEmployees,
        pendingOrders,
        overdueInvoices,
        lowStockProducts,
        pendingExpenses,
      },
      sales: {
        today: {
          amount: Number(todaySales._sum.totalAmount || 0),
          count: todaySales._count,
        },
        thisMonth: {
          amount: Number(monthSales._sum.totalAmount || 0),
          count: monthSales._count,
        },
      },
      finances: {
        outstandingInvoiceBalance: Number(outstandingInvoices._sum?.balance || 0),
        overdueInvoiceBalance: Number(overdueInvoiceBalances._sum?.balance || 0),
        pendingExpensesAmount: Number(pendingExpenseBalances._sum.amount || 0),
      },
      recentSales: recentSales.map((sale) => ({
        id: sale.id,
        saleNumber: sale.saleNumber,
        saleDate: sale.saleDate,
        totalAmount: Number(sale.totalAmount),
        status: sale.status,
        paymentStatus: sale.paymentStatus,
        customerName: sale.customer?.fullName ?? 'Walk-in customer',
      })),
      lowStockItems,
    };
  }

  // ============ SALES REPORTS ============

  async getSalesReport(businessId: number, startDate: string, endDate: string, branchId?: number) {
    const where: any = {
      businessId,
      saleDate: {
        gte: new Date(startDate),
        lte: new Date(endDate),
      },
      status: { not: 'cancelled' },
    };
    if (branchId) where.branchId = branchId;

    const [sales, summary] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: {
          branch: { select: { name: true } },
          customer: { select: { fullName: true, customerCode: true } },
          user: { select: { email: true } },
        },
        orderBy: { saleDate: 'desc' },
      }),
      
      prisma.sale.aggregate({
        where,
        _sum: { 
          subtotal: true, 
          discountAmount: true, 
          taxAmount: true, 
          totalAmount: true,
          paidAmount: true,
        },
        _count: true,
      }),
    ]);

    // Group by payment method
    const byPaymentMethod = await prisma.sale.groupBy({
      by: ['paymentMethod'],
      where,
      _sum: { totalAmount: true },
      _count: true,
    });

    // Daily breakdown
    const dailySales = await prisma.$queryRaw<Array<{ date: Date; total: number; count: number }>>`
      SELECT 
        DATE(sale_date) as date,
        SUM(total_amount) as total,
        COUNT(*) as count
      FROM sales
      WHERE business_id = ${businessId}
        AND sale_date BETWEEN ${new Date(startDate)} AND ${new Date(endDate)}
        AND status != 'cancelled'
        ${branchId ? prisma.$queryRaw`AND branch_id = ${branchId}` : prisma.$queryRaw``}
      GROUP BY DATE(sale_date)
      ORDER BY date ASC
    `;

    return {
      sales,
      summary: {
        totalSales: summary._count,
        subtotal: summary._sum.subtotal || 0,
        discount: summary._sum.discountAmount || 0,
        tax: summary._sum.taxAmount || 0,
        total: summary._sum.totalAmount || 0,
        paid: summary._sum.paidAmount || 0,
        balance: (Number(summary._sum.totalAmount || 0) - Number(summary._sum.paidAmount || 0)),
      },
      byPaymentMethod: byPaymentMethod.map(pm => ({
        method: pm.paymentMethod,
        total: pm._sum.totalAmount || 0,
        count: pm._count,
      })),
      dailyBreakdown: dailySales,
    };
  }

  async getTopSellingProducts(businessId: number, startDate: string, endDate: string, limit: number = 10) {
    const topProducts = await prisma.$queryRaw<Array<{
      product_id: number;
      product_name: string;
      sku: string;
      total_quantity: number;
      total_amount: number;
      sales_count: number;
    }>>`
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.sku,
        SUM(si.quantity) as total_quantity,
        SUM(si.total_price) as total_amount,
        COUNT(DISTINCT si.sale_id) as sales_count
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id
      JOIN products p ON si.product_id = p.id
      WHERE s.business_id = ${businessId}
        AND s.sale_date BETWEEN ${new Date(startDate)} AND ${new Date(endDate)}
        AND s.status != 'cancelled'
      GROUP BY p.id, p.name, p.sku
      ORDER BY total_quantity DESC
      LIMIT ${limit}
    `;

    return topProducts;
  }

  // ============ FINANCIAL REPORTS ============

  async getFinancialSummary(businessId: number, startDate: string, endDate: string) {
    const dateFilter = {
      gte: new Date(startDate),
      lte: new Date(endDate),
    };

    const [revenue, expenses, payments, invoices] = await Promise.all([
      // Revenue from sales
      prisma.sale.aggregate({
        where: {
          businessId,
          saleDate: dateFilter,
          status: { not: 'cancelled' },
        },
        _sum: { totalAmount: true },
      }),
      
      // Approved expenses
      prisma.expense.aggregate({
        where: {
          businessId,
          expenseDate: dateFilter,
          approvalStatus: 'approved',
        },
        _sum: { amount: true },
      }),
      
      // Payments received
      prisma.payment.aggregate({
        where: {
          businessId,
          paymentDate: dateFilter,
          status: 'successful',
        },
        _sum: { amount: true },
      }),
      
      // Outstanding invoices
      prisma.invoice.aggregate({
        where: {
          businessId,
          status: { in: ['sent', 'partial'] },
        },
        _sum: { balance: true },
      }),
    ]);

    const totalRevenue = Number(revenue._sum.totalAmount || 0);
    const totalExpenses = Number(expenses._sum.amount || 0);
    const profit = totalRevenue - totalExpenses;
    const profitMargin = totalRevenue > 0 ? (profit / totalRevenue) * 100 : 0;

    return {
      revenue: totalRevenue,
      expenses: totalExpenses,
      profit,
      profitMargin: profitMargin.toFixed(2),
      paymentsReceived: Number(payments._sum.amount || 0),
      outstandingInvoices: Number(invoices._sum.balance || 0),
    };
  }

  async getIncomeStatement(businessId: number, startDate: string, endDate: string) {
    const dateFilter = { gte: new Date(startDate), lte: new Date(endDate) };

    // Get revenue by account type
    const revenueAccounts = await prisma.account.findMany({
      where: { businessId, accountType: 'revenue', isActive: true },
      include: {
        journalEntries: {
          where: {
            entryDate: dateFilter,
            status: 'posted',
          },
        },
      },
    });

    // Get expense by account type
    const expenseAccounts = await prisma.account.findMany({
      where: { businessId, accountType: 'expense', isActive: true },
      include: {
        journalEntries: {
          where: {
            entryDate: dateFilter,
            status: 'posted',
          },
        },
      },
    });

    const calculateTotal = (accounts: any[]) => {
      return accounts.reduce((total, account) => {
        const accountTotal = account.journalEntries.reduce((sum: number, entry: any) => {
          return sum + Number(entry.credit) - Number(entry.debit);
        }, 0);
        return total + accountTotal;
      }, 0);
    };

    const totalRevenue = calculateTotal(revenueAccounts);
    const totalExpenses = calculateTotal(expenseAccounts);
    const netIncome = totalRevenue - totalExpenses;

    return {
      period: { startDate, endDate },
      revenue: {
        total: totalRevenue,
        accounts: revenueAccounts.map(acc => ({
          code: acc.accountCode,
          name: acc.accountName,
          amount: Number(acc.balance),
        })),
      },
      expenses: {
        total: totalExpenses,
        accounts: expenseAccounts.map(acc => ({
          code: acc.accountCode,
          name: acc.accountName,
          amount: Number(acc.balance),
        })),
      },
      netIncome,
    };
  }

  async getBalanceSheet(businessId: number, asOfDate: string) {
    const date = new Date(asOfDate);

    const [assets, liabilities, equity] = await Promise.all([
      prisma.account.findMany({
        where: { businessId, accountType: 'asset', isActive: true },
        select: { accountCode: true, accountName: true, balance: true },
      }),
      
      prisma.account.findMany({
        where: { businessId, accountType: 'liability', isActive: true },
        select: { accountCode: true, accountName: true, balance: true },
      }),
      
      prisma.account.findMany({
        where: { businessId, accountType: 'equity', isActive: true },
        select: { accountCode: true, accountName: true, balance: true },
      }),
    ]);

    const totalAssets = assets.reduce((sum, acc) => sum + Number(acc.balance), 0);
    const totalLiabilities = liabilities.reduce((sum, acc) => sum + Number(acc.balance), 0);
    const totalEquity = equity.reduce((sum, acc) => sum + Number(acc.balance), 0);

    return {
      asOfDate: date,
      assets: { accounts: assets, total: totalAssets },
      liabilities: { accounts: liabilities, total: totalLiabilities },
      equity: { accounts: equity, total: totalEquity },
      balanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.01,
    };
  }

  // ============ INVENTORY REPORTS ============

  async getInventoryReport(businessId: number, branchId?: number) {
    const where: any = { product: { businessId } };
    if (branchId) where.branchId = branchId;

    const [inventory, valuation] = await Promise.all([
      prisma.inventory.findMany({
        where,
        include: {
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              sellingPrice: true,
              costPrice: true,
              unit: true,
              category: { select: { name: true } },
            },
          },
          branch: { select: { name: true, code: true } },
        },
      }),
      
      prisma.inventory.aggregate({
        where,
        _sum: { quantity: true },
      }),
    ]);

    const totalValue = inventory.reduce((sum, inv) => {
      return sum + (Number(inv.product.costPrice) * inv.quantity);
    }, 0);

    const lowStock = inventory.filter(inv => 
      inv.quantity <= 10
    );

    return {
      totalItems: inventory.length,
      totalQuantity: valuation._sum.quantity || 0,
      totalValue,
      lowStockItems: lowStock.length,
      items: inventory.map(inv => ({
        ...inv,
        value: Number(inv.product.costPrice) * inv.quantity,
        isLowStock: inv.quantity <= 10,
      })),
    };
  }

  async getStockMovementReport(businessId: number, startDate: string, endDate: string, branchId?: number) {
    const where: any = {
      businessId,
      movementDate: {
        gte: new Date(startDate),
        lte: new Date(endDate),
      },
    };
    if (branchId) where.branchId = branchId;

    const movements = await prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { sku: true, name: true } },
        branch: { select: { name: true } },
        user: { select: { email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Group by movement type
    const byType = await prisma.stockMovement.groupBy({
      by: ['movementType'],
      where,
      _sum: { quantity: true },
      _count: true,
    });

    return {
      movements,
      summary: byType.map(type => ({
        type: type.movementType,
        quantity: type._sum.quantity || 0,
        count: type._count,
      })),
    };
  }

  // ============ HR REPORTS ============

  async getAttendanceReport(startDate: string, endDate: string, employeeId?: number, departmentId?: number) {
    const where: any = {
      date: {
        gte: new Date(startDate),
        lte: new Date(endDate),
      },
    };

    if (employeeId) {
      where.employeeId = employeeId;
    } else if (departmentId) {
      where.employee = { departmentId };
    }

    const [attendance, summary] = await Promise.all([
      prisma.attendance.findMany({
        where,
        include: {
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: [{ date: 'desc' }, { employeeId: 'asc' }],
      }),
      
      prisma.attendance.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
    ]);

    return {
      records: attendance,
      summary: summary.map(s => ({
        status: s.status,
        count: s._count,
      })),
    };
  }

  async getLeaveReport(startDate: string, endDate: string, status?: string) {
    const where: any = {
      startDate: { gte: new Date(startDate) },
      endDate: { lte: new Date(endDate) },
    };
    if (status) where.status = status;

    const [leaves, summary] = await Promise.all([
      prisma.leaveRequest.findMany({
        where,
        include: {
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
          approver: { select: { email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      
      prisma.leaveRequest.groupBy({
        by: ['leaveType', 'status'],
        where,
        _sum: { days: true },
        _count: true,
      }),
    ]);

    return {
      leaves,
      summary: summary.map(s => ({
        type: s.leaveType,
        status: s.status,
        totalDays: s._sum.days || 0,
        count: s._count,
      })),
    };
  }
}

export default new ReportsService();
