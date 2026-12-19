import { AssistantReportCadence, Prisma } from '@prisma/client';
import prisma from '@/config/database';
import { logger } from '@/utils/logger';
import { EmailDeliveryNotConfiguredError, isEmailDeliveryConfigured, sendBusinessAssistantReport } from './email.service';
import { buildReorderSuggestions, buildSalesForecast, nextScheduledAt, startOfUtcWeek, unusualAmountThreshold } from './assistant.analytics';
import type { WeeklySales } from './assistant.analytics';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type RawAggregate = { count: number | bigint; average: Prisma.Decimal | number | null; deviation: Prisma.Decimal | number | null };
type RawWeeklySales = { weekStart: string; sales: Prisma.Decimal | number; collections: Prisma.Decimal | number; count: number | bigint };
type Outlier = { reference: string; occurredAt: Date; amount: Prisma.Decimal | number };

export class AssistantServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'AssistantServiceError';
    this.statusCode = statusCode;
  }
}

export interface BusinessAssistantInsights {
  business: { name: string; currency: string };
  generatedAt: string;
  summary: {
    salesLast30Days: number;
    approvedExpensesLast30Days: number;
    overdueInvoiceBalance: number;
    overdueInvoiceCount: number;
    lowStockCount: number;
  };
  forecast: ReturnType<typeof buildSalesForecast>;
  anomalies: Array<{
    id: string;
    category: 'sale' | 'expense';
    summary: string;
    reference: string;
    amount: number;
    occurredAt: string;
  }>;
  recommendations: Array<{
    id: string;
    priority: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    href: string;
  }>;
  reorderSuggestions: ReturnType<typeof buildReorderSuggestions>;
}

type ReportSchedule = {
  id: number;
  cadence: AssistantReportCadence;
  isActive: boolean;
  nextSendAt: Date;
  lastSentAt: Date | null;
  lastError: string | null;
};

const asNumber = (value: Prisma.Decimal | number | bigint | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);

export class AssistantService {
  async getInsights(businessId: number, branchId?: number, now = new Date()): Promise<BusinessAssistantInsights> {
    const currentWeekStart = startOfUtcWeek(now);
    const historyStart = new Date(currentWeekStart.getTime() - 12 * WEEK_MS);
    const recentStart = new Date(now.getTime() - 14 * DAY_MS);
    const baselineStart = new Date(now.getTime() - 90 * DAY_MS);
    const last30Days = new Date(now.getTime() - 30 * DAY_MS);
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const branchSalesFilter = branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty;
    const branchExpenseFilter = branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty;

    const [
      weeklyRows,
      historicalTotals,
      recentSales,
      recentExpenses,
      overdueSummary,
      overdueInvoices,
      lowStockProducts,
      lowStockCount,
      salesBaselineRows,
      expenseBaselineRows,
      business,
    ] = await Promise.all([
      prisma.$queryRaw<RawWeeklySales[]>(Prisma.sql`
        SELECT
          DATE_FORMAT(DATE_SUB(DATE(sale_date), INTERVAL WEEKDAY(sale_date) DAY), '%Y-%m-%d') AS weekStart,
          SUM(total_amount) AS sales,
          SUM(paid_amount) AS collections,
          COUNT(*) AS count
        FROM sales
        WHERE business_id = ${businessId}
          AND sale_date >= ${historyStart}
          AND sale_date < ${currentWeekStart}
          AND status = 'completed'
          ${branchSalesFilter}
        GROUP BY weekStart
        ORDER BY weekStart ASC
      `),
      prisma.sale.aggregate({
        where: { businessId, ...(branchId ? { branchId } : {}), saleDate: { gte: historyStart, lt: currentWeekStart }, status: 'completed' },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.sale.aggregate({
        where: { businessId, ...(branchId ? { branchId } : {}), saleDate: { gte: last30Days }, status: 'completed' },
        _sum: { totalAmount: true },
      }),
      prisma.expense.aggregate({
        where: { businessId, ...(branchId ? { branchId } : {}), expenseDate: { gte: last30Days }, approvalStatus: 'approved' },
        _sum: { amount: true },
      }),
      prisma.invoice.aggregate({
        where: {
          businessId,
          ...(branchId ? { branchId } : {}),
          status: { in: ['sent', 'partial', 'overdue'] },
          balance: { gt: 0 },
          dueDate: { lt: today },
        },
        _sum: { balance: true },
        _count: true,
      }),
      prisma.invoice.findMany({
        where: {
          businessId,
          ...(branchId ? { branchId } : {}),
          status: { in: ['sent', 'partial', 'overdue'] },
          balance: { gt: 0 },
          dueDate: { lt: today },
        },
        orderBy: { balance: 'desc' },
        take: 5,
        select: { invoiceNumber: true, balance: true, dueDate: true, customer: { select: { fullName: true } } },
      }),
      prisma.product.findMany({
        where: { businessId, status: 'active', currentStock: { lte: prisma.product.fields.reorderLevel } },
        orderBy: { currentStock: 'asc' },
        take: 8,
        select: { id: true, sku: true, name: true, currentStock: true, reorderLevel: true, unit: true },
      }),
      prisma.product.count({
        where: { businessId, status: 'active', currentStock: { lte: prisma.product.fields.reorderLevel } },
      }),
      prisma.$queryRaw<RawAggregate[]>(Prisma.sql`
        SELECT COUNT(*) AS count, AVG(total_amount) AS average, STDDEV_POP(total_amount) AS deviation
        FROM sales
        WHERE business_id = ${businessId}
          AND sale_date >= ${baselineStart}
          AND sale_date < ${recentStart}
          AND status = 'completed'
          ${branchSalesFilter}
      `),
      prisma.$queryRaw<RawAggregate[]>(Prisma.sql`
        SELECT COUNT(*) AS count, AVG(amount) AS average, STDDEV_POP(amount) AS deviation
        FROM expenses
        WHERE business_id = ${businessId}
          AND expense_date >= ${baselineStart}
          AND expense_date < ${recentStart}
          ${branchExpenseFilter}
      `),
      prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true } }),
    ]);

