import { http, HttpResponse } from "msw";
import type {
  ServiceRequest,
  RequestEvent,
  RequestStatus,
  DashboardSummary,
  User,
} from "../api/types";
import {
  users,
  requests,
  categories,
  notifications,
  summaryOf,
  pendingCount,
  findUserByEmail,
  findUserById,
  MOCK_CODE,
  type MockUser,
} from "./db";
import { getSessionUserId, setSession, clearSession } from "./session";
import { allowedActions } from "../lib/transitions";
import { STATUS_ORDER } from "../lib/status";

const B = "/api/v1";
const PENDING: RequestStatus[] = ["OPEN", "IN_PROGRESS", "ON_HOLD"];

function data<T>(d: T, status = 200) {
  return HttpResponse.json({ data: d }, { status });
}
function fail(status: number, code: string, message: string, details?: unknown) {
  return HttpResponse.json({ error: { code, message, details } }, { status });
}
function current(): MockUser | null {
  const id = getSessionUserId();
  return id ? (findUserById(id) ?? null) : null;
}
function publicUser(u: MockUser): User {
  const { password: _pw, ...rest } = u;
  return rest;
}

type StoredRequest = ServiceRequest & { events: RequestEvent[] };

// Hide emails from customers (included for staff only).
function serialize(r: StoredRequest, viewerRole: string): ServiceRequest {
  const stripEmail = viewerRole === "CUSTOMER";
  const clone = structuredClone(r) as StoredRequest;
  if (stripEmail) {
    delete clone.customer.email;
    if (clone.assignee) delete clone.assignee.email;
  }
  const { events: _e, ...rest } = clone;
  return rest;
}

function inScope(r: StoredRequest, u: MockUser): boolean {
  if (u.role === "ADMIN") return true;
  if (u.role === "AGENT") return r.assignee?.id === u.id;
  return r.customer.id === u.id;
}

function canTransition(role: User["role"], from: RequestStatus, to: RequestStatus) {
  return allowedActions(role, from).some((a) => a.status === to);
}

const PRIORITY_RANK: Record<string, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, URGENT: 3 };

