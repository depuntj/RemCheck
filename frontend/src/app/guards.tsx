import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@remcheck/contracts';
import { landingFor, useAuth } from '@/lib/auth';

export const CHANGE_PASSWORD_PATH = '/ganti-password';

function Restoring() {
  return (
    <div
      className="grid min-h-dvh place-items-center bg-ink songket-field"
      role="status"
      aria-live="polite"
    >
      <span className="text-sm text-ink-muted">Memuat sesi…</span>
    </div>
  );
}

/** Any signed-in person; a temporary password must be changed before anything else. */
export function RequireSession() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'restoring') return <Restoring />;
  if (!user) return <Navigate to="/masuk" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }
  return <Outlet />;
}

/** Sends people without one of `roles` to their own landing page. */
export function RequireRole({ roles }: { roles: readonly Role[] }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/masuk" replace />;
  if (!roles.includes(user.role)) return <Navigate to={landingFor(user.role)} replace />;
  return <Outlet />;
}

export function GoToLanding() {
  const { status, user } = useAuth();
  if (status === 'restoring') return <Restoring />;
  return <Navigate to={user ? landingFor(user.role) : '/masuk'} replace />;
}
