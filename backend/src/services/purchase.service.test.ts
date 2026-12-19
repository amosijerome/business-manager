const mockPrisma = {
  supplier: { findFirst: jest.fn() },
  user: { findFirst: jest.fn() },
  product: { findMany: jest.fn() },
  purchaseOrder: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  purchaseRequisition: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  purchaseRequisitionItem: {
    createMany: jest.fn(),
  },
  supplierQuote: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
};

jest.mock('../config/database', () => ({
  __esModule: true,
  default: mockPrisma,
}));

import {
  approvePurchaseOrder,
  compareSupplierQuotes,
  createPurchaseOrder,
  createPurchaseRequisition,
  createSupplierQuote,
  rejectPurchaseOrder,
} from './purchase.service';

describe('createPurchaseOrder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.supplier.findFirst.mockResolvedValue({ id: 9, businessId: 1, name: 'Acme Supply' });
    mockPrisma.product.findMany.mockResolvedValue([
      { id: 3, businessId: 1, name: 'Rice 25kg' },
      { id: 4, businessId: 1, name: 'Flour 25kg' },
    ]);
    mockPrisma.purchaseOrder.findFirst.mockResolvedValue(null);
    mockPrisma.purchaseOrder.create.mockResolvedValue({ id: 101, poNumber: 'PO-BR1-2611-0001' });
  });

  it('rejects duplicate products in a single purchase order', async () => {
    await expect(
      createPurchaseOrder(
        1,
        2,
        5,
        {
          supplierId: 9,
          items: [
            { productId: 3, quantity: 10, unitPrice: 120 },
            { productId: 3, quantity: 5, unitPrice: 130 },
          ],
        }
      )
    ).rejects.toThrow('Purchase order cannot include the same product more than once');
  });
});

describe('purchase approval workflow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('approves a pending purchase order', async () => {
    mockPrisma.purchaseOrder.findFirst.mockResolvedValue({
      id: 101,
      businessId: 1,
      status: 'draft',
      approvalStatus: 'pending',
      notes: 'Needs approval',
    });
    mockPrisma.purchaseOrder.update.mockResolvedValue({
      id: 101,
      approvalStatus: 'approved',
      approvedBy: 7,
    });

    const result = await approvePurchaseOrder(101, 1, 7, 'Approved by manager');

    expect(result.approvalStatus).toBe('approved');
    expect(mockPrisma.purchaseOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'approved',
          approvedBy: 7,
        }),
      })
    );
  });

  it('rejects a pending purchase order', async () => {
    mockPrisma.purchaseOrder.findFirst.mockResolvedValue({
      id: 101,
      businessId: 1,
      status: 'draft',
      approvalStatus: 'pending',
      notes: 'Needs approval',
    });
    mockPrisma.purchaseOrder.update.mockResolvedValue({
      id: 101,
      approvalStatus: 'rejected',
      approvedBy: 7,
    });

    const result = await rejectPurchaseOrder(101, 1, 7, 'Pricing exceeds limit');

    expect(result.approvalStatus).toBe('rejected');
    expect(mockPrisma.purchaseOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'rejected',
          approvedBy: 7,
        }),
      })
    );
  });
});

describe('createPurchaseRequisition', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.user.findFirst.mockResolvedValue({ id: 5, businessId: 1, fullName: 'Buyer One' });
    mockPrisma.product.findMany.mockResolvedValue([
      { id: 3, businessId: 1, name: 'Rice 25kg' },
      { id: 4, businessId: 1, name: 'Flour 25kg' },
    ]);
    mockPrisma.purchaseRequisition.create.mockResolvedValue({
      id: 55,
      requisitionNumber: 'PR-BR2-2611-0001',
      businessId: 1,
      branchId: 2,
      status: 'pending',
    });
    mockPrisma.purchaseRequisitionItem.createMany.mockResolvedValue({ count: 2 });
  });

  it('creates a requisition with valid product references', async () => {
    const result = await createPurchaseRequisition(1, 2, 5, {
      requestedBy: 5,
      requiredDate: '2026-11-20',
      notes: 'Fuel for operations',
      items: [
        { productId: 3, quantity: 10 },
        { productId: 4, quantity: 5 },
      ],
    });

    expect(result.requisitionNumber).toMatch(/^PR-BR2-/);
    expect(mockPrisma.purchaseRequisition.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          items: expect.objectContaining({
            create: expect.arrayContaining([
              expect.objectContaining({ productId: 3 }),
              expect.objectContaining({ productId: 4 }),
            ]),
          }),
        }),
      })
    );
  });
});

describe('supplier quote comparison', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('ranks supplier quotes by total amount and identifies the cheapest option', async () => {
    mockPrisma.purchaseRequisition.findFirst.mockResolvedValue({
      id: 55,
      businessId: 1,
      branchId: 2,
      items: [{ productId: 3, quantity: 10 }, { productId: 4, quantity: 5 }],
    });
    mockPrisma.supplierQuote.findMany.mockResolvedValue([
      {
        id: 11,
        supplierId: 9,
        totalAmount: 5400,
        supplier: { id: 9, name: 'Alpha Suppliers' },
      },
      {
        id: 12,
        supplierId: 10,
        totalAmount: 4700,
        supplier: { id: 10, name: 'Beta Supplies' },
      },
    ]);

    const result = await compareSupplierQuotes(55, 1);

    expect(result.bestQuote).not.toBeNull();
    if (!result.bestQuote) {
      throw new Error('Expected cheapest supplier quote to be present');
    }

    expect(result.bestQuote.supplier.name).toBe('Beta Supplies');
    expect(result.rankings[0].supplier.name).toBe('Beta Supplies');
    expect(result.rankings[1].supplier.name).toBe('Alpha Suppliers');
  });

  it('creates a supplier quote for a purchase requisition', async () => {
    mockPrisma.purchaseRequisition.findFirst.mockResolvedValue({
      id: 55,
      businessId: 1,
      branchId: 2,
      requestedBy: 5,
      items: [{ productId: 3, quantity: 8 }, { productId: 4, quantity: 10 }],
    });
    mockPrisma.supplier.findFirst.mockResolvedValue({ id: 9, businessId: 1, name: 'Alpha Suppliers' });
    mockPrisma.product.findMany.mockResolvedValue([
      { id: 3, businessId: 1, name: 'Rice 25kg' },
      { id: 4, businessId: 1, name: 'Flour 25kg' },
    ]);
    mockPrisma.supplierQuote.create.mockResolvedValue({
      id: 99,
      quoteNumber: 'SQ-001',
      supplierId: 9,
      requisitionId: 55,
      totalAmount: 5100,
    });

    const result = await createSupplierQuote(1, 2, 55, 9, {
      quoteDate: '2026-11-15',
      validUntil: '2026-11-20',
      notes: 'Best price on electronics',
      items: [
        { productId: 3, quantity: 8, unitPrice: 250 },
        { productId: 4, quantity: 10, unitPrice: 170 },
      ],
    });

    expect(result.quoteNumber).toMatch(/^SQ-/);
    expect(mockPrisma.supplierQuote.create).toHaveBeenCalled();
  });
});
