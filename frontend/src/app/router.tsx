import { createBrowserRouter, type RouteObject } from 'react-router';
import { ADMIN_ROLES } from '@remcheck/contracts/roles';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { CHANGE_PASSWORD_PATH, GoToLanding, RequireRole, RequireSession } from './guards';
import { AdminLayout } from './layouts/AdminLayout';
import { EmployeeLayout } from './layouts/EmployeeLayout';
import { CheckInPage } from '@/features/me/CheckInPage';
import { CorrectionsPage } from '@/features/me/CorrectionsPage';
import { HistoryPage } from '@/features/me/HistoryPage';
import { ProfilePage } from '@/features/me/ProfilePage';
import { AccountsPage } from '@/features/admin/accounts/AccountsPage';
import { ApprovalsPage } from '@/features/admin/approvals/ApprovalsPage';
import { AttendanceDetailPage } from '@/features/admin/attendance/AttendanceDetailPage';
import { AttendanceListPage } from '@/features/admin/attendance/AttendanceListPage';
import { DashboardPage } from '@/features/admin/dashboard/DashboardPage';
import { EmployeesPage } from '@/features/admin/employees/EmployeesPage';
import { DepartmentsPage } from '@/features/admin/master-data/DepartmentsPage';
import { HolidaysPage } from '@/features/admin/master-data/HolidaysPage';
import { PositionsPage } from '@/features/admin/master-data/PositionsPage';
import { SchedulesPage } from '@/features/admin/master-data/SchedulesPage';
import { OvertimePage } from '@/features/admin/overtime/OvertimePage';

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
          { path: 'profil', element: <ProfilePage /> },
        ],
      },
      {
        path: 'admin',
        element: <RequireRole roles={ADMIN_ROLES} />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'absensi', element: <AttendanceListPage /> },
              { path: 'absensi/:id', element: <AttendanceDetailPage /> },
              { path: 'persetujuan', element: <ApprovalsPage /> },
              { path: 'lembur', element: <OvertimePage /> },
              { path: 'karyawan', element: <EmployeesPage /> },
              { path: 'departemen', element: <DepartmentsPage /> },
              { path: 'jabatan', element: <PositionsPage /> },
              { path: 'jadwal', element: <SchedulesPage /> },
              { path: 'hari-libur', element: <HolidaysPage /> },
              {
                element: <RequireRole roles={['IT_ADMIN']} />,
                children: [{ path: 'akun', element: <AccountsPage /> }],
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