    const weeklySales: WeeklySales[] = weeklyRows.map((row) => ({
      weekStart: row.weekStart,
      sales: asNumber(row.sales),
      collections: asNumber(row.collections),
      count: Number(row.count),
    }));
    const forecast = buildSalesForecast(
      weeklySales,
      currentWeekStart,
      asNumber(historicalTotals._sum.paidAmount),
      asNumber(historicalTotals._sum.totalAmount)
    );

    const salesBaseline = salesBaselineRows[0];
    const expenseBaseline = expenseBaselineRows[0];
    const salesThreshold = salesBaseline
      ? unusualAmountThreshold(Number(salesBaseline.count), salesBaseline.average === null ? null : asNumber(salesBaseline.average), salesBaseline.deviation === null ? null : asNumber(salesBaseline.deviation))
      : null;
    const expenseThreshold = expenseBaseline
      ? unusualAmountThreshold(Number(expenseBaseline.count), expenseBaseline.average === null ? null : asNumber(expenseBaseline.average), expenseBaseline.deviation === null ? null : asNumber(expenseBaseline.deviation))
      : null;

    const [largeSales, largeExpenses] = await Promise.all([
      salesThreshold === null ? Promise.resolve([] as Outlier[]) : prisma.sale.findMany({
        where: {
          businessId,
          ...(branchId ? { branchId } : {}),
          status: 'completed',
          saleDate: { gte: recentStart },
          totalAmount: { gt: new Prisma.Decimal(salesThreshold) },
        },
        orderBy: { totalAmount: 'desc' },
        take: 5,
        select: { saleNumber: true, saleDate: true, totalAmount: true },
      }).then((rows) => rows.map((row) => ({ reference: row.saleNumber, occurredAt: row.saleDate, amount: row.totalAmount }))),
      expenseThreshold === null ? Promise.resolve([] as Outlier[]) : prisma.expense.findMany({
        where: {
          businessId,
          ...(branchId ? { branchId } : {}),
          expenseDate: { gte: recentStart },
          amount: { gt: new Prisma.Decimal(expenseThreshold) },
        },
        orderBy: { amount: 'desc' },
        take: 5,
        select: { description: true, expenseDate: true, amount: true },
      }).then((rows) => rows.map((row) => ({ reference: row.description, occurredAt: row.expenseDate, amount: row.amount }))),
    ]);

