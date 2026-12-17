import type { Role } from "../api/types";

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  badge?: boolean; // agent "Assigned to me" shows the pending count
}

export function navItemsFor(role: Role): NavItem[] {
  if (role === "CUSTOMER")
    return [
      { to: "/requests", label: "My requests", icon: "inbox" },
      { to: "/requests/new", label: "New request", icon: "plus" },
    ];
  if (role === "AGENT")
    return [
      { to: "/overview", label: "Overview", icon: "layout-dashboard" },
      { to: "/requests", label: "Assigned to me", icon: "inbox", badge: true },
    ];
  return [
    { to: "/dashboard", label: "Dashboard", icon: "layout-dashboard" },
    { to: "/requests", label: "All requests", icon: "list" },
    { to: "/team", label: "Team", icon: "users" },
  ];
}
