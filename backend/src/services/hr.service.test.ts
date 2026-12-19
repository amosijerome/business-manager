const mockPrisma = {
  employee: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  attendance: {
    findMany: jest.fn(),
  },
  leaveRequest: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  task: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  asset: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  supportTicket: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  project: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
  Prisma: {},
}));

import HRService from './hr.service';

describe('HRService.createLeaveRequest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findUnique.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
    });
    mockPrisma.leaveRequest.findMany.mockResolvedValue([]);
    mockPrisma.leaveRequest.create.mockResolvedValue({
      id: 55,
      businessId: 7,
      employeeId: 42,
      leaveType: 'annual',
      startDate: new Date('2026-11-20'),
      endDate: new Date('2026-11-23'),
      days: 4,
      status: 'pending',
    });
  });

  it('rejects overlapping leave requests for the same employee', async () => {
    mockPrisma.leaveRequest.findFirst.mockResolvedValue({
      id: 10,
      employeeId: 42,
      status: 'approved',
      startDate: new Date('2026-11-21'),
      endDate: new Date('2026-11-22'),
    });

    await expect(
      HRService.createLeaveRequest({
        employeeId: 42,
        leaveType: 'annual',
        startDate: '2026-11-20',
        endDate: '2026-11-23',
        reason: 'Family leave request',
      })
    ).rejects.toThrow('Employee already has an approved or pending leave request that overlaps this period');
  });
});

describe('HRService.calculatePayrollSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
      salary: 1000,
    });
    mockPrisma.attendance.findMany.mockResolvedValue([
      { employeeId: 42, date: new Date('2026-11-02'), status: 'present' },
      { employeeId: 42, date: new Date('2026-11-03'), status: 'absent' },
      { employeeId: 42, date: new Date('2026-11-04'), status: 'half_day' },
      { employeeId: 42, date: new Date('2026-11-05'), status: 'present' },
    ]);
    mockPrisma.leaveRequest.findMany.mockResolvedValue([
      {
        employeeId: 42,
        businessId: 7,
        status: 'approved',
        leaveType: 'unpaid',
        startDate: new Date('2026-11-03'),
        endDate: new Date('2026-11-03'),
      },
    ]);
  });

  it('calculates gross, deductions, and net pay for a pay period', async () => {
    const summary = await HRService.calculatePayrollSummary({
      businessId: 7,
      employeeId: 42,
      startDate: '2026-11-02',
      endDate: '2026-11-05',
    });

    expect(summary.workingDays).toBe(4);
    expect(summary.paidDays).toBe(2.5);
    expect(summary.deductionDays).toBe(1.5);
    expect(summary.grossPay).toBe(625);
    expect(summary.totalDeductions).toBe(375);
    expect(summary.netPay).toBe(250);
  });
});

describe('HRService.getPayrollRegister', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findMany.mockResolvedValue([
      { id: 42, employeeCode: 'EMP-00001', fullName: 'Jane Doe', salary: 1000 },
      { id: 43, employeeCode: 'EMP-00002', fullName: 'John Smith', salary: 2000 },
    ]);

    mockPrisma.employee.findFirst.mockImplementation(({ where }) => {
      if (where.id === 42) {
        return Promise.resolve({
          id: 42,
          businessId: 7,
          employeeCode: 'EMP-00001',
          fullName: 'Jane Doe',
          salary: 1000,
        });
      }
      return Promise.resolve({
        id: 43,
        businessId: 7,
        employeeCode: 'EMP-00002',
        fullName: 'John Smith',
        salary: 2000,
      });
    });

    mockPrisma.attendance.findMany.mockImplementation(({ where }) => {
      if (where.employeeId === 42) {
        return Promise.resolve([
          { employeeId: 42, date: new Date('2026-11-02'), status: 'present' },
          { employeeId: 42, date: new Date('2026-11-03'), status: 'absent' },
          { employeeId: 42, date: new Date('2026-11-04'), status: 'half_day' },
          { employeeId: 42, date: new Date('2026-11-05'), status: 'present' },
        ]);
      }

      return Promise.resolve([
        { employeeId: 43, date: new Date('2026-11-02'), status: 'present' },
        { employeeId: 43, date: new Date('2026-11-03'), status: 'present' },
        { employeeId: 43, date: new Date('2026-11-04'), status: 'present' },
        { employeeId: 43, date: new Date('2026-11-05'), status: 'present' },
      ]);
    });

    mockPrisma.leaveRequest.findMany.mockImplementation(({ where }) => {
      if (where.employeeId === 42) {
        return Promise.resolve([
          {
            employeeId: 42,
            businessId: 7,
            status: 'approved',
            leaveType: 'unpaid',
            startDate: new Date('2026-11-03'),
            endDate: new Date('2026-11-03'),
          },
        ]);
      }

      return Promise.resolve([]);
    });
  });

  it('builds a payroll register for all active employees in the period', async () => {
    const register = await HRService.getPayrollRegister({
      businessId: 7,
      startDate: '2026-11-02',
      endDate: '2026-11-05',
    });

    expect(register).toHaveLength(2);
    expect(register[0].employeeCode).toBe('EMP-00001');
    expect(register[0].netPay).toBe(250);
    expect(register[1].employeeCode).toBe('EMP-00002');
    expect(register[1].netPay).toBe(2000);
  });
});

