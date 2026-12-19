import { Response, NextFunction } from 'express';
import hrService from '../services/hr.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

// ============ DEPARTMENTS ============

export const getAllDepartments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const depts = await hrService.getAllDepartments(
      Number(req.query.businessId),
      req.query.status as string
    );
    successResponse(res, depts, 'Departments retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getDepartmentById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const dept = await hrService.getDepartmentById(Number(req.params.id));
    successResponse(res, dept, 'Department retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createDepartment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const dept = await hrService.createDepartment(req.body);
    successResponse(res, dept, 'Department created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateDepartment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const dept = await hrService.updateDepartment(Number(req.params.id), req.body);
    successResponse(res, dept, 'Department updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteDepartment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteDepartment(Number(req.params.id));
    successResponse(res, result, 'Department deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ POSITIONS ============

export const getAllPositions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const positions = await hrService.getAllPositions(
      Number(req.query.businessId),
      req.query.departmentId ? Number(req.query.departmentId) : undefined,
      req.query.status as string
    );
    successResponse(res, positions, 'Positions retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPositionById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const position = await hrService.getPositionById(Number(req.params.id));
    successResponse(res, position, 'Position retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createPosition = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const position = await hrService.createPosition(req.body);
    successResponse(res, position, 'Position created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updatePosition = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const position = await hrService.updatePosition(Number(req.params.id), req.body);
    successResponse(res, position, 'Position updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deletePosition = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deletePosition(Number(req.params.id));
    successResponse(res, result, 'Position deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ EMPLOYEES ============

export const getAllEmployees = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.getAllEmployees({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      businessId: req.query.businessId ? Number(req.query.businessId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      departmentId: req.query.departmentId ? Number(req.query.departmentId) : undefined,
      status: req.query.status as string,
    });
    successResponse(res, result.data, 'Employees retrieved successfully', result.pagination);
  } catch (error) {
    return next(error);
  }
};

export const getEmployeeById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const employee = await hrService.getEmployeeById(Number(req.params.id));
    successResponse(res, employee, 'Employee retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createEmployee = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const employee = await hrService.createEmployee(req.body);
    successResponse(res, employee, 'Employee created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateEmployee = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const employee = await hrService.updateEmployee(Number(req.params.id), req.body);
    successResponse(res, employee, 'Employee updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteEmployee = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteEmployee(Number(req.params.id));
    successResponse(res, result, 'Employee deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ ATTENDANCE ============

export const getAttendance = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const attendance = await hrService.getAttendance(
      req.query.employeeId ? Number(req.query.employeeId) : undefined,
      req.query.date as string,
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, attendance, 'Attendance retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const recordAttendance = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const attendance = await hrService.recordAttendance(req.user!.businessId, req.body);
    successResponse(res, attendance, 'Attendance recorded successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const bulkRecordAttendance = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.bulkRecordAttendance(req.user!.businessId, req.body.date, req.body.records);
    successResponse(res, result, 'Bulk attendance recorded successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ LEAVE REQUESTS ============

export const getLeaveRequests = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const leaves = await hrService.getLeaveRequests(
      req.query.employeeId ? Number(req.query.employeeId) : undefined,
      req.query.status as string
    );
    successResponse(res, leaves, 'Leave requests retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getLeaveRequestById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const leave = await hrService.getLeaveRequestById(Number(req.params.id));
    successResponse(res, leave, 'Leave request retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createLeaveRequest = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const leave = await hrService.createLeaveRequest(req.body);
    successResponse(res, leave, 'Leave request created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const approveLeaveRequest = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const leave = await hrService.approveLeaveRequest(
      Number(req.params.id),
      req.user!.id,
      req.body.notes
    );
    successResponse(res, leave, 'Leave request approved successfully');
  } catch (error) {
    return next(error);
  }
};

export const rejectLeaveRequest = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const leave = await hrService.rejectLeaveRequest(
      Number(req.params.id),
      req.user!.id,
      req.body.reason
    );
    successResponse(res, leave, 'Leave request rejected successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ PAYROLL ============

export const getPayrollSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const summary = await hrService.calculatePayrollSummary({
      businessId: req.user!.businessId,
      employeeId: Number(req.query.employeeId),
      startDate: String(req.query.startDate),
      endDate: String(req.query.endDate),
    });
    successResponse(res, summary, 'Payroll summary retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPayrollRegister = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const register = await hrService.getPayrollRegister({
      businessId: req.user!.businessId,
      startDate: String(req.query.startDate),
      endDate: String(req.query.endDate),
      employeeId: req.query.employeeId ? Number(req.query.employeeId) : undefined,
    });
    successResponse(res, register, 'Payroll register retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ TASKS ============

export const getTasks = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tasks = await hrService.getTasks({
      businessId: req.user!.businessId,
      status: req.query.status as string,
      priority: req.query.priority as string,
      assigneeId: req.query.assigneeId ? Number(req.query.assigneeId) : undefined,
      dueDate: req.query.dueDate as string,
    });
    successResponse(res, tasks, 'Tasks retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTaskById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await hrService.getTaskById(Number(req.params.id));
    successResponse(res, task, 'Task retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await hrService.createTask({
      businessId: req.user!.businessId,
      ...req.body,
      createdBy: req.user!.id,
    });
    successResponse(res, task, 'Task created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await hrService.updateTask(Number(req.params.id), req.body);
    successResponse(res, task, 'Task updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteTask(Number(req.params.id));
    successResponse(res, result, 'Task deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ ASSETS ============

export const getAssets = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const assets = await hrService.getAssets({
      businessId: req.user!.businessId,
      assignedToId: req.query.assignedToId ? Number(req.query.assignedToId) : undefined,
      status: req.query.status as string,
      assetType: req.query.assetType as string,
    });
    successResponse(res, assets, 'Assets retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAssetById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const asset = await hrService.getAssetById(Number(req.params.id));
    successResponse(res, asset, 'Asset retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createAsset = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const asset = await hrService.createAsset({
      businessId: req.user!.businessId,
      ...req.body,
    });
    successResponse(res, asset, 'Asset created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateAsset = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const asset = await hrService.updateAsset(Number(req.params.id), req.body);
    successResponse(res, asset, 'Asset updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteAsset = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteAsset(Number(req.params.id));
    successResponse(res, result, 'Asset deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ SUPPORT TICKETS ============

export const getSupportTickets = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tickets = await hrService.getSupportTickets({
      businessId: req.user!.businessId,
      status: req.query.status as string,
      priority: req.query.priority as string,
      assignedToId: req.query.assignedToId ? Number(req.query.assignedToId) : undefined,
      category: req.query.category as string,
    });
    successResponse(res, tickets, 'Support tickets retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSupportTicketById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ticket = await hrService.getSupportTicketById(Number(req.params.id));
    successResponse(res, ticket, 'Support ticket retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createSupportTicket = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ticket = await hrService.createSupportTicket({
      businessId: req.user!.businessId,
      ...req.body,
      createdBy: req.user!.id,
    });
    successResponse(res, ticket, 'Support ticket created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateSupportTicket = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ticket = await hrService.updateSupportTicket(Number(req.params.id), req.body);
    successResponse(res, ticket, 'Support ticket updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteSupportTicket = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteSupportTicket(Number(req.params.id));
    successResponse(res, result, 'Support ticket deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ PROJECTS ============

export const getProjects = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const projects = await hrService.getProjects({
      businessId: req.user!.businessId,
      status: req.query.status as string,
      priority: req.query.priority as string,
      managerId: req.query.managerId ? Number(req.query.managerId) : undefined,
    });
    successResponse(res, projects, 'Projects retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getProjectById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const project = await hrService.getProjectById(Number(req.params.id));
    successResponse(res, project, 'Project retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createProject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const project = await hrService.createProject({
      businessId: req.user!.businessId,
      ...req.body,
      createdBy: req.user!.id,
    });
    successResponse(res, project, 'Project created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateProject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const project = await hrService.updateProject(Number(req.params.id), req.body);
    successResponse(res, project, 'Project updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteProject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await hrService.deleteProject(Number(req.params.id));
    successResponse(res, result, 'Project deleted successfully');
  } catch (error) {
    return next(error);
  }
};
