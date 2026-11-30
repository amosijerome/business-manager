import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle,
  Clock,
  UserRound,
  XCircle,
} from 'lucide-react';
import api from '../services/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type AttendanceStatus = 'Present' | 'Late' | 'Absent';

type AttendanceRecord = {
  id: number;
  employeeId: number;
  employeeName: string;
  clockIn: string | null;
  clockOut: string | null;
  status: AttendanceStatus;
};

type LeaveStatus = 'pending' | 'approved' | 'rejected';

type LeaveRequest = {
  id: number;
  employeeId: number;
  employeeName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
};

// ─── Mock data (used as fallback when the API is not yet live) ─────────────────

const today = new Date().toISOString().slice(0, 10);

const MOCK_ATTENDANCE: AttendanceRecord[] = [
  { id: 1, employeeId: 1, employeeName: 'Amina Omar', clockIn: `${today}T08:02:00`, clockOut: null, status: 'Present' },
  { id: 2, employeeId: 2, employeeName: 'James Mwangi', clockIn: `${today}T09:15:00`, clockOut: `${today}T17:00:00`, status: 'Late' },
  { id: 3, employeeId: 3, employeeName: 'Fatuma Ali', clockIn: null, clockOut: null, status: 'Absent' },
  { id: 4, employeeId: 4, employeeName: 'David Kamau', clockIn: `${today}T07:58:00`, clockOut: `${today}T16:30:00`, status: 'Present' },
];

const MOCK_LEAVE: LeaveRequest[] = [
  { id: 1, employeeId: 3, employeeName: 'Fatuma Ali', leaveType: 'Sick Leave', startDate: today, endDate: today, reason: 'Flu', status: 'pending' },
  { id: 2, employeeId: 2, employeeName: 'James Mwangi', leaveType: 'Annual Leave', startDate: '2025-07-01', endDate: '2025-07-05', reason: 'Family vacation', status: 'approved' },
  { id: 3, employeeId: 5, employeeName: 'Grace Njeri', leaveType: 'Maternity Leave', startDate: '2025-08-01', endDate: '2025-10-31', reason: 'Maternity', status: 'rejected' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtTime = (iso: string | null) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};

const statusStyles: Record<AttendanceStatus, string> = {
  Present: 'bg-emerald-100 text-emerald-700',
  Late: 'bg-amber-100 text-amber-700',
  Absent: 'bg-red-100 text-red-700',
};

const leaveStatusStyles: Record<LeaveStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
};

// ─── Component ────────────────────────────────────────────────────────────────

type Tab = 'attendance' | 'leave';