describe('HRService.createTask', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
    });
    mockPrisma.task.create.mockResolvedValue({
      id: 77,
      businessId: 7,
      title: 'Follow up on onboarding',
      status: 'todo',
      priority: 'high',
      assignedToId: 42,
      dueDate: new Date('2026-11-20'),
    });
  });

  it('creates a task for an employee in the same business', async () => {
    const task = await HRService.createTask({
      businessId: 7,
      title: 'Follow up on onboarding',
      description: 'Contact all new hires and confirm start dates',
      assignedToId: 42,
      priority: 'high',
      dueDate: '2026-11-20',
      createdBy: 9,
    });

    expect(task.id).toBe(77);
    expect(task.status).toBe('todo');
    expect(task.priority).toBe('high');
  });
});

describe('HRService.createAsset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
    });
    mockPrisma.asset.create.mockResolvedValue({
      id: 88,
      businessId: 7,
      name: 'Dell Laptop',
      assetType: 'equipment',
      serialNumber: 'DL-1001',
      assignedToId: 42,
      status: 'active',
      purchaseDate: new Date('2026-11-01'),
      purchaseCost: 1200,
    });
  });

  it('creates an asset assigned to a valid employee in the same business', async () => {
    const asset = await HRService.createAsset({
      businessId: 7,
      name: 'Dell Laptop',
      assetType: 'equipment',
      serialNumber: 'DL-1001',
      assignedToId: 42,
      status: 'active',
      purchaseDate: '2026-11-01',
      purchaseCost: 1200,
    });

    expect(asset.id).toBe(88);
    expect(asset.name).toBe('Dell Laptop');
    expect(asset.status).toBe('active');
  });
});

describe('HRService.createSupportTicket', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
    });
    mockPrisma.supportTicket.create.mockResolvedValue({
      id: 99,
      businessId: 7,
      title: 'Printer not connecting',
      description: 'The office printer is offline after the update.',
      category: 'hardware',
      status: 'open',
      priority: 'high',
      assignedToId: 42,
      createdBy: 9,
    });
  });

  it('creates a support ticket with a valid assignee in the same business', async () => {
    const ticket = await HRService.createSupportTicket({
      businessId: 7,
      title: 'Printer not connecting',
      description: 'The office printer is offline after the update.',
      category: 'hardware',
      priority: 'high',
      assignedToId: 42,
      createdBy: 9,
    });

    expect(ticket.id).toBe(99);
    expect(ticket.status).toBe('open');
    expect(ticket.priority).toBe('high');
  });
});

describe('HRService.createProject', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: 42,
      businessId: 7,
      employeeCode: 'EMP-00001',
      fullName: 'Jane Doe',
    });
    mockPrisma.project.create.mockResolvedValue({
      id: 120,
      businessId: 7,
      name: 'Website Refresh',
      description: 'Modernize brand and sales pages',
      status: 'planning',
      priority: 'high',
      managerId: 42,
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-20'),
      budget: 15000,
      createdBy: 9,
    });
  });

  it('creates a project with a valid business manager assignment', async () => {
    const project = await HRService.createProject({
      businessId: 7,
      name: 'Website Refresh',
      description: 'Modernize brand and sales pages',
      status: 'planning',
      priority: 'high',
      managerId: 42,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      budget: 15000,
      createdBy: 9,
    });

    expect(project.id).toBe(120);
    expect(project.status).toBe('planning');
    expect(project.managerId).toBe(42);
  });
});
