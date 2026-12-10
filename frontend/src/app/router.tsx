import type { ComponentType } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { ADMIN_ROLES } from '@remcheck/contracts/roles';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { CheckInPage } from '@/features/me/CheckInPage';
import { CorrectionsPage } from '@/features/me/CorrectionsPage';
import { HistoryPage } from '@/features/me/HistoryPage';
import { MyLeavePage } from '@/features/leave/MyLeavePage';
import { ProfilePage } from '@/features/me/ProfilePage';
import { CHANGE_PASSWORD_PATH, GoToLanding, RequireRole, RequireSession } from './guards';
import { EmployeeLayout } from './layouts/EmployeeLayout';

/**
 * Admin screens load on first visit: most sessions are employees on phones, who never
 * need the admin code, the tables or the map.
 */
const lazyPage =
  <M,>(load: () => Promise<M>, pick: (module: M) => ComponentType) =>
  async () => ({ Component: pick(await load()) });

const admin = {
  layout: lazyPage(
    () => import('./layouts/AdminLayout'),
    (m) => m.AdminLayout,
  ),
  dashboard: lazyPage(
    () => import('@/features/admin/dashboard/DashboardPage'),
    (m) => m.DashboardPage,
  ),
  attendance: lazyPage(
    () => import('@/features/admin/attendance/AttendanceListPage'),
    (m) => m.AttendanceListPage,
  ),
  attendanceDetail: lazyPage(
    () => import('@/features/admin/attendance/AttendanceDetailPage'),
    (m) => m.AttendanceDetailPage,
  ),
  approvals: lazyPage(
    () => import('@/features/admin/approvals/ApprovalsPage'),
    (m) => m.ApprovalsPage,
  ),
  people: lazyPage(
    () => import('@/features/admin/people/PeoplePage'),
    (m) => m.PeoplePage,
  ),
  person: lazyPage(
    () => import('@/features/admin/people/PersonPage'),
    (m) => m.PersonPage,
  ),
  yearlyReport: lazyPage(
    () => import('@/features/admin/reports/YearlyReportPage'),
    (m) => m.YearlyReportPage,
  ),
  leave: lazyPage(
    () => import('@/features/leave/LeaveInboxPage'),
    (m) => m.LeaveInboxPage,
  ),
  overtime: lazyPage(
    () => import('@/features/admin/overtime/OvertimePage'),
    (m) => m.OvertimePage,
  ),
  employees: lazyPage(
    () => import('@/features/admin/employees/EmployeesPage'),
    (m) => m.EmployeesPage,
  ),
  departments: lazyPage(
    () => import('@/features/admin/master-data/DepartmentsPage'),
    (m) => m.DepartmentsPage,
  ),
  positions: lazyPage(
    () => import('@/features/admin/master-data/PositionsPage'),
    (m) => m.PositionsPage,
  ),
  schedules: lazyPage(
    () => import('@/features/admin/master-data/SchedulesPage'),
    (m) => m.SchedulesPage,
  ),
  holidays: lazyPage(
    () => import('@/features/admin/master-data/HolidaysPage'),
    (m) => m.HolidaysPage,
  ),
  accounts: lazyPage(
    () => import('@/features/admin/accounts/AccountsPage'),
    (m) => m.AccountsPage,
  ),
  auditLog: lazyPage(
    () => import('@/features/admin/audit/AuditLogPage'),
    (m) => m.AuditLogPage,
  ),
};

export const routes: RouteObject[] = [
  { path: '/masuk', element: <LoginPage /> },
  {
    element: <RequireSession />,
    children: [
      { index: true, element: <GoToLanding /> },
      { path: CHANGE_PASSWORD_PATH, element: <ChangePasswordPage /> },
      {
        element: <EmployeeLayout />,
        children: [
          { path: 'absen', element: <CheckInPage /> },
          { path: 'riwayat', element: <HistoryPage /> },
          { path: 'koreksi', element: <CorrectionsPage /> },
          { path: 'cuti', element: <MyLeavePage /> },
          { path: 'profil', element: <ProfilePage /> },
        ],
      },
      {
        path: 'admin',
        element: <RequireRole roles={ADMIN_ROLES} />,
        children: [
          {
            lazy: admin.layout,
            children: [
              { index: true, lazy: admin.dashboard },
              { path: 'data-karyawan', lazy: admin.people },
              { path: 'data-karyawan/:id', lazy: admin.person },
              { path: 'absensi', lazy: admin.attendance },
              { path: 'absensi/:id', lazy: admin.attendanceDetail },
              { path: 'persetujuan', lazy: admin.approvals },
              { path: 'cuti', lazy: admin.leave },
              { path: 'lembur', lazy: admin.overtime },
              { path: 'laporan', lazy: admin.yearlyReport },
              { path: 'karyawan', lazy: admin.employees },
              { path: 'departemen', lazy: admin.departments },
              { path: 'jabatan', lazy: admin.positions },
              { path: 'jadwal', lazy: admin.schedules },
              { path: 'hari-libur', lazy: admin.holidays },
              {
                element: <RequireRole roles={['IT_ADMIN']} />,
                children: [
                  { path: 'akun', lazy: admin.accounts },
                  { path: 'log-audit', lazy: admin.auditLog },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <GoToLanding /> },
];

export const createAppRouter = () => createBrowserRouter(routes);
