import { Router } from 'express';
import * as hrController from '../controllers/hr.controller';
import * as hrValidator from '../validators/hr.validator';
import { authenticate, authorize } from '../middleware/auth';
import { getPayroll } from '../controllers/hr.payroll.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============ DEPARTMENTS ============

router.get('/departments', authorize('hr.view'), hrController.getAllDepartments);
router.get('/departments/:id', authorize('hr.view'), hrController.getDepartmentById);
router.post('/departments', authorize('hr.manage'), hrValidator.validateCreateDepartment, hrController.createDepartment);
router.put('/departments/:id', authorize('hr.manage'), hrValidator.validateUpdateDepartment, hrController.updateDepartment);
router.delete('/departments/:id', authorize('hr.manage'), hrController.deleteDepartment);

// ============ POSITIONS ============

router.get('/positions', authorize('hr.view'), hrController.getAllPositions);
router.get('/positions/:id', authorize('hr.view'), hrController.getPositionById);
router.post('/positions', authorize('hr.manage'), hrValidator.validateCreatePosition, hrController.createPosition);
router.put('/positions/:id', authorize('hr.manage'), hrValidator.validateUpdatePosition, hrController.updatePosition);
router.delete('/positions/:id', authorize('hr.manage'), hrController.deletePosition);

// ============ EMPLOYEES ============

router.get('/employees', authorize('hr.view'), hrController.getAllEmployees);
router.get('/employees/:id', authorize('hr.view'), hrController.getEmployeeById);
router.post('/employees', authorize('hr.manage'), hrValidator.validateCreateEmployee, hrController.createEmployee);
router.put('/employees/:id', authorize('hr.manage'), hrValidator.validateUpdateEmployee, hrController.updateEmployee);
router.delete('/employees/:id', authorize('hr.manage'), hrController.deleteEmployee);

// ============ ATTENDANCE ============

router.get('/attendance', authorize('hr.view'), hrController.getAttendance);
router.post('/attendance', authorize('hr.attendance'), hrValidator.validateRecordAttendance, hrController.recordAttendance);
router.post('/attendance/bulk', authorize('hr.attendance'), hrValidator.validateBulkAttendance, hrController.bulkRecordAttendance);

// ============ LEAVE REQUESTS ============

router.get('/leave-requests', authorize('hr.view'), hrController.getLeaveRequests);
router.get('/leave-requests/:id', authorize('hr.view'), hrController.getLeaveRequestById);
router.post('/leave-requests', authorize('hr.leave'), hrValidator.validateCreateLeaveRequest, hrController.createLeaveRequest);
router.post('/leave-requests/:id/approve', authorize('hr.approve'), hrValidator.validateApproveLeave, hrController.approveLeaveRequest);
router.post('/leave-requests/:id/reject', authorize('hr.approve'), hrValidator.validateRejectLeave, hrController.rejectLeaveRequest);

// ============ PAYROLL ============

router.get('/payroll', authorize('hr.view'), getPayroll);
router.get('/payroll/summary', authorize('hr.view'), hrValidator.validatePayrollSummary, hrController.getPayrollSummary);
router.get('/payroll/register', authorize('hr.view'), hrValidator.validatePayrollRegister, hrController.getPayrollRegister);

// ============ TASKS ============

router.get('/tasks', authorize('hr.view'), hrValidator.validateGetTasks, hrController.getTasks);
router.get('/tasks/:id', authorize('hr.view'), hrController.getTaskById);
router.post('/tasks', authorize('hr.manage'), hrValidator.validateCreateTask, hrController.createTask);
router.put('/tasks/:id', authorize('hr.manage'), hrValidator.validateUpdateTask, hrController.updateTask);
router.delete('/tasks/:id', authorize('hr.manage'), hrController.deleteTask);

// ============ ASSETS ============

router.get('/assets', authorize('hr.view'), hrValidator.validateGetAssets, hrController.getAssets);
router.get('/assets/:id', authorize('hr.view'), hrController.getAssetById);
router.post('/assets', authorize('hr.manage'), hrValidator.validateCreateAsset, hrController.createAsset);
router.put('/assets/:id', authorize('hr.manage'), hrValidator.validateUpdateAsset, hrController.updateAsset);
router.delete('/assets/:id', authorize('hr.manage'), hrController.deleteAsset);

// ============ SUPPORT TICKETS ============

router.get('/support-tickets', authorize('hr.view'), hrValidator.validateGetSupportTickets, hrController.getSupportTickets);
router.get('/support-tickets/:id', authorize('hr.view'), hrController.getSupportTicketById);
router.post('/support-tickets', authorize('hr.manage'), hrValidator.validateCreateSupportTicket, hrController.createSupportTicket);
router.put('/support-tickets/:id', authorize('hr.manage'), hrValidator.validateUpdateSupportTicket, hrController.updateSupportTicket);
router.delete('/support-tickets/:id', authorize('hr.manage'), hrController.deleteSupportTicket);

// ============ PROJECTS ============

router.get('/projects', authorize('hr.view'), hrValidator.validateGetProjects, hrController.getProjects);
router.get('/projects/:id', authorize('hr.view'), hrController.getProjectById);
router.post('/projects', authorize('hr.manage'), hrValidator.validateCreateProject, hrController.createProject);
router.put('/projects/:id', authorize('hr.manage'), hrValidator.validateUpdateProject, hrController.updateProject);
router.delete('/projects/:id', authorize('hr.manage'), hrController.deleteProject);

export default router;
