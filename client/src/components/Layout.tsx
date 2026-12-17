import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Button } from "./ui";

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const link = (to: string, label: string) => (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `rounded px-3 py-1.5 text-sm font-medium ${
          isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:text-slate-900"
        }`
      }
    >
      {label}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900">Koonage Service Desk</span>
            <nav className="ml-4 flex gap-1">
              {link("/dashboard", "Dashboard")}
              {link("/requests", "Requests")}
              {user?.role === "CUSTOMER" && link("/requests/new", "New request")}
              {user?.role === "ADMIN" && link("/team", "Team")}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              {user?.name} · {user?.role}
            </span>
            <Button
              variant="secondary"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
