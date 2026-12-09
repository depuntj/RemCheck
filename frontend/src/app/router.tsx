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
import { PendingPage } from './PendingPage';

const pending = (path: string, title: string): RouteObject => ({
  path,
  element: <PendingPage title={title} />,
});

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
              { index: true, element: <PendingPage title="Ringkasan hari ini" /> },
              pending('absensi', 'Absensi'),
              pending('absensi/:id', 'Detail absensi'),
              pending('persetujuan', 'Persetujuan koreksi'),
              pending('lembur', 'Lembur'),
              pending('karyawan', 'Karyawan'),
              pending('departemen', 'Departemen'),
              pending('jabatan', 'Jabatan'),
              pending('jadwal', 'Jadwal kerja'),
              pending('hari-libur', 'Hari libur'),
              {
                element: <RequireRole roles={['IT_ADMIN']} />,
                children: [pending('akun', 'Akun')],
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
