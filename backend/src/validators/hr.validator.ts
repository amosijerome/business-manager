import { z } from 'zod';

// Employment type enum
export const employmentTypeSchema = z.enum(['full_time', 'part_time', 'contract', 'intern']);

// Employee status enum
export const employeeStatusSchema = z.enum(['active', 'on_leave', 'suspended', 'terminated']);

// Attendance status enum
export const attendanceStatusSchema = z.enum(['present', 'absent', 'late', 'half_day', 'leave']);

// Leave type enum
export const leaveTypeSchema = z.enum(['annual', 'sick', 'casual', 'unpaid', 'other']);

// Department validators
export const createDepartmentSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional().nullable(),
    headId: z.number().int().positive().optional().nullable(),
  }),
});

export const updateDepartmentSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional().nullable(),
    headId: z.number().int().positive().optional().nullable(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});

// Position validators
export const createPositionSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    title: z.string().min(1).max(100),
    departmentId: z.number().int().positive().optional().nullable(),
    description: z.string().max(500).optional().nullable(),
  }),
});

export const updatePositionSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    title: z.string().min(1).max(100).optional(),
    departmentId: z.number().int().positive().optional().nullable(),
    description: z.string().max(500).optional().nullable(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});

// Employee validators
export const createEmployeeSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    branchId: z.number().int().positive().optional().nullable(),
    userId: z.number().int().positive().optional().nullable(),
    fullName: z.string().min(1).max(100),
    email: z.string().email().optional().nullable(),
    phone: z.string().max(20).optional().nullable(),
    departmentId: z.number().int().positive().optional().nullable(),
    positionId: z.number().int().positive().optional().nullable(),
    employmentDate: z.string(),
    employmentType: employmentTypeSchema,
    salary: z.number().min(0).optional().nullable(),
  }),
});

export const updateEmployeeSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    branchId: z.number().int().positive().optional().nullable(),
    fullName: z.string().min(1).max(100).optional(),
    email: z.string().email().optional().nullable(),
    phone: z.string().max(20).optional().nullable(),
    departmentId: z.number().int().positive().optional().nullable(),
    positionId: z.number().int().positive().optional().nullable(),
    employmentType: employmentTypeSchema.optional(),
    salary: z.number().min(0).optional().nullable(),
    status: employeeStatusSchema.optional(),
  }),
});

// Attendance validators
export const recordAttendanceSchema = z.object({
  body: z.object({
    employeeId: z.number().int().positive(),
    date: z.string(),
    checkIn: z.string().optional().nullable(),
    checkOut: z.string().optional().nullable(),
    status: attendanceStatusSchema,
    notes: z.string().max(500).optional().nullable(),
  }),
});

export const bulkAttendanceSchema = z.object({
  body: z.object({
    date: z.string(),
    records: z.array(z.object({
      employeeId: z.number().int().positive(),
      status: attendanceStatusSchema,
      checkIn: z.string().optional().nullable(),
      checkOut: z.string().optional().nullable(),
    })).min(1),
  }),
});

// Leave request validators
export const createLeaveRequestSchema = z.object({
  body: z.object({
    employeeId: z.number().int().positive(),
    leaveType: leaveTypeSchema,
    startDate: z.string(),
    endDate: z.string(),
    reason: z.string().min(5).max(1000),
  }).refine((data) => {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
  }, {
    message: 'Leave end date cannot be earlier than the start date',
    path: ['endDate'],
  }),
});

export const approveLeaveSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    notes: z.string().max(500).optional().nullable(),
  }),
});

export const rejectLeaveSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    reason: z.string().min(5).max(500),
  }),
});

export const payrollSummarySchema = z.object({
  query: z.object({
    employeeId: z.string().regex(/^\d+$/).transform(Number),
    startDate: z.string(),
    endDate: z.string(),
  }).refine((data) => {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
  }, {
    message: 'Pay period end date cannot be earlier than the start date',
    path: ['endDate'],
  }),
});

