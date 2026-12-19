const mockPrisma = {
  business: { findUnique: jest.fn() },
  customer: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  role: { upsert: jest.fn() },
  user: { findUnique: jest.fn(), create: jest.fn() },
  userRole: { upsert: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

import { CustomerService } from './customer.service';

describe('CustomerService.createCustomer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a linked customer portal account when a customer email is provided', async () => {
    const service = new CustomerService();

    mockPrisma.business.findUnique.mockResolvedValue({
      id: 1,
      branches: [{ id: 5 }],
    });
    mockPrisma.customer.findFirst.mockResolvedValue(null);
    mockPrisma.customer.create.mockResolvedValue({
      id: 12,
      businessId: 1,
      customerCode: 'C-100',
      fullName: 'Jane Doe',
      companyName: null,
      email: 'jane@example.com',
      phone: '254700000000',
      address: null,
      city: 'Nairobi',
      category: 'INDIVIDUAL',
      creditLimit: 0,
      balance: 0,
      status: 'active',
      userId: null,
      business: { id: 1, name: 'Acme' },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockPrisma.role.upsert.mockResolvedValue({ id: 7, name: 'customer' });
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 44,
      businessId: 1,
      branchId: 5,
      username: 'jane_abc',
      email: 'jane@example.com',
      passwordHash: 'hash',
      fullName: 'Jane Doe',
      phone: '254700000000',
      status: 'active',
    });
    mockPrisma.userRole.upsert.mockResolvedValue({ id: 3, userId: 44, roleId: 7 });
    mockPrisma.customer.update.mockResolvedValue({
      id: 12,
      businessId: 1,
      customerCode: 'C-100',
      fullName: 'Jane Doe',
      companyName: null,
      email: 'jane@example.com',
      phone: '254700000000',
      address: null,
      city: 'Nairobi',
      category: 'INDIVIDUAL',
      creditLimit: 0,
      balance: 0,
      status: 'active',
      userId: 44,
      business: { id: 1, name: 'Acme' },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.createCustomer({
      businessId: 1,
      customerCode: 'C-100',
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      phone: '254700000000',
      city: 'Nairobi',
      branchId: 5,
      password: 'Password123',
    });

    expect(mockPrisma.user.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 12 },
        data: { userId: 44 },
      })
    );
    expect(result).toEqual(
      expect.objectContaining({
        portalAccountCreated: true,
        userId: 44,
      })
    );
  });
});
