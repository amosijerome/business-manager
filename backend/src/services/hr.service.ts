import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

const formatLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export class HRService {
  /**
   * Generate employee code
   */
  private async generateEmployeeCode(businessId: number): Promise<string> {
    const count = await prisma.employee.count({ where: { businessId } });
    return `EMP-${(count + 1).toString().padStart(5, '0')}`;
  }

  private getWorkdaysInRange(startDate: Date, endDate: Date): Date[] {
    const days: Date[] = [];
    const cursor = new Date(startDate);
    cursor.setHours(0, 0, 0, 0);

    const finalDate = new Date(endDate);
    finalDate.setHours(0, 0, 0, 0);

    while (cursor <= finalDate) {
      const dayOfWeek = cursor.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        days.push(new Date(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return days;
  }

  // ============ DEPARTMENTS ============

  async getAllDepartments(businessId: number, status?: string) {
    const where: any = { businessId };
    if (status) where.status = status;

    return await prisma.department.findMany({
      where,
      include: {
        _count: { select: { employees: true, positions: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getDepartmentById(id: number) {
    const dept = await prisma.department.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        employees: { select: { id: true, employeeCode: true, fullName: true } },
        positions: { select: { id: true, title: true } },
      },
    });
    if (!dept) throw new Error('Department not found');
    return dept;
  }

  async createDepartment(data: {
    businessId: number;
    name: string;
    description?: string | null;
    headId?: number | null;
  }) {
    const dept = await prisma.department.create({
      data: {
        businessId: data.businessId,
        name: data.name,
        description: data.description,
        headId: data.headId,
        status: 'active',
      },
    });
    logger.info(`Department created: ${dept.name}`);
    return dept;
  }

  async updateDepartment(id: number, data: any) {
    const dept = await prisma.department.update({
      where: { id },
      data,
    });
    logger.info(`Department updated: ${dept.name}`);
    return dept;
  }

  async deleteDepartment(id: number) {
    const dept = await prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!dept) throw new Error('Department not found');
    if (dept._count.employees > 0) throw new Error('Cannot delete department with employees');

    await prisma.department.delete({ where: { id } });
    logger.info(`Department deleted: ${dept.name}`);
    return { message: 'Department deleted successfully' };
  }

  // ============ POSITIONS ============

  async getAllPositions(businessId: number, departmentId?: number, status?: string) {
    const where: any = { businessId };
    if (departmentId) where.departmentId = departmentId;
    if (status) where.status = status;

    return await prisma.position.findMany({
      where,
      include: {
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
      orderBy: { title: 'asc' },
    });
  }

  async getPositionById(id: number) {
    const position = await prisma.position.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        employees: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
    if (!position) throw new Error('Position not found');
    return position;
  }

  async createPosition(data: {
    businessId: number;
    title: string;
    departmentId?: number | null;
    description?: string | null;
  }) {
    const position = await prisma.position.create({
      data: {
        businessId: data.businessId,
        title: data.title,
        departmentId: data.departmentId,
        description: data.description,
        status: 'active',
      },
    });
    logger.info(`Position created: ${position.title}`);
    return position;
  }

  async updatePosition(id: number, data: any) {
    const position = await prisma.position.update({
      where: { id },
      data,
    });
    logger.info(`Position updated: ${position.title}`);
    return position;
  }

  async deletePosition(id: number) {
    const position = await prisma.position.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!position) throw new Error('Position not found');
    if (position._count.employees > 0) throw new Error('Cannot delete position with employees');

    await prisma.position.delete({ where: { id } });
    logger.info(`Position deleted: ${position.title}`);
    return { message: 'Position deleted successfully' };
  }

  // ============ EMPLOYEES ============

  async getAllEmployees(options: {
    page?: number;
    limit?: number;
    businessId?: number;
    branchId?: number;
    departmentId?: number;
    status?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);
    const where: any = {};
    if (options.businessId) where.businessId = options.businessId;
    if (options.branchId) where.branchId = options.branchId;
    if (options.departmentId) where.departmentId = options.departmentId;
    if (options.status) where.status = options.status;

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take,
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
          position: { select: { id: true, title: true } },
        },
        orderBy: { fullName: 'asc' },
      }),
      prisma.employee.count({ where }),
    ]);

    return {
      data: employees,
      pagination: { page, limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  async getEmployeeById(id: number) {
    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        position: { select: { id: true, title: true } },
      },
    });
    if (!employee) throw new Error('Employee not found');
    return employee;
  }

  async createEmployee(data: {
    businessId: number;
    branchId?: number | null;
    userId?: number | null;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    departmentId?: number | null;
    positionId?: number | null;
    employmentDate: string;
    employmentType: string;
    salary?: number | null;
  }) {
    const employeeCode = await this.generateEmployeeCode(data.businessId);

    const employee = await prisma.employee.create({
      data: {
        businessId: data.businessId,
        branchId: data.branchId,
        userId: data.userId,
        employeeCode,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        departmentId: data.departmentId,
        positionId: data.positionId,
        employmentDate: new Date(data.employmentDate),
        employmentType: data.employmentType as any,
        salary: data.salary ? new Prisma.Decimal(data.salary) : null,
        status: 'active',
      },
      include: {
        department: { select: { id: true, name: true } },
        position: { select: { id: true, title: true } },
      },
    });

    logger.info(`Employee created: ${employee.employeeCode} - ${employee.fullName}`);
    return employee;
  }

  async updateEmployee(id: number, data: any) {
    if (data.salary !== undefined && data.salary !== null) {
      data.salary = new Prisma.Decimal(data.salary);
    }

    const employee = await prisma.employee.update({
      where: { id },
      data,
      include: {
        department: { select: { id: true, name: true } },
        position: { select: { id: true, title: true } },
      },
    });

    logger.info(`Employee updated: ${employee.employeeCode}`);
    return employee;
  }

  async deleteEmployee(id: number) {
    const employee = await prisma.employee.findUnique({ where: { id } });
    if (!employee) throw new Error('Employee not found');

    await prisma.employee.delete({ where: { id } });
    logger.info(`Employee deleted: ${employee.employeeCode}`);
    return { message: 'Employee deleted successfully' };
  }

  // ============ ATTENDANCE ============

  async getAttendance(employeeId?: number, date?: string, startDate?: string, endDate?: string) {
    const where: any = {};
    if (employeeId) where.employeeId = employeeId;

    if (date) {
      where.date = new Date(date);
    } else if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate);
    }

    return await prisma.attendance.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
      orderBy: [{ date: 'desc' }, { employeeId: 'asc' }],
    });
  }

  async recordAttendance(businessId: number, data: {
    employeeId: number;
    date: string;
    checkIn?: string | null;
    checkOut?: string | null;
    status: string;
    notes?: string | null;
  }) {
    const employee = await prisma.employee.findFirst({ where: { id: data.employeeId, businessId } });
    if (!employee) throw new Error('Employee not found');

    const attendance = await prisma.attendance.upsert({
      where: {
        employeeId_date: {
          employeeId: data.employeeId,
          date: new Date(data.date),
        },
      },
      update: {
        checkIn: data.checkIn,
        checkOut: data.checkOut,
        status: data.status as any,
        notes: data.notes,
      },
      create: {
        businessId,
        employeeId: data.employeeId,
        date: new Date(data.date),
        checkIn: data.checkIn,
        checkOut: data.checkOut,
        status: data.status as any,
        notes: data.notes,
      },
    });

    logger.info(`Attendance recorded: Employee ${data.employeeId} - ${data.date}`);
    return attendance;
  }

  async bulkRecordAttendance(businessId: number, date: string, records: Array<{
    employeeId: number;
    status: string;
    checkIn?: string | null;
    checkOut?: string | null;
  }>) {
    await prisma.$transaction(
      records.map(record =>
        prisma.attendance.upsert({
          where: {
            employeeId_date: {
              employeeId: record.employeeId,
              date: new Date(date),
            },
          },
          update: {
            checkIn: record.checkIn,
            checkOut: record.checkOut,
            status: record.status as any,
          },
          create: {
            businessId,
            employeeId: record.employeeId,
            date: new Date(date),
            checkIn: record.checkIn,
            checkOut: record.checkOut,
            status: record.status as any,
          },
        })
      )
    );

    logger.info(`Bulk attendance recorded: ${records.length} employees - ${date}`);
    return { message: `Attendance recorded for ${records.length} employees` };
  }

  // ============ LEAVE REQUESTS ============

  async calculatePayrollSummary(data: {
    businessId: number;
    employeeId: number;
    startDate: string;
    endDate: string;
  }) {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new Error('Pay period start and end dates must be valid dates');
    }

    if (end < start) {
      throw new Error('Pay period end date cannot be earlier than the start date');
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: data.employeeId,
        businessId: data.businessId,
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        salary: true,
      },
    });

    if (!employee) throw new Error('Employee not found');
    if (!employee.salary) throw new Error('Employee salary is not configured');

    const workdays = this.getWorkdaysInRange(start, end);
    const totalWorkingDays = workdays.length;
    const attendance = await prisma.attendance.findMany({
      where: {
        businessId: data.businessId,
        employeeId: data.employeeId,
        date: {
          gte: start,
          lte: end,
        },
      },
    });

    const approvedLeave = await prisma.leaveRequest.findMany({
      where: {
        businessId: data.businessId,
        employeeId: data.employeeId,
        status: 'approved',
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });

    const attendanceMap = new Map<string, string>();
    for (const record of attendance) {
      attendanceMap.set(formatLocalDateKey(new Date(record.date)), record.status);
    }

    const unpaidLeaveDates = new Set<string>();
    for (const leave of approvedLeave) {
      if (leave.leaveType !== 'unpaid') continue;

      const leaveStart = new Date(leave.startDate);
      const leaveEnd = new Date(leave.endDate);
      const cursor = new Date(Math.max(start.getTime(), leaveStart.getTime()));
      const finalDate = new Date(Math.min(end.getTime(), leaveEnd.getTime()));

      while (cursor <= finalDate) {
        const dayOfWeek = cursor.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          unpaidLeaveDates.add(formatLocalDateKey(cursor));
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    let paidDays = 0;
    let deductionDays = 0;

    for (const day of workdays) {
      const key = formatLocalDateKey(day);
      const status = attendanceMap.get(key);

      if (unpaidLeaveDates.has(key)) {
        deductionDays += 1;
        if (status === 'half_day') {
          paidDays += 0.5;
          deductionDays += 0.5;
        }
        continue;
      }

      if (status === 'absent' || status === 'leave') {
        deductionDays += 1;
        continue;
      }

      if (status === 'half_day') {
        paidDays += 0.5;
        deductionDays += 0.5;
        continue;
      }

      paidDays += 1;
    }

    const salaryNumber = Number(employee.salary);
    const dailyRate = totalWorkingDays > 0 ? salaryNumber / totalWorkingDays : 0;
    const grossPay = Number((dailyRate * paidDays).toFixed(2));
    const totalDeductions = Number((dailyRate * deductionDays).toFixed(2));
    const netPay = Number((grossPay - totalDeductions).toFixed(2));

    return {
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      employeeName: employee.fullName,
      businessId: data.businessId,
      periodStart: start,
      periodEnd: end,
      salary: salaryNumber,
      workingDays: totalWorkingDays,
      paidDays: Number(paidDays.toFixed(2)),
      deductionDays: Number(deductionDays.toFixed(2)),
      dailyRate: Number(dailyRate.toFixed(2)),
      grossPay,
      totalDeductions,
      netPay,
    };
  }

  async getPayrollRegister(data: {
    businessId: number;
    startDate: string;
    endDate: string;
    employeeId?: number;
  }) {
    const employees = await prisma.employee.findMany({
      where: {
        businessId: data.businessId,
        ...(data.employeeId ? { id: data.employeeId } : {}),
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        salary: true,
      },
      orderBy: { fullName: 'asc' },
    });

    const results = await Promise.all(
      employees.map(employee => this.calculatePayrollSummary({
        businessId: data.businessId,
        employeeId: employee.id,
        startDate: data.startDate,
        endDate: data.endDate,
      }))
    );

    return results;
  }

  async getAssets(options: {
    businessId: number;
    assignedToId?: number;
    status?: string;
    assetType?: string;
  }) {
    const where: any = { businessId: options.businessId };
    if (options.assignedToId) where.assignedToId = options.assignedToId;
    if (options.status) where.status = options.status;
    if (options.assetType) where.assetType = options.assetType;

    return await (prisma as any).asset.findMany({
      where,
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
      orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getAssetById(id: number) {
    const asset = await (prisma as any).asset.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    if (!asset) throw new Error('Asset not found');
    return asset;
  }

  async createAsset(data: {
    businessId: number;
    name: string;
    assetType: string;
    serialNumber?: string | null;
    assignedToId?: number | null;
    status?: string;
    purchaseDate?: string | null;
    purchaseCost?: number | null;
    location?: string | null;
    notes?: string | null;
  }) {
    if (!data.name || data.name.trim().length < 2) {
      throw new Error('Asset name must be at least 2 characters long');
    }

    if (data.assignedToId) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: data.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const purchaseDate = data.purchaseDate ? new Date(data.purchaseDate) : null;
    if (purchaseDate && Number.isNaN(purchaseDate.getTime())) {
      throw new Error('Asset purchase date must be a valid date');
    }

    const asset = await (prisma as any).asset.create({
      data: {
        businessId: data.businessId,
        name: data.name.trim(),
        assetType: data.assetType,
        serialNumber: data.serialNumber ?? null,
        assignedToId: data.assignedToId ?? null,
        status: data.status ?? 'active',
        purchaseDate,
        purchaseCost: data.purchaseCost ?? null,
        location: data.location ?? null,
        notes: data.notes ?? null,
      },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Asset created: ${asset.name} (ID: ${asset.id})`);
    return asset;
  }

  async updateAsset(id: number, data: Partial<{
    name: string;
    assetType: string;
    serialNumber: string | null;
    assignedToId: number | null;
    status: string;
    purchaseDate: string | null;
    purchaseCost: number | null;
    location: string | null;
    notes: string | null;
  }>) {
    const existing = await (prisma as any).asset.findUnique({ where: { id } });
    if (!existing) throw new Error('Asset not found');

    if (data.assignedToId !== undefined && data.assignedToId !== null) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: existing.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const purchaseDate = data.purchaseDate !== undefined ? (data.purchaseDate ? new Date(data.purchaseDate) : null) : undefined;
    if (purchaseDate && Number.isNaN(purchaseDate.getTime())) {
      throw new Error('Asset purchase date must be a valid date');
    }

    const asset = await (prisma as any).asset.update({
      where: { id },
      data: {
        ...data,
        ...(purchaseDate !== undefined ? { purchaseDate } : {}),
      },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Asset updated: ${asset.name} (ID: ${asset.id})`);
    return asset;
  }

  async deleteAsset(id: number) {
    const asset = await (prisma as any).asset.findUnique({ where: { id } });
    if (!asset) throw new Error('Asset not found');

    await (prisma as any).asset.delete({ where: { id } });
    logger.info(`Asset deleted: ${asset.name} (ID: ${asset.id})`);
    return { message: 'Asset deleted successfully' };
  }

  async getSupportTickets(options: {
    businessId: number;
    status?: string;
    priority?: string;
    assignedToId?: number;
    category?: string;
  }) {
    const where: any = { businessId: options.businessId };
    if (options.status) where.status = options.status;
    if (options.priority) where.priority = options.priority;
    if (options.assignedToId) where.assignedToId = options.assignedToId;
    if (options.category) where.category = options.category;

    return await (prisma as any).supportTicket.findMany({
      where,
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getSupportTicketById(id: number) {
    const ticket = await (prisma as any).supportTicket.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    if (!ticket) throw new Error('Support ticket not found');
    return ticket;
  }

  async createSupportTicket(data: {
    businessId: number;
    title: string;
    description: string;
    category: string;
    status?: string;
    priority?: string;
    assignedToId?: number | null;
    createdBy?: number | null;
  }) {
    if (!data.title || data.title.trim().length < 3) {
      throw new Error('Support ticket title must be at least 3 characters long');
    }

    if (!data.description || data.description.trim().length < 10) {
      throw new Error('Support ticket description must be at least 10 characters long');
    }

    if (!data.category || data.category.trim().length < 2) {
      throw new Error('Support ticket category is required');
    }

    if (data.assignedToId) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: data.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const ticket = await (prisma as any).supportTicket.create({
      data: {
        businessId: data.businessId,
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category.trim(),
        status: data.status ?? 'open',
        priority: data.priority ?? 'medium',
        assignedToId: data.assignedToId ?? null,
        createdBy: data.createdBy ?? null,
      },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Support ticket created: ${ticket.title} (ID: ${ticket.id})`);
    return ticket;
  }

  async updateSupportTicket(id: number, data: Partial<{
    title: string;
    description: string;
    category: string;
    status: string;
    priority: string;
    assignedToId: number | null;
  }>) {
    const existing = await (prisma as any).supportTicket.findUnique({ where: { id } });
    if (!existing) throw new Error('Support ticket not found');

    if (data.assignedToId !== undefined && data.assignedToId !== null) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: existing.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const updateData: any = { ...data };
    if (data.status && ['resolved', 'closed'].includes(data.status)) {
      updateData.resolvedAt = new Date();
    }
    if (data.status && !['resolved', 'closed'].includes(data.status)) {
      updateData.resolvedAt = null;
    }

    const ticket = await (prisma as any).supportTicket.update({
      where: { id },
      data: updateData,
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Support ticket updated: ${ticket.title} (ID: ${ticket.id})`);
    return ticket;
  }

  async deleteSupportTicket(id: number) {
    const ticket = await (prisma as any).supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new Error('Support ticket not found');

    await (prisma as any).supportTicket.delete({ where: { id } });
    logger.info(`Support ticket deleted: ${ticket.title} (ID: ${ticket.id})`);
    return { message: 'Support ticket deleted successfully' };
  }

  async getProjects(options: {
    businessId: number;
    status?: string;
    priority?: string;
    managerId?: number;
  }) {
    const where: any = { businessId: options.businessId };
    if (options.status) where.status = options.status;
    if (options.priority) where.priority = options.priority;
    if (options.managerId) where.managerId = options.managerId;

    return await (prisma as any).project.findMany({
      where,
      include: {
        manager: { select: { id: true, employeeCode: true, fullName: true } },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getProjectById(id: number) {
    const project = await (prisma as any).project.findUnique({
      where: { id },
      include: {
        manager: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    if (!project) throw new Error('Project not found');
    return project;
  }

  async createProject(data: {
    businessId: number;
    name: string;
    description?: string | null;
    status?: string;
    priority?: string;
    managerId?: number | null;
    startDate?: string | null;
    endDate?: string | null;
    budget?: number | null;
    createdBy?: number | null;
  }) {
    if (!data.name || data.name.trim().length < 3) {
      throw new Error('Project name must be at least 3 characters long');
    }

    if (data.managerId) {
      const manager = await prisma.employee.findFirst({
        where: {
          id: data.managerId,
          businessId: data.businessId,
        },
      });

      if (!manager) {
        throw new Error('Project manager not found in this business');
      }
    }

    const startDate = data.startDate ? new Date(data.startDate) : null;
    const endDate = data.endDate ? new Date(data.endDate) : null;

    if (startDate && Number.isNaN(startDate.getTime())) {
      throw new Error('Project start date must be a valid date');
    }
    if (endDate && Number.isNaN(endDate.getTime())) {
      throw new Error('Project end date must be a valid date');
    }
    if (startDate && endDate && endDate < startDate) {
      throw new Error('Project end date cannot be earlier than the start date');
    }

    const project = await (prisma as any).project.create({
      data: {
        businessId: data.businessId,
        name: data.name.trim(),
        description: data.description ?? null,
        status: data.status ?? 'planning',
        priority: data.priority ?? 'medium',
        managerId: data.managerId ?? null,
        startDate,
        endDate,
        budget: data.budget ?? null,
        createdBy: data.createdBy ?? null,
      },
      include: {
        manager: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Project created: ${project.name} (ID: ${project.id})`);
    return project;
  }

  async updateProject(id: number, data: Partial<{
    name: string;
    description: string | null;
    status: string;
    priority: string;
    managerId: number | null;
    startDate: string | null;
    endDate: string | null;
    budget: number | null;
  }>) {
    const existing = await (prisma as any).project.findUnique({ where: { id } });
    if (!existing) throw new Error('Project not found');

    if (data.managerId !== undefined && data.managerId !== null) {
      const manager = await prisma.employee.findFirst({
        where: {
          id: data.managerId,
          businessId: existing.businessId,
        },
      });

      if (!manager) {
        throw new Error('Project manager not found in this business');
      }
    }

    const startDate = data.startDate !== undefined ? (data.startDate ? new Date(data.startDate) : null) : undefined;
    const endDate = data.endDate !== undefined ? (data.endDate ? new Date(data.endDate) : null) : undefined;

    if (startDate && Number.isNaN(startDate.getTime())) throw new Error('Project start date must be a valid date');
    if (endDate && Number.isNaN(endDate.getTime())) throw new Error('Project end date must be a valid date');
    if (startDate && endDate && endDate < startDate) throw new Error('Project end date cannot be earlier than the start date');

    const project = await (prisma as any).project.update({
      where: { id },
      data: {
        ...data,
        ...(startDate !== undefined ? { startDate } : {}),
        ...(endDate !== undefined ? { endDate } : {}),
      },
      include: {
        manager: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Project updated: ${project.name} (ID: ${project.id})`);
    return project;
  }

  async deleteProject(id: number) {
    const project = await (prisma as any).project.findUnique({ where: { id } });
    if (!project) throw new Error('Project not found');

    await (prisma as any).project.delete({ where: { id } });
    logger.info(`Project deleted: ${project.name} (ID: ${project.id})`);
    return { message: 'Project deleted successfully' };
  }

  async getTasks(options: {
    businessId: number;
    status?: string;
    priority?: string;
    assigneeId?: number;
    dueDate?: string;
  }) {
    const where: any = { businessId: options.businessId };
    if (options.status) where.status = options.status;
    if (options.priority) where.priority = options.priority;
    if (options.assigneeId) where.assignedToId = options.assigneeId;
    if (options.dueDate) where.dueDate = new Date(options.dueDate);

    return await (prisma as any).task.findMany({
      where,
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getTaskById(id: number) {
    const task = await (prisma as any).task.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    if (!task) throw new Error('Task not found');
    return task;
  }

  async createTask(data: {
    businessId: number;
    title: string;
    description?: string | null;
    assignedToId?: number | null;
    priority?: string;
    status?: string;
    dueDate?: string | null;
    createdBy?: number | null;
  }) {
    if (!data.title || data.title.trim().length < 3) {
      throw new Error('Task title must be at least 3 characters long');
    }

    if (data.assignedToId) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: data.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (dueDate && Number.isNaN(dueDate.getTime())) {
      throw new Error('Task due date must be a valid date');
    }

    const task = await (prisma as any).task.create({
      data: {
        businessId: data.businessId,
        title: data.title.trim(),
        description: data.description ?? null,
        assignedToId: data.assignedToId ?? null,
        priority: data.priority ?? 'medium',
        status: data.status ?? 'todo',
        dueDate,
        createdBy: data.createdBy ?? null,
      },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Task created: ${task.title} (ID: ${task.id})`);
    return task;
  }

  async updateTask(id: number, data: Partial<{
    title: string;
    description: string | null;
    assignedToId: number | null;
    priority: string;
    status: string;
    dueDate: string | null;
  }>) {
    const existing = await (prisma as any).task.findUnique({ where: { id } });
    if (!existing) throw new Error('Task not found');

    if (data.assignedToId !== undefined && data.assignedToId !== null) {
      const assignee = await prisma.employee.findFirst({
        where: {
          id: data.assignedToId,
          businessId: existing.businessId,
        },
      });

      if (!assignee) {
        throw new Error('Assigned employee not found in this business');
      }
    }

    const dueDate = data.dueDate !== undefined ? (data.dueDate ? new Date(data.dueDate) : null) : undefined;
    if (dueDate && Number.isNaN(dueDate.getTime())) {
      throw new Error('Task due date must be a valid date');
    }

    const task = await (prisma as any).task.update({
      where: { id },
      data: {
        ...data,
        ...(dueDate !== undefined ? { dueDate } : {}),
      },
      include: {
        assignee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Task updated: ${task.title} (ID: ${task.id})`);
    return task;
  }

  async deleteTask(id: number) {
    const task = await (prisma as any).task.findUnique({ where: { id } });
    if (!task) throw new Error('Task not found');

    await (prisma as any).task.delete({ where: { id } });
    logger.info(`Task deleted: ${task.title} (ID: ${task.id})`);
    return { message: 'Task deleted successfully' };
  }

  async getLeaveRequests(employeeId?: number, status?: string) {
    const where: any = {};
    if (employeeId) where.employeeId = employeeId;
    if (status) where.status = status;

    return await prisma.leaveRequest.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        approver: { select: { id: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getLeaveRequestById(id: number) {
    const leave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
        approver: { select: { id: true, email: true } },
      },
    });
    if (!leave) throw new Error('Leave request not found');
    return leave;
  }

  async createLeaveRequest(data: {
    employeeId: number;
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
  }) {
    const employee = await prisma.employee.findUnique({ where: { id: data.employeeId } });
    if (!employee) throw new Error('Employee not found');

    const start = new Date(data.startDate);
    const end = new Date(data.endDate);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new Error('Leave start and end dates must be valid dates');
    }

    if (end < start) {
      throw new Error('Leave end date cannot be earlier than the start date');
    }

    const overlap = await prisma.leaveRequest.findFirst({
      where: {
        employeeId: data.employeeId,
        status: { in: ['pending', 'approved'] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });

    if (overlap) {
      throw new Error('Employee already has an approved or pending leave request that overlaps this period');
    }

    // Calculate days
    const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    const leave = await prisma.leaveRequest.create({
      data: {
        businessId: employee.businessId,
        employeeId: data.employeeId,
        leaveType: data.leaveType as any,
        startDate: start,
        endDate: end,
        days,
        reason: data.reason,
        status: 'pending',
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Leave request created: ${leave.id} - ${employee.employeeCode}`);
    return leave;
  }

  async approveLeaveRequest(id: number, userId: number, notes?: string | null) {
    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) throw new Error('Leave request not found');
    if (leave.status !== 'pending') throw new Error('Only pending requests can be approved');

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'approved',
        approvedBy: userId,
        approvedAt: new Date(),
        notes,
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Leave request approved: ${id}`);
    return updated;
  }

  async rejectLeaveRequest(id: number, userId: number, reason: string) {
    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) throw new Error('Leave request not found');
    if (leave.status !== 'pending') throw new Error('Only pending requests can be rejected');

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'rejected',
        approvedBy: userId,
        approvedAt: new Date(),
        notes: reason,
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });

    logger.info(`Leave request rejected: ${id}`);
    return updated;
  }
}

export default new HRService();
