import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export class FinancialService {
  /**
   * Generate journal entry number
   */
  private async generateJournalNumber(businessId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.journalEntry.count({
      where: { businessId, createdAt: { gte: startOfDay } },
    });

    return `JE-${year}${month}-${(count + 1).toString().padStart(5, '0')}`;
  }

  // ============ CHART OF ACCOUNTS ============

  async getAllAccounts(businessId: number, accountType?: string) {
    const where: any = { businessId };
    if (accountType) where.accountType = accountType;

    return await prisma.account.findMany({
      where,
      include: {
        parent: { select: { id: true, accountCode: true, accountName: true } },
        _count: { select: { children: true, journalEntries: true } },
      },
      orderBy: { accountCode: 'asc' },
    });
  }

  async getAccountById(id: number) {
    const account = await prisma.account.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        parent: { select: { id: true, accountCode: true, accountName: true } },
        children: { select: { id: true, accountCode: true, accountName: true, balance: true } },
      },
    });

    if (!account) throw new Error('Account not found');
    return account;
  }

  async createAccount(data: {
    businessId: number;
    accountCode: string;
    accountName: string;
    accountType: string;
    parentId?: number | null;
    description?: string | null;
  }) {
    // Check for duplicate account code
    const existing = await prisma.account.findFirst({
      where: { businessId: data.businessId, accountCode: data.accountCode },
    });

    if (existing) throw new Error('Account code already exists');

    // Verify parent if provided
    if (data.parentId) {
      const parent = await prisma.account.findFirst({
        where: { id: data.parentId, businessId: data.businessId },
      });
      if (!parent) throw new Error('Parent account not found');
    }

    const account = await prisma.account.create({
      data: {
        businessId: data.businessId,
        accountCode: data.accountCode,
        accountName: data.accountName,
        accountType: data.accountType as any,
        parentId: data.parentId,
        description: data.description,
        balance: new Prisma.Decimal(0),
        isActive: true,
      },
      include: {
        parent: { select: { id: true, accountCode: true, accountName: true } },
      },
    });

    logger.info(`Account created: ${account.accountCode} - ${account.accountName}`);
    return account;
  }

  async updateAccount(id: number, data: Partial<{
    accountName: string;
    description: string | null;
    isActive: boolean;
  }>) {
    const account = await prisma.account.update({
      where: { id },
      data,
      include: {
        parent: { select: { id: true, accountCode: true, accountName: true } },
      },
    });

    logger.info(`Account updated: ${account.accountCode} - ${account.accountName}`);
    return account;
  }

  async deleteAccount(id: number) {
    const account = await prisma.account.findUnique({
      where: { id },
      include: { _count: { select: { children: true, journalEntries: true } } },
    });

    if (!account) throw new Error('Account not found');
    if (account._count.children > 0) throw new Error('Cannot delete account with child accounts');
    if (account._count.journalEntries > 0) throw new Error('Cannot delete account with journal entries');

    await prisma.account.delete({ where: { id } });

    logger.info(`Account deleted: ${account.accountCode}`);
    return { message: 'Account deleted successfully' };
  }

  // ============ JOURNAL ENTRIES ============

  async getJournalEntries(businessId: number, status?: string, startDate?: string, endDate?: string) {
    const where: any = { businessId };
    if (status) where.status = status;

    if (startDate || endDate) {
      where.entryDate = {};
      if (startDate) where.entryDate.gte = new Date(startDate);
      if (endDate) where.entryDate.lte = new Date(endDate);
    }

    // Group by journal number
    const entries = await prisma.journalEntry.findMany({
      where,
      include: {
        account: { select: { id: true, accountCode: true, accountName: true, accountType: true } },
        user: { select: { id: true, email: true } },
      },
      orderBy: [{ entryDate: 'desc' }, { journalNumber: 'desc' }],
    });

    // Group entries by journal number
    const grouped = entries.reduce((acc: any, entry) => {
      if (!acc[entry.journalNumber]) {
        acc[entry.journalNumber] = {
          journalNumber: entry.journalNumber,
          entryDate: entry.entryDate,
          status: entry.status,
          createdBy: entry.user,
          createdAt: entry.createdAt,
          entries: [],
        };
      }
      acc[entry.journalNumber].entries.push({
        id: entry.id,
        account: entry.account,
        debit: entry.debit,
        credit: entry.credit,
        description: entry.description,
        reference: entry.reference,
      });
      return acc;
    }, {});

    return Object.values(grouped);
  }

  async createJournalEntry(
    data: {
      businessId: number;
      branchId?: number | null;
      entryDate: string;
      entries: Array<{
        accountId: number;
        debit: number;
        credit: number;
        description: string;
        reference?: string | null;
      }>;
    },
    userId: number
  ) {
    if (!data.entries || data.entries.length < 2) {
      throw new Error('At least two journal lines are required');
    }

    const seenAccounts = new Set<number>();
    for (const entry of data.entries) {
      if (!entry.accountId || entry.accountId <= 0) {
        throw new Error('Each journal line must reference a valid account');
      }

      if (entry.debit < 0 || entry.credit < 0) {
        throw new Error('Debit and credit values cannot be negative');
      }

      if (entry.debit > 0 && entry.credit > 0) {
        throw new Error('Each journal line must be either debit or credit, not both');
      }

      if (entry.debit === 0 && entry.credit === 0) {
        throw new Error('Each journal line must contain a non-zero debit or credit value');
      }

      if (seenAccounts.has(entry.accountId)) {
        throw new Error('Journal entry cannot include the same account more than once');
      }

      seenAccounts.add(entry.accountId);
    }

    // Validate double-entry bookkeeping
    const totalDebit = data.entries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredit = data.entries.reduce((sum, e) => sum + e.credit, 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error('Debits and credits must be equal (double-entry bookkeeping)');
    }

    // Verify all accounts exist
    const accountIds = data.entries.map(e => e.accountId);
    const accounts = await prisma.account.findMany({
      where: { id: { in: accountIds }, businessId: data.businessId, isActive: true },
    });

    if (accounts.length !== accountIds.length) {
      throw new Error('One or more accounts not found or inactive');
    }

    // Generate journal number
    const journalNumber = await this.generateJournalNumber(data.businessId);

    // Create all entries in transaction
    await prisma.$transaction(async (tx) => {
      for (const entry of data.entries) {
        await tx.journalEntry.create({
          data: {
            businessId: data.businessId,
            branchId: data.branchId,
            journalNumber,
            entryDate: new Date(data.entryDate),
            accountId: entry.accountId,
            debit: new Prisma.Decimal(entry.debit),
            credit: new Prisma.Decimal(entry.credit),
            description: entry.description,
            reference: entry.reference,
            status: 'draft',
            createdBy: userId,
          },
        });
      }
    });

    logger.info(`Journal entry created: ${journalNumber} - ${data.entries.length} entries`);
    return { journalNumber, message: 'Journal entry created successfully' };
  }

  async postJournalEntry(journalNumber: string) {
    const entries = await prisma.journalEntry.findMany({
      where: { journalNumber },
      include: { account: true },
    });

    if (entries.length === 0) throw new Error('Journal entry not found');
    if (entries[0].status !== 'draft') throw new Error('Only draft entries can be posted');

    // Post entries and update account balances in transaction
    await prisma.$transaction(async (tx) => {
      // Update status to posted
      await tx.journalEntry.updateMany({
        where: { journalNumber },
        data: { status: 'posted' },
      });

      // Update account balances
      for (const entry of entries) {
        const debitAmount = Number(entry.debit);
        const creditAmount = Number(entry.credit);
        const netChange = debitAmount - creditAmount;

        // For assets and expenses: debit increases, credit decreases
        // For liabilities, equity, revenue: credit increases, debit decreases
        const isDebitAccount = ['asset', 'expense'].includes(entry.account.accountType);
        const balanceChange = isDebitAccount ? netChange : -netChange;

        await tx.account.update({
          where: { id: entry.accountId },
          data: { balance: { increment: new Prisma.Decimal(balanceChange) } },
        });
      }
    });

    logger.info(`Journal entry posted: ${journalNumber}`);
    return { message: 'Journal entry posted successfully' };
  }

  async voidJournalEntry(journalNumber: string) {
    const entries = await prisma.journalEntry.findMany({
      where: { journalNumber },
      include: { account: true },
    });

    if (entries.length === 0) throw new Error('Journal entry not found');
    if (entries[0].status !== 'posted') throw new Error('Only posted entries can be voided');

    // Void entries and reverse account balances
    await prisma.$transaction(async (tx) => {
      await tx.journalEntry.updateMany({
        where: { journalNumber },
        data: { status: 'void' },
      });

      // Reverse account balances
      for (const entry of entries) {
        const debitAmount = Number(entry.debit);
        const creditAmount = Number(entry.credit);
        const netChange = debitAmount - creditAmount;
        const isDebitAccount = ['asset', 'expense'].includes(entry.account.accountType);
        const balanceChange = isDebitAccount ? -netChange : netChange;

        await tx.account.update({
          where: { id: entry.accountId },
          data: { balance: { increment: new Prisma.Decimal(balanceChange) } },
        });
      }
    });

    logger.info(`Journal entry voided: ${journalNumber}`);
    return { message: 'Journal entry voided successfully' };
  }

  // ============ FINANCIAL REPORTS ============

  async getTrialBalance(businessId: number, asOfDate?: string) {
    const where: any = { businessId, isActive: true };

    const accounts = await prisma.account.findMany({
      where,
      include: { parent: { select: { accountCode: true, accountName: true } } },
      orderBy: { accountCode: 'asc' },
    });

    let totalDebit = 0;
    let totalCredit = 0;

    const balances = accounts.map(account => {
      const balance = Number(account.balance);
      const debit = balance >= 0 ? balance : 0;
      const credit = balance < 0 ? Math.abs(balance) : 0;

      totalDebit += debit;
      totalCredit += credit;

      return {
        accountCode: account.accountCode,
        accountName: account.accountName,
        accountType: account.accountType,
        parent: account.parent,
        debit,
        credit,
        balance,
      };
    });

    return {
      asOfDate: asOfDate || new Date().toISOString().split('T')[0],
      accounts: balances,
      totals: { debit: totalDebit, credit: totalCredit },
      isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
    };
  }

  async getAccountLedger(accountId: number, startDate?: string, endDate?: string) {
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new Error('Account not found');

    const where: any = { accountId, status: 'posted' };

    if (startDate || endDate) {
      where.entryDate = {};
      if (startDate) where.entryDate.gte = new Date(startDate);
      if (endDate) where.entryDate.lte = new Date(endDate);
    }

    const entries = await prisma.journalEntry.findMany({
      where,
      orderBy: { entryDate: 'asc' },
    });

    let runningBalance = 0;
    const ledger = entries.map(entry => {
      const debit = Number(entry.debit);
      const credit = Number(entry.credit);
      const isDebitAccount = ['asset', 'expense'].includes(account.accountType);
      runningBalance += isDebitAccount ? (debit - credit) : (credit - debit);

      return {
        date: entry.entryDate,
        journalNumber: entry.journalNumber,
        reference: entry.reference,
        description: entry.description,
        debit,
        credit,
        balance: runningBalance,
      };
    });

    return {
      account: {
        code: account.accountCode,
        name: account.accountName,
        type: account.accountType,
      },
      entries: ledger,
      endingBalance: runningBalance,
    };
  }
}

export default new FinancialService();
