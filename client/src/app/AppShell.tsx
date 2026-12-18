import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { useAuth } from "../auth/AuthContext";
import { navItemsFor } from "./navItems";
import { Brand } from "../features/auth/Brand";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { NotificationBell } from "../components/NotificationBell";
import { dashboardApi } from "../api/endpoints/dashboard";
import { queryKeys } from "../api/queryKeys";
import { cn } from "../lib/cn";

const MENU_ITEM = "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13.5px] text-ink outline-none data-[highlighted]:bg-paper";

function AccountMenu({ onDark }: { onDark?: boolean }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button className={cn("flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left outline-none", onDark && "hover:bg-white/5")}>
          <Avatar name={user.name} onRail={onDark} />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate text-[13px] font-medium", onDark ? "text-white" : "text-ink")}>{user.name}</span>
            <span className={cn("block text-[12px]", onDark ? "text-rail-text" : "text-ink-2")}>{titleCase(user.role)}</span>
          </span>
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" sideOffset={8} className="z-50 w-52 rounded-[9px] border border-line bg-surface p-1.5 shadow-[0_14px_32px_rgba(21,48,42,0.16)]">
          <Menu.Item className={MENU_ITEM} onSelect={() => navigate("/account")}>
            <Icon name="user" size={16} /> Account settings
          </Menu.Item>
          <Menu.Item className={MENU_ITEM} onSelect={() => { void signOut(); navigate("/login"); }}>
            <Icon name="log-out" size={16} /> Sign out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function titleCase(role: string) {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const items = user ? navItemsFor(user.role) : [];
  const summary = useQuery({ queryKey: queryKeys.summary, queryFn: dashboardApi.summary, enabled: user?.role === "AGENT" });

  const link = (to: string, label: string, icon: string, badge?: boolean) => (
    <NavLink key={to} to={to} end={to === "/requests"} className={({ isActive }) => cn(
      "flex items-center gap-[11px] rounded-[7px] px-2.5 py-2 text-[14px] font-medium",
      isActive ? "bg-white/10 text-white" : "text-rail-text hover:text-white",
    )}>
      <Icon name={icon} size={18} />
      <span className="flex-1">{label}</span>
      {badge && summary.data?.pending ? (
        <span className="rounded-full bg-white/15 px-2 text-[12px] text-white">{summary.data.pending}</span>
      ) : null}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-paper md:grid md:grid-cols-[224px_1fr]">
      {/* Mobile header */}
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
        <NotificationBell />
        <Menu.Root>
          <Menu.Trigger asChild>
            <button aria-label="Menu" className="rounded-md p-2 text-ink"><Icon name="list" size={20} /></button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={6} className="z-50 w-52 rounded-[9px] border border-line bg-surface p-1.5 shadow-[0_14px_32px_rgba(21,48,42,0.16)]">
              {items.map((i) => (
                <Menu.Item key={i.to} asChild className={MENU_ITEM}>
                  <NavLink to={i.to} end={i.to === "/requests"}><Icon name={i.icon} size={16} />{i.label}</NavLink>
                </Menu.Item>
              ))}
              <div className="my-1 h-px bg-line-2" />
              <Menu.Item asChild className={MENU_ITEM}><NavLink to="/account"><Icon name="user" size={16} />Account settings</NavLink></Menu.Item>
              <Menu.Item className={MENU_ITEM} onSelect={() => { void signOut(); navigate("/login"); }}>
                <Icon name="log-out" size={16} />Sign out
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        </div>
      </header>

      {/* Desktop rail */}
      <aside className="hidden flex-col bg-ink p-3 pt-4 md:flex">
        <div className="flex items-center justify-between gap-1 px-1">
          <Brand onDark />
          <NotificationBell onDark />
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1">{items.map((i) => link(i.to, i.label, i.icon, i.badge))}</nav>
        <div className="border-t border-white/10 pt-2"><AccountMenu onDark /></div>
      </aside>

      <main className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