export function Attendance() {
  const [tab, setTab] = useState<Tab>('attendance');

  // Attendance state
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [clockingId, setClockingId] = useState<number | null>(null);

  // Leave state
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveBusyId, setLeaveBusyId] = useState<number | null>(null);

  const loadAttendance = async () => {
    setAttendanceLoading(true);
    try {
      const { data } = await api.get<{ data?: AttendanceRecord[] }>('/hr/attendance');
      const records = Array.isArray(data?.data) ? data.data : [];
      setAttendance(records.length > 0 ? records : MOCK_ATTENDANCE);
    } catch {
      setAttendance(MOCK_ATTENDANCE);
    } finally {
      setAttendanceLoading(false);
    }
  };

  const loadLeave = async () => {
    setLeaveLoading(true);
    try {
      const { data } = await api.get<{ data?: LeaveRequest[] }>('/hr/leave-requests');
      const records = Array.isArray(data?.data) ? data.data : [];
      setLeaveRequests(records.length > 0 ? records : MOCK_LEAVE);
    } catch {
      setLeaveRequests(MOCK_LEAVE);
    } finally {
      setLeaveLoading(false);
    }
  };

  useEffect(() => {
    void loadAttendance();
    void loadLeave();
  }, []);

  const handleClockIn = async (record: AttendanceRecord) => {
    setClockingId(record.employeeId);
    try {
      await api.post('/hr/attendance', {
        employeeId: record.employeeId,
        action: 'clock_in',
        time: new Date().toISOString(),
      });
      await loadAttendance();
    } catch {
      // Update mock state locally so the UI reflects the action
      const now = new Date().toISOString();
      setAttendance((prev) =>
        prev.map((r) =>
          r.employeeId === record.employeeId
            ? { ...r, clockIn: now, status: 'Present' as AttendanceStatus }
            : r
        )
      );
    } finally {
      setClockingId(null);
    }
  };

  const handleClockOut = async (record: AttendanceRecord) => {
    setClockingId(record.employeeId);
    try {
      await api.post('/hr/attendance', {
        employeeId: record.employeeId,
        action: 'clock_out',
        time: new Date().toISOString(),
      });
      await loadAttendance();
    } catch {
      const now = new Date().toISOString();
      setAttendance((prev) =>
        prev.map((r) =>
          r.employeeId === record.employeeId ? { ...r, clockOut: now } : r
        )
      );
    } finally {
      setClockingId(null);
    }
  };

  const handleLeaveAction = async (id: number, action: 'approved' | 'rejected') => {
    setLeaveBusyId(id);
    try {
      await api.post(`/hr/leave-requests/${id}`, { status: action });
      await loadLeave();
    } catch {
      setLeaveRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: action } : r))
      );
    } finally {
      setLeaveBusyId(null);
    }
  };

  // Summary counts
  const present = attendance.filter((r) => r.status === 'Present').length;
  const late = attendance.filter((r) => r.status === 'Late').length;
  const absent = attendance.filter((r) => r.status === 'Absent').length;
  const pendingLeave = leaveRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Attendance & Leave</h1>
          <p className="text-sm text-gray-500">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Present', value: present, color: 'text-emerald-600', icon: <CheckCircle className="w-5 h-5" /> },
          { label: 'Late', value: late, color: 'text-amber-600', icon: <Clock className="w-5 h-5" /> },
          { label: 'Absent', value: absent, color: 'text-red-600', icon: <XCircle className="w-5 h-5" /> },
          { label: 'Pending Leave', value: pendingLeave, color: 'text-indigo-600', icon: <CalendarCheck className="w-5 h-5" /> },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2 text-gray-500">
              <span className="text-sm">{card.label}</span>
              <span>{card.icon}</span>
            </div>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {(['attendance', 'leave'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize border-b-2 transition-colors ${
              tab === t
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t === 'attendance' ? "Today's Attendance" : 'Leave Requests'}
          </button>
        ))}
      </div>

      {/* ── Attendance Tab ── */}
      {tab === 'attendance' && (
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          {attendanceLoading ? (
            <p className="p-10 text-center text-gray-500">Loading attendance...</p>
          ) : attendance.length === 0 ? (
            <p className="p-10 text-center text-gray-500">No attendance records for today.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Employee', 'Clock In', 'Clock Out', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="px-5 py-3 text-left font-semibold text-gray-600 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {attendance.map((record) => (
                    <tr key={record.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs flex-shrink-0">
                            {record.employeeName.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium text-gray-900">{record.employeeName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-gray-700">{fmtTime(record.clockIn)}</td>
                      <td className="px-5 py-3 text-gray-700">{fmtTime(record.clockOut)}</td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[record.status]}`}>
                          {record.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          {!record.clockIn && (
                            <button
                              disabled={clockingId === record.employeeId}
                              onClick={() => void handleClockIn(record)}
                              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Clock In
                            </button>
                          )}
                          {record.clockIn && !record.clockOut && (
                            <button
                              disabled={clockingId === record.employeeId}
                              onClick={() => void handleClockOut(record)}
                              className="px-3 py-1.5 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Clock Out
                            </button>
                          )}
                          {record.clockIn && record.clockOut && (
                            <span className="text-xs text-gray-400">Done</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Leave Requests Tab ── */}
      {tab === 'leave' && (
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          {leaveLoading ? (
            <p className="p-10 text-center text-gray-500">Loading leave requests...</p>
          ) : leaveRequests.length === 0 ? (
            <p className="p-10 text-center text-gray-500">No leave requests found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Employee', 'Type', 'From', 'To', 'Reason', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="px-5 py-3 text-left font-semibold text-gray-600 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {leaveRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs flex-shrink-0">
                            {req.employeeName.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium text-gray-900">{req.employeeName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-gray-700">{req.leaveType}</td>
                      <td className="px-5 py-3 text-gray-700">{req.startDate}</td>
                      <td className="px-5 py-3 text-gray-700">{req.endDate}</td>
                      <td className="px-5 py-3 text-gray-500 max-w-[180px] truncate" title={req.reason}>{req.reason}</td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${leaveStatusStyles[req.status]}`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        {req.status === 'pending' ? (
                          <div className="flex items-center gap-2">
                            <button
                              disabled={leaveBusyId === req.id}
                              onClick={() => void handleLeaveAction(req.id, 'approved')}
                              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Approve
                            </button>
                            <button
                              disabled={leaveBusyId === req.id}
                              onClick={() => void handleLeaveAction(req.id, 'rejected')}
                              className="px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-gray-400">
                            <UserRound className="w-3 h-3" />
                            {req.status === 'approved' ? 'Approved' : 'Rejected'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
