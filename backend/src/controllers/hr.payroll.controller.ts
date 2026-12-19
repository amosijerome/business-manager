import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import prisma from '../config/database';
import { successResponse } from '../utils/response';

/**
 * GET /api/hr/payroll?month=YYYY-MM
 * Returns a payroll summary for the given month (defaults to current month).
 * Each entry: { id, name, role, baseSalary, deductions, netPay }
 */
export const getPayroll = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const businessId = req.user!.businessId;

    // Parse ?month=YYYY-MM; default to current month
    let month = req.query.month as string | undefined;
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      const now = new Date();
      month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    const employees = await prisma.employee.findMany({
      where: { businessId, status: 'active' },
      select: {
        id: true,
        fullName: true,
        salary: true,
        position: { select: { title: true } },
      },
    });

    const noSalaryField = employees.length > 0 && employees.every((e) => e.salary === null);

    const payroll = employees.map((emp) => {
      const baseSalary = emp.salary !== null ? Number(emp.salary) : 0;
      const deductions = 0; // No deductions field in schema; default to 0
      const netPay = baseSalary - deductions;
      return {
        id: emp.id,
        name: emp.fullName,
        role: emp.position?.title ?? 'N/A',
        baseSalary,
        deductions,
        netPay,
      };
    });

    const responseData: Record<string, unknown> = { month, payroll };

    if (noSalaryField) {
      responseData.note =
        'No salary data found for employees; baseSalary returned as 0.';
    }

    successResponse(res, responseData, 'Payroll retrieved successfully');
  } catch (error) {
    next(error);
  }
};
