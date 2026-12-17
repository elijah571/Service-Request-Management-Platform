import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { homePathFor } from "./home";
import { LoadingScreen } from "./LoadingScreen";
import type { Role } from "../api/types";

// Requires a signed-in user. Redirects to /login (preserving ?next) and to
// /set-password when a temporary password must be changed.
export function AuthGuard() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <LoadingScreen />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (user.mustChangePassword) return <Navigate to="/set-password" replace />;
  return <Outlet />;
}

// Only renders for the given roles; others go to their home.
export function RoleGuard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) return <Navigate to={homePathFor(user.role)} replace />;
  return <>{children}</>;
}

// Public auth pages: signed-in users are sent to their home.
export function PublicOnly() {
  const { status, user } = useAuth();
  if (status === "loading") return <LoadingScreen />;
  if (user) {
    if (user.mustChangePassword) return <Navigate to="/set-password" replace />;
    return <Navigate to={homePathFor(user.role)} replace />;
  }
  return <Outlet />;
}

// /set-password: requires auth + mustChangePassword, without the app shell.
export function SetPasswordGuard({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  if (status === "loading") return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to={homePathFor(user.role)} replace />;
  return <>{children}</>;
}

export function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homePathFor(user.role)} replace />;
}
