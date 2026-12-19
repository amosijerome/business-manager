import api from './api';
import type { ApiResponse, Department, Employee, PaginationMeta, Position } from '../types';

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  status?: string;
  notes?: string | null;
}

export interface LeaveRequest {
  id: number;
  employeeId: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
}

export interface HRListResult<T> {
  data: T[];
  pagination: PaginationMeta;
}

type ListPayload<T> = T[] | {
  data?: T[];
  pagination?: PaginationMeta;
  meta?: { pagination?: PaginationMeta };
};

const normalizeList = <T>(payload: ListPayload<T> | null | undefined): T[] =>
  Array.isArray(payload) ? payload : payload?.data ?? [];

const defaultPagination = (page = 1, limit = 100): PaginationMeta => ({
  total: 0,
  page,
  limit,
  pages: 1,
});

export const hrService = {
  async getDepartments(): Promise<Department[]> {
    const response = await api.get<ApiResponse<ListPayload<Department>>>('/hr/departments');
    return normalizeList(response.data.data);
  },

  async getPositions(): Promise<Position[]> {
    const response = await api.get<ApiResponse<ListPayload<Position>>>('/hr/positions');
    return normalizeList(response.data.data);
  },

  async getEmployees(page = 1, limit = 100, status?: string): Promise<HRListResult<Employee>> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
      ...(status && status !== 'all' && { status }),
    });

    const response = await api.get<ApiResponse<ListPayload<Employee>>>(`/hr/employees?${params}`);
    const payload = response.data.data;
    const nestedPagination = Array.isArray(payload) ? undefined : payload?.pagination ?? payload?.meta?.pagination;

    return {
      data: normalizeList(payload),
      pagination: response.data.pagination ?? response.data.meta?.pagination ?? nestedPagination ?? defaultPagination(page, limit),
    };
  },

  async getEmployeeById(id: number): Promise<Employee> {
    const response = await api.get<ApiResponse<Employee>>(`/hr/employees/${id}`);
    return response.data.data;
  },

  async createEmployee(data: Partial<Employee>): Promise<Employee> {
    const response = await api.post<ApiResponse<Employee>>('/hr/employees', data);
    return response.data.data;
  },

  async updateEmployee(id: number, data: Partial<Employee>): Promise<Employee> {
    const response = await api.put<ApiResponse<Employee>>(`/hr/employees/${id}`, data);
    return response.data.data;
  },

  async deleteEmployee(id: number): Promise<void> {
    await api.delete(`/hr/employees/${id}`);
  },

  async getAttendance(date?: string, employeeId?: number): Promise<HRListResult<AttendanceRecord>> {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (employeeId) params.append('employeeId', employeeId.toString());

    const response = await api.get<ApiResponse<ListPayload<AttendanceRecord>>>(`/hr/attendance?${params}`);
    const payload = response.data.data;
    const nestedPagination = Array.isArray(payload) ? undefined : payload?.pagination ?? payload?.meta?.pagination;

    return {
      data: normalizeList(payload),
      pagination: response.data.pagination ?? response.data.meta?.pagination ?? nestedPagination ?? defaultPagination(),
    };
  },

  async markAttendance(data: Omit<AttendanceRecord, 'id'>): Promise<AttendanceRecord> {
    const response = await api.post<ApiResponse<AttendanceRecord>>('/hr/attendance', data);
    return response.data.data;
  },

  async updateAttendance(id: number, data: Partial<AttendanceRecord>): Promise<AttendanceRecord> {
    const response = await api.put<ApiResponse<AttendanceRecord>>(`/hr/attendance/${id}`, data);
    return response.data.data;
  },

  async getLeaves(status?: string, employeeId?: number): Promise<HRListResult<LeaveRequest>> {
    const params = new URLSearchParams();
    if (status && status !== 'all') params.append('status', status);
    if (employeeId) params.append('employeeId', employeeId.toString());

    const response = await api.get<ApiResponse<ListPayload<LeaveRequest>>>(`/hr/leave-requests?${params}`);
    const payload = response.data.data;
    const nestedPagination = Array.isArray(payload) ? undefined : payload?.pagination ?? payload?.meta?.pagination;

    return {
      data: normalizeList(payload),
      pagination: response.data.pagination ?? response.data.meta?.pagination ?? nestedPagination ?? defaultPagination(),
    };
  },

  async createLeave(data: Omit<LeaveRequest, 'id' | 'status'>): Promise<LeaveRequest> {
    const response = await api.post<ApiResponse<LeaveRequest>>('/hr/leave-requests', data);
    return response.data.data;
  },

  async approveLeave(id: number): Promise<LeaveRequest> {
    const response = await api.post<ApiResponse<LeaveRequest>>(`/hr/leave-requests/${id}/approve`);
    return response.data.data;
  },

  async rejectLeave(id: number, reason?: string): Promise<LeaveRequest> {
    const response = await api.post<ApiResponse<LeaveRequest>>(`/hr/leave-requests/${id}/reject`, { reason });
    return response.data.data;
  },
};