// Validator functions
export const validateCreateDepartment = (req: any, _res: any, next: any) => {
  try {
    createDepartmentSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateDepartment = (req: any, _res: any, next: any) => {
  try {
    updateDepartmentSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreatePosition = (req: any, _res: any, next: any) => {
  try {
    createPositionSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdatePosition = (req: any, _res: any, next: any) => {
  try {
    updatePositionSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateEmployee = (req: any, _res: any, next: any) => {
  try {
    createEmployeeSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateEmployee = (req: any, _res: any, next: any) => {
  try {
    updateEmployeeSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateRecordAttendance = (req: any, _res: any, next: any) => {
  try {
    recordAttendanceSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateBulkAttendance = (req: any, _res: any, next: any) => {
  try {
    bulkAttendanceSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateLeaveRequest = (req: any, _res: any, next: any) => {
  try {
    createLeaveRequestSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateApproveLeave = (req: any, _res: any, next: any) => {
  try {
    approveLeaveSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateRejectLeave = (req: any, _res: any, next: any) => {
  try {
    rejectLeaveSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validatePayrollSummary = (req: any, _res: any, next: any) => {
  try {
    payrollSummarySchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const payrollRegisterSchema = z.object({
  query: z.object({
    startDate: z.string(),
    endDate: z.string(),
    employeeId: z.string().regex(/^\d+$/).transform(Number).optional(),
  }).refine((data) => {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
  }, {
    message: 'Pay period end date cannot be earlier than the start date',
    path: ['endDate'],
  }),
});

export const validatePayrollRegister = (req: any, _res: any, next: any) => {
  try {
    payrollRegisterSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const taskStatusSchema = z.enum(['todo', 'in_progress', 'review', 'completed', 'cancelled']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);

export const assetStatusSchema = z.enum(['active', 'maintenance', 'retired', 'lost']);
export const assetTypeSchema = z.enum(['equipment', 'vehicle', 'furniture', 'it', 'property', 'other']);

export const createTaskSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    title: z.string().min(3).max(200),
    description: z.string().max(2000).optional().nullable(),
    assignedToId: z.number().int().positive().optional().nullable(),
    priority: taskPrioritySchema.optional(),
    status: taskStatusSchema.optional(),
    dueDate: z.string().optional().nullable(),
    createdBy: z.number().int().positive().optional().nullable(),
  }),
});

export const createAssetSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    name: z.string().min(2).max(200),
    assetType: assetTypeSchema,
    serialNumber: z.string().max(100).optional().nullable(),
    assignedToId: z.number().int().positive().optional().nullable(),
    status: assetStatusSchema.optional(),
    purchaseDate: z.string().optional().nullable(),
    purchaseCost: z.number().positive().optional().nullable(),
    location: z.string().max(200).optional().nullable(),
    notes: z.string().max(2000).optional().nullable(),
  }),
});

export const updateTaskSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    title: z.string().min(3).max(200).optional(),
    description: z.string().max(2000).optional().nullable(),
    assignedToId: z.number().int().positive().optional().nullable(),
    priority: taskPrioritySchema.optional(),
    status: taskStatusSchema.optional(),
    dueDate: z.string().optional().nullable(),
  }),
});

export const updateAssetSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    name: z.string().min(2).max(200).optional(),
    assetType: assetTypeSchema.optional(),
    serialNumber: z.string().max(100).optional().nullable(),
    assignedToId: z.number().int().positive().optional().nullable(),
    status: assetStatusSchema.optional(),
    purchaseDate: z.string().optional().nullable(),
    purchaseCost: z.number().positive().optional().nullable(),
    location: z.string().max(200).optional().nullable(),
    notes: z.string().max(2000).optional().nullable(),
  }),
});

export const getTasksSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assigneeId: z.string().regex(/^\d+$/).transform(Number).optional(),
    dueDate: z.string().optional(),
  }),
});

export const getAssetsSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    assignedToId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: assetStatusSchema.optional(),
    assetType: assetTypeSchema.optional(),
  }),
});

export const ticketStatusSchema = z.enum(['open', 'in_progress', 'resolved', 'closed']);
export const ticketPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);

export const createSupportTicketSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    title: z.string().min(3).max(200),
    description: z.string().min(10).max(2000),
    category: z.string().min(2).max(50),
    status: ticketStatusSchema.optional(),
    priority: ticketPrioritySchema.optional(),
    assignedToId: z.number().int().positive().optional().nullable(),
    createdBy: z.number().int().positive().optional().nullable(),
  }),
});