export const handlers = [
  // ---- Auth ----
  http.post(`${B}/auth/register`, async ({ request }) => {
    const { name, email, password } = (await request.json()) as {
      name: string; email: string; password: string;
    };
    if (findUserByEmail(email)) return fail(409, "EMAIL_TAKEN", "This email is already registered");
    users.push({
      id: `u-${Date.now()}`, name, email: email.toLowerCase(), role: "CUSTOMER",
      emailVerified: false, mustChangePassword: false, createdAt: new Date().toISOString(), password,
    });
    return data({ email: email.toLowerCase(), verificationRequired: true }, 201);
  }),

  http.post(`${B}/auth/email/verify`, async ({ request }) => {
    const { email, code } = (await request.json()) as { email: string; code: string };
    const u = findUserByEmail(email);
    if (!u) return fail(400, "INVALID_CODE", "That code isn't right.", { attemptsLeft: 4 });
    if (code !== MOCK_CODE) return fail(400, "INVALID_CODE", "That code isn't right.", { attemptsLeft: 4 });
    u.emailVerified = true;
    setSession(u.id);
    return data(publicUser(u));
  }),

  http.post(`${B}/auth/email/resend`, () => new HttpResponse(null, { status: 202 })),

  http.post(`${B}/auth/login`, async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string };
    const u = findUserByEmail(email);
    if (!u || u.password !== password) return fail(401, "UNAUTHORIZED", "Email or password is incorrect");
    if (!u.emailVerified) return fail(403, "EMAIL_NOT_VERIFIED", "Verify your email to continue");
    setSession(u.id);
    return data(publicUser(u));
  }),

  http.post(`${B}/auth/refresh`, () =>
    current() ? new HttpResponse(null, { status: 200 }) : fail(401, "UNAUTHORIZED", "No session"),
  ),
  http.post(`${B}/auth/logout`, () => {
    clearSession();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${B}/auth/me`, () => {
    const u = current();
    return u ? data(publicUser(u)) : fail(401, "UNAUTHORIZED", "Not signed in");
  }),

  http.post(`${B}/auth/password/forgot`, () => new HttpResponse(null, { status: 202 })),
  http.post(`${B}/auth/password/verify-code`, async ({ request }) => {
    const { email, code } = (await request.json()) as { email: string; code: string };
    if (code !== MOCK_CODE) return fail(400, "INVALID_CODE", "That code isn't right.", { attemptsLeft: 4 });
    return data({ resetToken: `mock-reset-${email}` });
  }),
  http.post(`${B}/auth/password/reset`, async ({ request }) => {
    const { resetToken, password } = (await request.json()) as { resetToken: string; password: string };
    if (!resetToken?.startsWith("mock-reset-")) return fail(400, "RESET_TOKEN_INVALID", "That reset link has expired");
    const email = resetToken.replace("mock-reset-", "");
    const u = findUserByEmail(email);
    if (u) u.password = password;
    clearSession();
    return new HttpResponse(null, { status: 204 });
  }),
  http.patch(`${B}/auth/password`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const { currentPassword, newPassword } = (await request.json()) as {
      currentPassword: string; newPassword: string;
    };
    if (u.password !== currentPassword) return fail(400, "INVALID_CURRENT_PASSWORD", "Your current password is incorrect");
    u.password = newPassword;
    u.mustChangePassword = false;
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(`${B}/auth/account`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const { password } = (await request.json()) as { password: string };
    if (u.password !== password) return fail(400, "INVALID_CURRENT_PASSWORD", "That password is incorrect");
    const active = requests.filter(
      (r) => r.customer.id === u.id && [...PENDING, "RESOLVED"].includes(r.status),
    ).length;
    if (active > 0) return fail(409, "HAS_ACTIVE_REQUESTS", "You have open requests", { count: active });
    clearSession();
    return new HttpResponse(null, { status: 204 });
  }),

  // ---- Requests ----
  http.get(`${B}/categories`, ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    if (includeInactive && u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Admins only");
    return data(categories.filter((category) => includeInactive || category.isActive));
  }),
  http.post(`${B}/categories`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Admins only");
    const body = (await request.json()) as { name: string; description?: string };
    if (categories.some((category) => category.name.toLowerCase() === body.name.trim().toLowerCase())) {
      return fail(409, "CATEGORY_NAME_TAKEN", "A category with this name already exists");
    }
    const now = new Date().toISOString();
    const category = { id: crypto.randomUUID(), name: body.name.trim(), description: body.description ?? null, isActive: true, createdAt: now, updatedAt: now };
    categories.push(category);
    return data(category, 201);
  }),
  http.patch(`${B}/categories/:id`, async ({ request, params }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Admins only");
    const category = categories.find((item) => item.id === params.id);
    if (!category) return fail(404, "NOT_FOUND", "Category not found");
    const body = (await request.json()) as Partial<typeof category>;
    if (body.name) category.name = body.name.trim();
    if (body.description !== undefined) category.description = body.description;
    if (body.isActive !== undefined) category.isActive = body.isActive;
    category.updatedAt = new Date().toISOString();
    return data(category);
  }),
  http.get(`${B}/requests`, ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.toLowerCase();
    const statusList = url.searchParams.get("status")?.split(",").filter(Boolean) as RequestStatus[] | undefined;
    const priority = url.searchParams.get("priority");
    const categoryId = url.searchParams.get("categoryId");
    const assigneeId = url.searchParams.get("assigneeId");
    const sortBy = url.searchParams.get("sortBy") ?? "createdAt";
    const sortOrder = url.searchParams.get("sortOrder") ?? "desc";
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);

    let rows = requests.filter((r) => inScope(r, u));
    if (q) rows = rows.filter((r) => (r.title + " " + r.description).toLowerCase().includes(q));
    if (statusList?.length) rows = rows.filter((r) => statusList.includes(r.status));
    if (priority) rows = rows.filter((r) => r.priority === priority);
    if (categoryId) rows = rows.filter((r) => r.categoryId === categoryId);
    if (assigneeId) rows = rows.filter((r) => (assigneeId === "unassigned" ? !r.assignee : r.assignee?.id === assigneeId));

    rows = [...rows].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "priority") cmp = PRIORITY_RANK[a.priority]! - PRIORITY_RANK[b.priority]!;
      else cmp = Date.parse(a[sortBy as "createdAt" | "updatedAt"]) - Date.parse(b[sortBy as "createdAt" | "updatedAt"]);
      if (cmp === 0) cmp = a.id.localeCompare(b.id);
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const total = rows.length;
    const start = (page - 1) * pageSize;
    const slice = rows.slice(start, start + pageSize).map((r) => serialize(r, u.role));
    return HttpResponse.json({
      data: slice,
      meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  }),

  http.post(`${B}/requests`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "CUSTOMER") return fail(403, "FORBIDDEN", "Only customers can submit requests");
    const key = request.headers.get("Idempotency-Key");
    if (key) {
      const existing = requests.find((r) => r.customer.id === u.id && idempotency.get(key) === r.id);
      if (existing) return data(serialize(existing, u.role), 200);
    }
    const body = (await request.json()) as {
      title: string; description: string; categoryId: string; priority: ServiceRequest["priority"];
    };
    const ref = Math.max(...requests.map((r) => Number(r.reference.slice(3)))) + 1;
    const id = `r-${ref}`;
    const nowIso = new Date().toISOString();
    const created: StoredRequest = {
      id, reference: `SR-${String(ref).padStart(5, "0")}`,
      title: body.title, description: body.description, categoryId: body.categoryId, category: categories.find((item) => item.id === body.categoryId)?.name ?? body.categoryId, priority: body.priority,
      status: "OPEN", version: 1, customer: summaryOf(u), assignee: null, latestNote: null,
      resolvedAt: null, createdAt: nowIso, updatedAt: nowIso,
      events: [{ id: `e-${Date.now()}`, type: "CREATED", actor: summaryOf(u), fromStatus: null, toStatus: "OPEN", fromAssignee: null, toAssignee: null, note: null, createdAt: nowIso }],
    };
    requests.unshift(created);
    if (key) idempotency.set(key, id);
    return data(serialize(created, u.role), 201);
  }),

  http.get(`${B}/requests/:id`, ({ params }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const r = requests.find((x) => x.id === params.id);
    if (!r || !inScope(r, u)) return fail(404, "NOT_FOUND", "This request isn't available");
    const detail = { ...serialize(r, u.role), events: [...r.events].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)) };
    return data(detail);
  }),

  http.patch(`${B}/requests/:id/status`, async ({ params, request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const r = requests.find((x) => x.id === params.id);
    if (!r || !inScope(r, u)) return fail(404, "NOT_FOUND", "This request isn't available");
    const { status, note, version } = (await request.json()) as { status: RequestStatus; note?: string; version: number };
    if (version !== r.version) return fail(409, "VERSION_CONFLICT", "This request was changed by someone else");
    if (!canTransition(u.role, r.status, status)) return fail(409, "INVALID_STATUS_TRANSITION", "That change isn't allowed");
    const from = r.status;
    r.status = status;
    r.version += 1;
    r.updatedAt = new Date().toISOString();
    if (status === "RESOLVED") r.resolvedAt = r.updatedAt;
    else if (from === "RESOLVED" && status === "IN_PROGRESS") r.resolvedAt = null;
    r.events.push({ id: `e-${Date.now()}`, type: "STATUS_CHANGED", actor: summaryOf(u), fromStatus: from, toStatus: status, fromAssignee: null, toAssignee: null, note: note ?? null, createdAt: r.updatedAt });
    r.latestNote = note ?? r.latestNote;
    return data(serialize(r, u.role));
  }),

  http.patch(`${B}/requests/:id/assignee`, async ({ params, request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Only admins can assign");
    const r = requests.find((x) => x.id === params.id);
    if (!r) return fail(404, "NOT_FOUND", "This request isn't available");
    const { assigneeId, version } = (await request.json()) as { assigneeId: string | null; version: number };
    if (version !== r.version) return fail(409, "VERSION_CONFLICT", "This request was changed by someone else");
    if ((r.assignee?.id ?? null) === (assigneeId ?? null)) return data(serialize(r, u.role));
    if (["CLOSED", "CANCELLED"].includes(r.status)) return fail(409, "REQUEST_FINALIZED", "This request is closed, so it can't be assigned");
    let next = null;
    if (assigneeId !== null) {
      const staff = findUserById(assigneeId);
      if (!staff || staff.role === "CUSTOMER") return fail(400, "INVALID_ASSIGNEE", "Choose a staff member from the list");
      next = summaryOf(staff);
    }
    const from = r.assignee;
    r.assignee = next;
    r.version += 1;
    r.updatedAt = new Date().toISOString();
    r.events.push({ id: `e-${Date.now()}`, type: "ASSIGNMENT_CHANGED", actor: summaryOf(u), fromStatus: null, toStatus: null, fromAssignee: from, toAssignee: next, note: null, createdAt: r.updatedAt });
    return data(serialize(r, u.role));
  }),

  // ---- Dashboard ----
  http.get(`${B}/dashboard/summary`, () => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const scoped = requests.filter((r) => inScope(r, u));
    const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<RequestStatus, number>;
    for (const r of scoped) byStatus[r.status] += 1;
    const total = scoped.length;
    const pending = PENDING.reduce((n, s) => n + byStatus[s], 0);
    const summary: DashboardSummary = {
      total, byStatus, pending, resolved: byStatus.RESOLVED + byStatus.CLOSED, cancelled: byStatus.CANCELLED,
    };
    if (u.role === "ADMIN") summary.unassigned = scoped.filter((r) => !r.assignee && PENDING.includes(r.status)).length;
    return data(summary);
  }),

  // ---- Users ----
  http.get(`${B}/users`, () => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Admins only");
    const staff = users
      .filter((x) => x.role !== "CUSTOMER")
      .map((x) => ({ id: x.id, name: x.name, email: x.email, role: x.role, pendingCount: pendingCount(x.id), createdAt: x.createdAt }))
      .sort((a, b) => (a.role === b.role ? a.pendingCount - b.pendingCount : a.role === "AGENT" ? -1 : 1));
    return data(staff);
  }),

  http.post(`${B}/users`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    if (u.role !== "ADMIN") return fail(403, "FORBIDDEN", "Admins only");
    const { name, email, password } = (await request.json()) as { name: string; email: string; password: string };
    if (findUserByEmail(email)) return fail(409, "EMAIL_TAKEN", "This email is already registered");
    const agent: MockUser = {
      id: `u-${Date.now()}`, name, email: email.toLowerCase(), role: "AGENT",
      emailVerified: true, mustChangePassword: true, createdAt: new Date().toISOString(), password,
    };
    users.push(agent);
    return data({ id: agent.id, name: agent.name, email: agent.email, role: agent.role, pendingCount: 0, createdAt: agent.createdAt }, 201);
  }),

  // ---- Notifications ----
  http.get(`${B}/notifications`, ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get("unread") === "true";
    const mine = notifications.filter((n) => n.userId === u.id);
    const shown = unreadOnly ? mine.filter((n) => !n.read) : mine;
    return HttpResponse.json({
      data: shown.map(({ userId: _uid, ...rest }) => rest),
      meta: {
        page: 1, pageSize: 20, total: shown.length, totalPages: shown.length ? 1 : 0,
        unreadCount: mine.filter((n) => !n.read).length,
      },
    });
  }),

  http.get(`${B}/notifications/unread-count`, () => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    return data({ count: notifications.filter((n) => n.userId === u.id && !n.read).length });
  }),

  http.patch(`${B}/notifications/read`, async ({ request }) => {
    const u = current();
    if (!u) return fail(401, "UNAUTHORIZED", "Not signed in");
    const body = (await request.json()) as { all?: true; ids?: string[] };
    let updated = 0;
    for (const n of notifications) {
      if (n.userId !== u.id || n.read) continue;
      if (body.all || body.ids?.includes(n.id)) { n.read = true; updated += 1; }
    }
    return data({ updated });
  }),
];

const idempotency = new Map<string, string>();
