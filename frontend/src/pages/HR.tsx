import { useEffect, useMemo, useState } from 'react';
import { getBusinessCurrency, formatCurrency as formatMoney } from '../utils/format';
import {
  Briefcase,
  CalendarDays,
  DollarSign,
  Download,
  Edit,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
  FileText,
} from 'lucide-react';
import { hrService } from '../services/hr.service';
import type { Department, Employee, Position } from '../types';
import { exportToCSV } from '../utils/exportCSV';

// ─── Payroll types ────────────────────────────────────────────────────────────

type PayrollRow = {
  'Employee Name': string;
  Role: string;
  'Gross Pay': number;
  'Income Tax': number;
  NSSF: number;
  NHIF: number;
  'Other Deductions': number;
  'Net Pay': number;
};

// ─── Employee form ─────────────────────────────────────────────────────────────

type EmployeeForm = {
  fullName: string;
  email: string;
  phone: string;
  departmentId: string;
  positionId: string;
  employmentType: 'full_time' | 'part_time' | 'contract' | 'intern';
  status: 'active' | 'on_leave' | 'suspended' | 'terminated';
  salary: number;
  otherDeductions: number;
  employmentDate: string;
};

const EMPTY_FORM: EmployeeForm = {
  fullName: '',
  email: '',
  phone: '',
  departmentId: '',
  positionId: '',
  employmentType: 'full_time',
  status: 'active',
  salary: 0,
  otherDeductions: 0,
  employmentDate: new Date().toISOString().slice(0, 10),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const statusStyles: Record<Employee['status'], string> = {
  active: 'bg-emerald-100 text-emerald-700',
  on_leave: 'bg-amber-100 text-amber-700',
  suspended: 'bg-red-100 text-red-700',
  terminated: 'bg-slate-100 text-slate-700',
};

const deptStyles: Record<string, string> = {
  Management: 'bg-violet-100 text-violet-700',
  Sales: 'bg-blue-100 text-blue-700',
  Warehouse: 'bg-amber-100 text-amber-700',
  Accounting: 'bg-emerald-100 text-emerald-700',
  IT: 'bg-indigo-100 text-indigo-700',
  Delivery: 'bg-orange-100 text-orange-700',
};

const formatCurrency = (amount: number) => formatMoney(Number(amount) || 0, getBusinessCurrency());

/** Real tax rules as specified */
function computePayroll(grossPay: number, otherDeductions: number): {
  incomeTax: number;
  nssf: number;
  nhif: number;
  netPay: number;
} {
  const taxableAmount = Math.max(0, grossPay - 500);
  const incomeTax = Math.round(taxableAmount * 0.3);
  const nssf = Math.round(grossPay * 0.05);
  const nhif = 15;
  const netPay = grossPay - incomeTax - nssf - nhif - otherDeductions;
  return { incomeTax, nssf, nhif, netPay };
}

// ─── Component ────────────────────────────────────────────────────────────────

export function HR() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);

  // Payroll modal
  const [payrollModal, setPayrollModal] = useState(false);
  const [payrollData, setPayrollData] = useState<PayrollRow[]>([]);
  const [payrollMonth, setPayrollMonth] = useState('');
  const [payrollLoading, setPayrollLoading] = useState(false);

  // Payslip modal
  const [payslipEmployee, setPayslipEmployee] = useState<PayrollRow | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [employeeResult, departmentResult, positionResult] = await Promise.all([
        hrService.getEmployees(1, 200),
        hrService.getDepartments(),
        hrService.getPositions(),
      ]);

      setEmployees(employeeResult?.data ?? []);
      setDepartments(Array.isArray(departmentResult) ? departmentResult : []);
      setPositions(Array.isArray(positionResult) ? positionResult : []);
    } catch (error) {
      console.error('Failed to load HR data:', error);
      setEmployees([]);
      setDepartments([]);
      setPositions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const departmentMatch =
        departmentFilter === 'all' || String(employee.departmentId) === departmentFilter;
      const searchable = [
        employee.fullName,
        employee.email ?? '',
        employee.phone ?? '',
        employee.employeeCode,
        employee.department?.name ?? '',
        employee.position?.title ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return departmentMatch && searchable.includes(search.toLowerCase());
    });
  }, [departmentFilter, employees, search]);

  const totalPayroll = employees
    .filter((employee) => employee.status === 'active')
    .reduce((sum, employee) => sum + Number(employee.salary ?? 0), 0);

  const getDepartmentName = (departmentId?: number | null) => {
    const department = departments.find((item) => item.id === departmentId);
    return department?.name ?? 'Unassigned';
  };

  const getPositionTitle = (positionId?: number | null) => {
    const position = positions.find((item) => item.id === positionId);
    return position?.title ?? 'Unassigned';
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModal(true);
  };

  const openEdit = (employee: Employee) => {
    setEditing(employee);
    setForm({
      fullName: employee.fullName,
      email: employee.email ?? '',
      phone: employee.phone ?? '',
      departmentId: employee.departmentId ? String(employee.departmentId) : '',
      positionId: employee.positionId ? String(employee.positionId) : '',
      employmentType: employee.employmentType ?? 'full_time',
      status: employee.status,
      salary: Number(employee.salary ?? 0),
      otherDeductions: 0,
      employmentDate: employee.employmentDate
        ? employee.employmentDate.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    });
    setModal(true);
  };

  const save = async () => {
    if (!form.fullName.trim()) {
      return;
    }

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        departmentId: form.departmentId ? Number(form.departmentId) : null,
        positionId: form.positionId ? Number(form.positionId) : null,
        employmentType: form.employmentType,
        status: form.status,
        salary: Number(form.salary) || 0,
        employmentDate: form.employmentDate || new Date().toISOString().slice(0, 10),
      };

      if (editing) {
        await hrService.updateEmployee(editing.id, payload);
      } else {
        await hrService.createEmployee(payload);
      }

      setModal(false);
      await loadData();
    } catch (error) {
      console.error('Error saving employee:', error);
      window.alert('Unable to save employee. Please verify the data and try again.');
    }
  };

  const del = async (id: number) => {
    if (!window.confirm('Remove this employee from the business?')) {
      return;
    }

    try {
      await hrService.deleteEmployee(id);
      await loadData();
    } catch (error) {
      console.error('Error deleting employee:', error);
      window.alert('This employee cannot be deleted right now.');
    }
  };

  /** Build payroll rows from active employees using the real tax rules */
  const buildPayrollRows = (): PayrollRow[] =>
    employees
      .filter((e) => e.status === 'active')
      .map((e) => {
        const grossPay = Number(e.salary ?? 0);
        // otherDeductions is not persisted per employee yet; default to 0
        const otherDeductions = 0;
        const { incomeTax, nssf, nhif, netPay } = computePayroll(grossPay, otherDeductions);
        return {
          'Employee Name': e.fullName,
          Role: e.position?.title ?? getDepartmentName(e.departmentId),
          'Gross Pay': grossPay,
          'Income Tax': incomeTax,
          NSSF: nssf,
          NHIF: nhif,
          'Other Deductions': otherDeductions,
          'Net Pay': netPay,
        };
      });

  const runPayroll = async () => {
    const month = new Date().toISOString().slice(0, 7);
    setPayrollMonth(month);
    setPayrollLoading(true);
    setPayrollModal(true);
    try {
      const res = await fetch(`/api/hr/payroll?month=${month}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') ?? ''}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: PayrollRow[] };
        const rows: PayrollRow[] = Array.isArray(json.data) ? json.data : buildPayrollRows();
        setPayrollData(rows);
      } else {
        setPayrollData(buildPayrollRows());
      }
    } catch {
      setPayrollData(buildPayrollRows());
    } finally {
      setPayrollLoading(false);
    }
  };

  const handleExportCSV = () => {
    exportToCSV(payrollData as unknown as Record<string, unknown>[], `payroll-${payrollMonth}`);
  };

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Human Resources</h1>
          <p className="text-sm text-gray-500">{employees.length} employees in the business</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => void runPayroll()}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
          >
            <DollarSign className="w-4 h-4" /> Run Payroll
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Total Employees',
            value: employees.length,
            color: 'text-gray-900',
            icon: <UserRound className="w-5 h-5" />,
          },
          {
            label: 'Active Staff',
            value: employees.filter((e) => e.status === 'active').length,
            color: 'text-emerald-600',
            icon: <Briefcase className="w-5 h-5" />,
          },
          {
            label: 'Departments',
            value: departments.length,
            color: 'text-indigo-600',
            icon: <Briefcase className="w-5 h-5" />,
          },
          {
            label: 'Monthly Payroll',
            value: formatCurrency(totalPayroll),
            color: 'text-violet-600',
            icon: <DollarSign className="w-5 h-5" />,
          },
        ].map((item, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2 text-gray-500">
              <span className="text-sm">{item.label}</span>
              <span>{item.icon}</span>
            </div>
            <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search employee, email, or department..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(event) => setDepartmentFilter(event.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">All departments</option>
          {departments.map((department) => (
            <option key={department.id} value={String(department.id)}>
              {department.name}
            </option>
          ))}
        </select>
      </div>

      {/* Employee cards */}
      {loading ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500 shadow-sm">
          Loading employees...
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500 shadow-sm">
          No employees match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredEmployees.map((employee) => (
            <div
              key={employee.id}
              className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                    {employee.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{employee.fullName}</p>
                    <p className="text-xs text-gray-500">{employee.employeeCode}</p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[employee.status]}`}
                >
                  {employee.status.replace('_', ' ')}
                </span>
              </div>

              <div className="mt-4 space-y-2 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400" />
                  <span>{employee.email ?? 'No email provided'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-gray-400" />
                  <span>{employee.phone ?? 'No phone number'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-gray-400" />
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      deptStyles[getDepartmentName(employee.departmentId)] ?? 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {getDepartmentName(employee.departmentId)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-gray-400" />
                  <span>
                    {employee.position ? employee.position.title : getPositionTitle(employee.positionId)}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                <div>
                  <p className="text-xs text-gray-400">Monthly Salary</p>
                  <p className="font-bold text-gray-900">{formatCurrency(Number(employee.salary ?? 0))}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => openEdit(employee)}
                    className="rounded-lg border border-gray-200 p-2 hover:bg-indigo-50 hover:text-indigo-600"
                    aria-label="Edit employee"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => del(employee.id)}
                    className="rounded-lg border border-gray-200 p-2 hover:bg-red-50 hover:text-red-600"
                    aria-label="Delete employee"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Add / Edit Employee Modal ── */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-6">
              <h2 className="text-lg font-bold text-gray-900">
                {editing ? 'Edit employee' : 'Add employee'}
              </h2>
              <button onClick={() => setModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
                <input
                  value={form.fullName}
                  onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                  placeholder="e.g. Amina Omar"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
                <input
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
                <select
                  value={form.departmentId}
                  onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department.id} value={String(department.id)}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Position</label>
                <select
                  value={form.positionId}
                  onChange={(event) => setForm({ ...form, positionId: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select position</option>
                  {positions.map((position) => (
                    <option key={position.id} value={String(position.id)}>
                      {position.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Employment type</label>
                <select
                  value={form.employmentType}
                  onChange={(event) =>
                    setForm({ ...form, employmentType: event.target.value as EmployeeForm['employmentType'] })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="full_time">Full time</option>
                  <option value="part_time">Part time</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({ ...form, status: event.target.value as EmployeeForm['status'] })
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Monthly salary</label>
                <input
                  type="number"
                  min={0}
                  value={form.salary}
                  onChange={(event) => setForm({ ...form, salary: Number(event.target.value) })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Joined date</label>
                <input
                  type="date"
                  value={form.employmentDate}
                  onChange={(event) => setForm({ ...form, employmentDate: event.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex gap-3 border-t border-gray-200 p-6">
              <button
                onClick={() => setModal(false)}
                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() => void save()}
                className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Save employee
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Payroll Modal ── */}
      {payrollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-5xl rounded-2xl bg-white shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Payroll — {payrollMonth}</h2>
                <p className="text-sm text-gray-500">Active employees salary breakdown</p>
              </div>
              <button onClick={() => setPayrollModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto">
              {payrollLoading ? (
                <p className="px-5 py-10 text-center text-gray-500">Generating payroll...</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      {[
                        'Employee Name',
                        'Role',
                        'Gross Pay',
                        'Income Tax',
                        'NSSF (5%)',
                        'NHIF',
                        'Other Deductions',
                        'Net Pay',
                        '',
                      ].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-semibold text-gray-600 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {payrollData.map((row, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">
                          {row['Employee Name']}
                        </td>
                        <td className="px-4 py-3 text-gray-600">{row.Role}</td>
                        <td className="px-4 py-3 text-gray-900">{formatCurrency(row['Gross Pay'])}</td>
                        <td className="px-4 py-3 text-red-600">{formatCurrency(row['Income Tax'])}</td>
                        <td className="px-4 py-3 text-red-600">{formatCurrency(row.NSSF)}</td>
                        <td className="px-4 py-3 text-red-600">{formatCurrency(row.NHIF)}</td>
                        <td className="px-4 py-3 text-red-600">{formatCurrency(row['Other Deductions'])}</td>
                        <td className="px-4 py-3 font-semibold text-green-700">{formatCurrency(row['Net Pay'])}</td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setPayslipEmployee(row)}
                            className="flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                            title="View payslip"
                          >
                            <FileText className="w-3.5 h-3.5" /> Payslip
                          </button>
                        </td>
                      </tr>
                    ))}
                    {payrollData.length > 0 &&
                      (() => {
                        const totGross = payrollData.reduce((s, r) => s + r['Gross Pay'], 0);
                        const totTax = payrollData.reduce((s, r) => s + r['Income Tax'], 0);
                        const totNssf = payrollData.reduce((s, r) => s + r.NSSF, 0);
                        const totNhif = payrollData.reduce((s, r) => s + r.NHIF, 0);
                        const totOther = payrollData.reduce((s, r) => s + r['Other Deductions'], 0);
                        const totNet = payrollData.reduce((s, r) => s + r['Net Pay'], 0);
                        return (
                          <tr className="bg-gray-50 font-bold border-t-2 border-gray-300">
                            <td className="px-4 py-3 text-gray-900" colSpan={2}>
                              Totals
                            </td>
                            <td className="px-4 py-3 text-gray-900">{formatCurrency(totGross)}</td>
                            <td className="px-4 py-3 text-red-600">{formatCurrency(totTax)}</td>
                            <td className="px-4 py-3 text-red-600">{formatCurrency(totNssf)}</td>
                            <td className="px-4 py-3 text-red-600">{formatCurrency(totNhif)}</td>
                            <td className="px-4 py-3 text-red-600">{formatCurrency(totOther)}</td>
                            <td className="px-4 py-3 text-green-700">{formatCurrency(totNet)}</td>
                            <td />
                          </tr>
                        );
                      })()}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-200 p-5">
              <button
                onClick={() => setPayrollModal(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                disabled={payrollLoading || payrollData.length === 0}
                onClick={handleExportCSV}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" /> Export Payroll CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Payslip Modal ── */}
      {payslipEmployee && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Payslip</h2>
                <p className="text-sm text-gray-500">{payrollMonth}</p>
              </div>
              <button
                onClick={() => setPayslipEmployee(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-1">
              <div className="mb-4">
                <p className="text-base font-semibold text-gray-900">{payslipEmployee['Employee Name']}</p>
                <p className="text-sm text-gray-500">{payslipEmployee.Role}</p>
              </div>

              {/* Earnings */}
              <div className="rounded-lg bg-gray-50 p-3 space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Earnings</p>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">Gross Pay</span>
                  <span className="font-medium text-gray-900">{formatCurrency(payslipEmployee['Gross Pay'])}</span>
                </div>
              </div>

              {/* Deductions */}
              <div className="rounded-lg bg-red-50 p-3 space-y-2 mt-2">
                <p className="text-xs font-semibold text-red-500 uppercase tracking-wide">Deductions</p>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">Income Tax (30% above $500)</span>
                  <span className="text-red-600">{formatCurrency(payslipEmployee['Income Tax'])}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">NSSF (5% of gross)</span>
                  <span className="text-red-600">{formatCurrency(payslipEmployee.NSSF)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">NHIF (flat)</span>
                  <span className="text-red-600">{formatCurrency(payslipEmployee.NHIF)}</span>
                </div>
                {payslipEmployee['Other Deductions'] > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-700">Other Deductions</span>
                    <span className="text-red-600">{formatCurrency(payslipEmployee['Other Deductions'])}</span>
                  </div>
                )}
              </div>

              {/* Net Pay */}
              <div className="mt-3 flex items-center justify-between rounded-lg bg-green-50 px-3 py-3">
                <span className="font-semibold text-gray-900">Net Pay</span>
                <span className="text-xl font-bold text-green-700">
                  {formatCurrency(payslipEmployee['Net Pay'])}
                </span>
              </div>
            </div>

            <div className="border-t border-gray-200 p-5">
              <button
                onClick={() => setPayslipEmployee(null)}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