export const updateSupportTicketSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    title: z.string().min(3).max(200).optional(),
    description: z.string().min(10).max(2000).optional(),
    category: z.string().min(2).max(50).optional(),
    status: ticketStatusSchema.optional(),
    priority: ticketPrioritySchema.optional(),
    assignedToId: z.number().int().positive().optional().nullable(),
  }),
});

export const getSupportTicketsSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: ticketStatusSchema.optional(),
    priority: ticketPrioritySchema.optional(),
    assignedToId: z.string().regex(/^\d+$/).transform(Number).optional(),
    category: z.string().optional(),
  }),
});

export const projectStatusSchema = z.enum(['planning', 'active', 'on_hold', 'completed', 'cancelled']);
export const projectPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);

export const createProjectSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    name: z.string().min(3).max(200),
    description: z.string().max(2000).optional().nullable(),
    status: projectStatusSchema.optional(),
    priority: projectPrioritySchema.optional(),
    managerId: z.number().int().positive().optional().nullable(),
    startDate: z.string().optional().nullable(),
    endDate: z.string().optional().nullable(),
    budget: z.number().min(0).optional().nullable(),
    createdBy: z.number().int().positive().optional().nullable(),
  }).refine((data) => {
    if (!data.startDate || !data.endDate) return true;
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
  }, {
    message: 'Project end date cannot be earlier than the start date',
    path: ['endDate'],
  }),
});

export const updateProjectSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    name: z.string().min(3).max(200).optional(),
    description: z.string().max(2000).optional().nullable(),
    status: projectStatusSchema.optional(),
    priority: projectPrioritySchema.optional(),
    managerId: z.number().int().positive().optional().nullable(),
    startDate: z.string().optional().nullable(),
    endDate: z.string().optional().nullable(),
    budget: z.number().min(0).optional().nullable(),
  }).refine((data) => {
    if (!data.startDate || !data.endDate) return true;
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
  }, {
    message: 'Project end date cannot be earlier than the start date',
    path: ['endDate'],
  }),
});

export const getProjectsSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: projectStatusSchema.optional(),
    priority: projectPrioritySchema.optional(),
    managerId: z.string().regex(/^\d+$/).transform(Number).optional(),
  }),
});

export const validateCreateTask = (req: any, _res: any, next: any) => {
  try {
    createTaskSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateAsset = (req: any, _res: any, next: any) => {
  try {
    createAssetSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateTask = (req: any, _res: any, next: any) => {
  try {
    updateTaskSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateAsset = (req: any, _res: any, next: any) => {
  try {
    updateAssetSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetTasks = (req: any, _res: any, next: any) => {
  try {
    getTasksSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetAssets = (req: any, _res: any, next: any) => {
  try {
    getAssetsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateSupportTicket = (req: any, _res: any, next: any) => {
  try {
    createSupportTicketSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateSupportTicket = (req: any, _res: any, next: any) => {
  try {
    updateSupportTicketSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetSupportTickets = (req: any, _res: any, next: any) => {
  try {
    getSupportTicketsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateProject = (req: any, _res: any, next: any) => {
  try {
    createProjectSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateProject = (req: any, _res: any, next: any) => {
  try {
    updateProjectSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetProjects = (req: any, _res: any, next: any) => {
  try {
    getProjectsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