    const anomalies = [
      ...largeSales.map((item, index) => ({
        id: `sale-${index}-${item.occurredAt.getTime()}`,
        category: 'sale' as const,
        summary: 'Sale amount is unusually high compared with the recent baseline',
        reference: item.reference,
        amount: asNumber(item.amount),
        occurredAt: item.occurredAt.toISOString(),
      })),
      ...largeExpenses.map((item, index) => ({
        id: `expense-${index}-${item.occurredAt.getTime()}`,
        category: 'expense' as const,
        summary: 'Expense amount is unusually high compared with the recent baseline',
        reference: item.reference,
        amount: asNumber(item.amount),
        occurredAt: item.occurredAt.toISOString(),
      })),
    ].sort((a, b) => b.amount - a.amount);

    const reorderSuggestions = buildReorderSuggestions(
      lowStockProducts.map((product) => ({
        productId: product.id,
        productName: product.name,
        sku: product.sku ?? '',
        currentStock: product.currentStock,
        reorderLevel: product.reorderLevel,
        averageDailySales: Math.max(1, Math.ceil((product.reorderLevel || 1) / 3)),
      }))
    );

    const recommendations: BusinessAssistantInsights['recommendations'] = [];
    if (overdueSummary._count > 0) {
      recommendations.push({
        id: 'overdue-invoices',
        priority: 'high',
        title: 'Review overdue invoices',
        detail: `${overdueSummary._count} invoice(s) are overdue, totaling ${asNumber(overdueSummary._sum.balance).toFixed(2)}. Prioritize follow-up on ${overdueInvoices.slice(0, 3).map((invoice) => `${invoice.invoiceNumber} (${invoice.customer.fullName})`).join(', ')}.`,
        href: '/invoices',
      });
    }
    if (lowStockCount > 0 && lowStockProducts.length > 0) {
      const firstProduct = lowStockProducts[0];
      const suggestion = reorderSuggestions.find((item) => item.productId === firstProduct.id);
      recommendations.push({
        id: 'low-stock',
        priority: 'high',
        title: `${lowStockCount} product(s) at or below reorder level`,
        detail: `${firstProduct.name} has ${firstProduct.currentStock} ${firstProduct.unit} in stock against a reorder level of ${firstProduct.reorderLevel}${suggestion ? `. Suggested order: ${suggestion.suggestedOrderQty} units.` : '. Review replenishment needs.'}`,
        href: '/inventory',
      });
    }
    if (forecast.trendPercent <= -15) {
      recommendations.push({
        id: 'sales-trend',
        priority: 'medium',
        title: 'Recent sales are trending down',
        detail: `Sales across the latest four complete weeks are ${Math.abs(forecast.trendPercent).toFixed(1)}% below the preceding four weeks. Review sales activity and upcoming orders.`,
        href: '/reports',
      });
    }
    if (anomalies.length > 0) {
      recommendations.push({
        id: 'transaction-review',
        priority: 'medium',
        title: 'Review unusual transaction amounts',
        detail: `${anomalies.length} recent sale or expense amount(s) are outside the 90-day statistical baseline. This is a review signal, not a finding of fraud.`,
        href: '/reports',
      });
    }
    if (recommendations.length === 0) {
      recommendations.push({
        id: 'healthy-overview',
        priority: 'low',
        title: 'No urgent signals found',
        detail: 'Keep recording sales, expenses, and stock movements to improve forecast coverage and catch changes earlier.',
        href: '/reports',
      });
    }

