const mockPrisma = {
  account: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  journalEntry: {
    count: jest.fn(),
    create: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
  Prisma: {
    Decimal: class Decimal {
      constructor(public value: number | string) {}
    },
  },
}));

import FinancialService from './financial.service';

describe('FinancialService.createJournalEntry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.account.findMany.mockResolvedValue([
      { id: 10, businessId: 1, accountType: 'asset', isActive: true },
      { id: 11, businessId: 1, accountType: 'liability', isActive: true },
    ]);
    mockPrisma.journalEntry.count.mockResolvedValue(0);
    mockPrisma.$transaction.mockImplementation(async (callback) => callback({
      journalEntry: {
        create: jest.fn().mockResolvedValue({ id: 1 }),
      },
      account: {
        update: jest.fn().mockResolvedValue({}),
      },
    }));
  });

  it('rejects duplicate accounts inside a single journal entry', async () => {
    await expect(
      FinancialService.createJournalEntry(
        {
          businessId: 1,
          entryDate: '2026-11-15',
          entries: [
            { accountId: 10, debit: 100, credit: 0, description: 'Cash received' },
            { accountId: 10, debit: 0, credit: 100, description: 'Cash out' },
          ],
        },
        3
      )
    ).rejects.toThrow('Journal entry cannot include the same account more than once');
  });
});