    return {
      business: { name: business?.name ?? 'Business', currency: business?.currency ?? 'USD' },
      generatedAt: now.toISOString(),
      summary: {
        salesLast30Days: asNumber(recentSales._sum.totalAmount),
        approvedExpensesLast30Days: asNumber(recentExpenses._sum.amount),
        overdueInvoiceBalance: asNumber(overdueSummary._sum.balance),
        overdueInvoiceCount: overdueSummary._count,
        lowStockCount,
      },
      forecast,
      anomalies,
      recommendations,
      reorderSuggestions,
    };
  }

  async answerQuestion(businessId: number, branchId: number | undefined, question: string) {
    const insights = await this.getInsights(businessId, branchId);
    const normalized = question.toLowerCase();
    if (/\b(fraud|anomal|unusual|suspicious)\b/.test(normalized)) {
      return {
        topic: 'transaction_review',
        answer: insights.anomalies.length
          ? `I found ${insights.anomalies.length} transaction amount(s) outside the recent statistical baseline. Review them in Reports; an anomaly is not proof of fraud.`
          : 'No transaction amounts crossed the current statistical review threshold. This does not rule out fraud or other irregularities.',
        facts: insights.anomalies.slice(0, 5).map((item) => `${item.category} ${item.reference}: ${item.amount.toFixed(2)} on ${item.occurredAt.slice(0, 10)}`),
      };
    }
    if (/\b(stock|inventory|reorder|product)\b/.test(normalized)) {
      return {
        topic: 'inventory',
        answer: `${insights.summary.lowStockCount} product(s) are at or below their reorder level.`,
        facts: insights.recommendations.filter((item) => item.id === 'low-stock').map((item) => item.detail),
      };
    }
    if (/\b(invoice|cash|receivable|overdue|collection)\b/.test(normalized)) {
      return {
        topic: 'receivables',
        answer: `${insights.summary.overdueInvoiceCount} invoice(s) are overdue, with an outstanding balance of ${insights.business.currency} ${insights.summary.overdueInvoiceBalance.toFixed(2)}.`,
        facts: [`Estimated collection rate from the last 12 complete weeks: ${insights.forecast.collectionRate.toFixed(1)}%.`],
      };
    }
    if (/\b(forecast|predict|future|next|sales|revenue|trend)\b/.test(normalized)) {
      const nextPeriod = insights.forecast.forecast[0];
      return {
        topic: 'sales_forecast',
        answer: `The sales estimate for the week beginning ${nextPeriod.weekStart} is ${insights.business.currency} ${nextPeriod.sales.toFixed(2)}. This is a trend-based estimate, not a guarantee.`,
        facts: [
          `Four-week trend: ${insights.forecast.trendPercent.toFixed(1)}%.`,
          `Forecast confidence: ${insights.forecast.confidence}, based on ${insights.forecast.history.filter((week) => week.count > 0).length} active historical weeks.`,
        ],
      };
    }
    return {
      topic: 'business_overview',
      answer: `${insights.business.name} recorded ${insights.business.currency} ${insights.summary.salesLast30Days.toFixed(2)} in sales in the last 30 days, with ${insights.summary.approvedExpensesLast30Days.toFixed(2)} in approved expenses.`,
      facts: insights.recommendations.slice(0, 4).map((item) => `${item.title}: ${item.detail}`),
    };
  }

  async getSchedule(businessId: number, userId: number) {
    const [schedule, user] = await Promise.all([
      prisma.businessAssistantReportSchedule.findUnique({
        where: { businessId_userId: { businessId, userId } },
        select: { id: true, cadence: true, isActive: true, nextSendAt: true, lastSentAt: true, lastError: true },
      }),
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    ]);
    return {
      emailConfigured: isEmailDeliveryConfigured(),
      recipientEmail: user?.email ?? '',
      schedule,
    };
  }

  async configureSchedule(businessId: number, userId: number, enabled: boolean, cadence: AssistantReportCadence) {
    const existing = await prisma.businessAssistantReportSchedule.findUnique({
      where: { businessId_userId: { businessId, userId } },
    });
    if (!enabled) {
      const schedule = existing
        ? await prisma.businessAssistantReportSchedule.update({
          where: { id: existing.id },
          data: { isActive: false, lockedUntil: null, lastError: null },
          select: { id: true, cadence: true, isActive: true, nextSendAt: true, lastSentAt: true, lastError: true },
        })
        : null;
      return this.getScheduleResponse(userId, schedule);
    }

    if (!isEmailDeliveryConfigured()) {
      throw new AssistantServiceError('Email delivery is not configured. Contact your administrator before enabling scheduled reports.', 503);
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user?.email) throw new AssistantServiceError('Your account does not have an email address for report delivery.', 400);

    const nextSendAt = existing?.isActive && existing.cadence === cadence
      ? existing.nextSendAt
      : nextScheduledAt(cadence, new Date());
    const schedule = await prisma.businessAssistantReportSchedule.upsert({
      where: { businessId_userId: { businessId, userId } },
      create: { businessId, userId, cadence, isActive: true, nextSendAt },
      update: { cadence, isActive: true, nextSendAt, lockedUntil: null, lastError: null },
      select: { id: true, cadence: true, isActive: true, nextSendAt: true, lastSentAt: true, lastError: true },
    });
    return this.getScheduleResponse(userId, schedule);
  }

  async sendReportNow(businessId: number, userId: number, branchId?: number) {
    if (!isEmailDeliveryConfigured()) throw new EmailDeliveryNotConfiguredError();
    const [user, insights] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      this.getInsights(businessId, branchId),
    ]);
    if (!user?.email) throw new AssistantServiceError('Your account does not have an email address for report delivery.', 400);
    await sendBusinessAssistantReport(user.email, this.formatReport(insights));
    return { sentTo: user.email, sentAt: new Date().toISOString() };
  }

  async sendDueReports(now = new Date()): Promise<void> {
    if (!isEmailDeliveryConfigured()) return;
    const dueSchedules = await prisma.businessAssistantReportSchedule.findMany({
      where: {
        isActive: true,
        nextSendAt: { lte: now },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      take: 50,
      include: { user: { select: { email: true, branchId: true } } },
    });

    for (const schedule of dueSchedules) {
      const leaseUntil = new Date(now.getTime() + 5 * 60 * 1000);
      const claim = await prisma.businessAssistantReportSchedule.updateMany({
        where: {
          id: schedule.id,
          isActive: true,
          nextSendAt: schedule.nextSendAt,
          OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
        },
        data: { lockedUntil: leaseUntil, lastError: null },
      });
      if (claim.count === 0) continue;

      try {
        const insights = await this.getInsights(schedule.businessId, schedule.user.branchId ?? undefined, now);
        await sendBusinessAssistantReport(schedule.user.email, this.formatReport(insights));
        let nextSendAt = nextScheduledAt(schedule.cadence, schedule.nextSendAt);
        while (nextSendAt <= now) nextSendAt = nextScheduledAt(schedule.cadence, nextSendAt);
        await prisma.businessAssistantReportSchedule.updateMany({
          where: { id: schedule.id, lockedUntil: leaseUntil },
          data: { lastSentAt: now, nextSendAt, lockedUntil: null, lastError: null },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Automated report delivery failed';
        await prisma.businessAssistantReportSchedule.updateMany({
          where: { id: schedule.id, lockedUntil: leaseUntil },
          data: { lockedUntil: new Date(Date.now() + 15 * 60 * 1000), lastError: message.slice(0, 500) },
        });
        logger.error('Automated business report delivery failed:', { scheduleId: schedule.id, error });
      }
    }
  }

  private async getScheduleResponse(
    userId: number,
    schedule: ReportSchedule | null
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return {
      emailConfigured: isEmailDeliveryConfigured(),
      recipientEmail: user?.email ?? '',
      schedule,
    };
  }

  private formatReport(insights: BusinessAssistantInsights): string {
    const currency = insights.business.currency;
    return [
      `${insights.business.name} business report`,
      `Generated: ${new Date(insights.generatedAt).toUTCString()}`,
      '',
      `Sales (last 30 days): ${currency} ${insights.summary.salesLast30Days.toFixed(2)}`,
      `Approved expenses (last 30 days): ${currency} ${insights.summary.approvedExpensesLast30Days.toFixed(2)}`,
      `Overdue invoices: ${insights.summary.overdueInvoiceCount} (balance ${currency} ${insights.summary.overdueInvoiceBalance.toFixed(2)})`,
      `Products at/below reorder level: ${insights.summary.lowStockCount}`,
      '',
      'Four-week sales estimate:',
      ...insights.forecast.forecast.map((week) => `  Week of ${week.weekStart}: ${currency} ${week.sales.toFixed(2)} sales; ${currency} ${week.collections.toFixed(2)} estimated collections`),
      `Trend: ${insights.forecast.trendPercent.toFixed(1)}%; confidence: ${insights.forecast.confidence}.`,
      '',
      'Recommendations:',
      ...insights.recommendations.map((item) => `  - ${item.title}: ${item.detail}`),
      '',
      'Unusual transaction amounts for review:',
      ...(insights.anomalies.length
        ? insights.anomalies.map((item) => `  - ${item.category} ${item.reference}: ${currency} ${item.amount.toFixed(2)} on ${item.occurredAt.slice(0, 10)}`)
        : ['  No amounts crossed the configured statistical review threshold.']),
      '',
      'Forecasts are estimates based on recorded activity. Anomaly flags are review prompts, not findings of fraud.',
    ].join('\n');
  }
}

export const assistantService = new AssistantService();
