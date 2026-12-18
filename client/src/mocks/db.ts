import type {
  Role,
  RequestStatus,
  Priority,
  Category,
  User,
  ServiceRequest,
  RequestEvent,
  UserSummary,
  NotificationType,
} from "../api/types";

export const MOCK_PASSWORD = "Password123!";
export const MOCK_CODE = "123456";

interface MockUser extends User {
  password: string;
}

const now = Date.now();
const min = (m: number) => new Date(now - m * 60000).toISOString();

function mkUser(id: string, name: string, email: string, role: Role, verified = true): MockUser {
  return {
    id,
    name,
    email,
    role,
    emailVerified: verified,
    mustChangePassword: false,
    createdAt: min(60 * 24 * 280),
    password: MOCK_PASSWORD,
  };
}

export const users: MockUser[] = [
  mkUser("u-ngozi", "Ngozi Okafor", "ngozi@okaforpharmacy.ng", "CUSTOMER"),
  mkUser("u-emeka", "Emeka Obi", "emeka.obi@example.com", "CUSTOMER"),
  mkUser("u-halima", "Halima Musa", "halima.musa@example.com", "CUSTOMER"),
  mkUser("u-tolu", "Tolu Adeyemi", "tolu.adeyemi@example.com", "CUSTOMER"),
  mkUser("u-aisha", "Aisha Bello", "aisha.bello@example.com", "AGENT"),
  mkUser("u-chidi", "Chidi Eze", "chidi.eze@example.com", "AGENT"),
  mkUser("u-funmi", "Funmi Adeyemi", "funmi.adeyemi@example.com", "AGENT"),
  mkUser("u-tunde", "Tunde Bakare", "tunde.bakare@example.com", "ADMIN"),
];

export const categories = ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"].map((name) => ({
  id: name,
  name,
  description: null as string | null,
  isActive: true,
  createdAt: new Date(now).toISOString(),
  updatedAt: new Date(now).toISOString(),
}));

export function summaryOf(u: MockUser | User): UserSummary {
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

function userById(id: string): MockUser {
  return users.find((u) => u.id === id)!;
}

let eventSeq = 0;
function ev(
  _requestId: string,
  type: RequestEvent["type"],
  actorId: string,
  createdAt: string,
  extra: Partial<RequestEvent> = {},
): RequestEvent {
  return {
    id: `e-${++eventSeq}`,
    type,
    actor: summaryOf(userById(actorId)),
    fromStatus: null,
    toStatus: null,
    fromAssignee: null,
    toAssignee: null,
    note: null,
    createdAt,
    ...extra,
  };
}

interface Seed {
  ref: number;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: RequestStatus;
  customer: string;
  assignee: string | null;
  createdMin: number;
  updatedMin: number;
  version?: number;
  events?: RequestEvent[];
}

const RID = (ref: number) => `r-${ref}`;

const sr42Events: RequestEvent[] = [
  ev(RID(42), "CREATED", "u-ngozi", min(1907), { toStatus: "OPEN" }),
  ev(RID(42), "ASSIGNMENT_CHANGED", "u-tunde", min(1900), { toAssignee: summaryOf(userById("u-aisha")) }),
  ev(RID(42), "STATUS_CHANGED", "u-aisha", min(1900), { fromStatus: "OPEN", toStatus: "IN_PROGRESS", note: "Aisha is calling the branch now." }),
  ev(RID(42), "STATUS_CHANGED", "u-aisha", min(1762), { fromStatus: "IN_PROGRESS", toStatus: "ON_HOLD", note: "New router arrives Tuesday 10 AM. A MiFi has been sent so you can sell today." }),
  ev(RID(42), "STATUS_CHANGED", "u-aisha", min(357), { fromStatus: "ON_HOLD", toStatus: "IN_PROGRESS", note: "Router arrived. On my way to Garki." }),
  ev(RID(42), "STATUS_CHANGED", "u-aisha", min(300), { fromStatus: "IN_PROGRESS", toStatus: "RESOLVED", note: "New router installed. All 4 computers are online." }),
];

const SEEDS: Seed[] = [
  { ref: 47, title: "CCTV can't be viewed from phones", description: "The CCTV recorder can't be viewed from staff phones since yesterday.", category: "NETWORK", priority: "MEDIUM", status: "OPEN", customer: "u-emeka", assignee: null, createdMin: 12, updatedMin: 12 },
  { ref: 46, title: "Server room UPS keeps beeping", description: "The UPS in the server room beeps every few minutes and shows a battery warning.", category: "HARDWARE", priority: "URGENT", status: "OPEN", customer: "u-halima", assignee: null, createdMin: 25, updatedMin: 25 },
  { ref: 45, title: "Stock software freezes when printing invoices", description: "The stock software freezes every time we print an invoice at the main branch. It started this morning after the Windows update.", category: "SOFTWARE", priority: "HIGH", status: "OPEN", customer: "u-ngozi", assignee: null, createdMin: 62, updatedMin: 62 },
  { ref: 44, title: "Email locked after password change", description: "Can't log into email after changing the password.", category: "ACCOUNT", priority: "HIGH", status: "IN_PROGRESS", customer: "u-tolu", assignee: "u-chidi", createdMin: 300, updatedMin: 61 },
  { ref: 43, title: "Wi-Fi slow in the meeting room", description: "Wi-Fi is very slow in the main meeting room.", category: "NETWORK", priority: "MEDIUM", status: "ON_HOLD", customer: "u-tolu", assignee: "u-aisha", createdMin: 600, updatedMin: 180 },
  { ref: 42, title: "Garki branch: no internet, cannot sell", description: "Router lights have been off since 8am. All 4 computers at the Garki branch are offline, so we cannot sell. Customers are waiting.", category: "NETWORK", priority: "URGENT", status: "RESOLVED", customer: "u-ngozi", assignee: "u-aisha", createdMin: 1907, updatedMin: 300, version: 6, events: sr42Events },
  { ref: 41, title: "Laptop won't turn on", description: "The reception laptop won't power on at all.", category: "HARDWARE", priority: "MEDIUM", status: "IN_PROGRESS", customer: "u-emeka", assignee: "u-chidi", createdMin: 1600, updatedMin: 1500 },
  { ref: 40, title: "Invoice lists the wrong number of devices", description: "The latest invoice lists more devices than we have.", category: "BILLING", priority: "LOW", status: "RESOLVED", customer: "u-halima", assignee: "u-funmi", createdMin: 1700, updatedMin: 1550 },
  { ref: 39, title: "Receipt printer prints blank pages", description: "The receipt printer prints blank pages for every sale.", category: "HARDWARE", priority: "MEDIUM", status: "IN_PROGRESS", customer: "u-ngozi", assignee: "u-chidi", createdMin: 2880, updatedMin: 2880 },
  { ref: 38, title: "Install accounting software for 5 staff", description: "Please install the accounting software on 5 machines.", category: "SOFTWARE", priority: "LOW", status: "CLOSED", customer: "u-tolu", assignee: "u-funmi", createdMin: 4320, updatedMin: 4320 },
  { ref: 36, title: "Head office VPN drops every hour", description: "The VPN at head office disconnects roughly every hour.", category: "NETWORK", priority: "HIGH", status: "IN_PROGRESS", customer: "u-tolu", assignee: "u-aisha", createdMin: 500, updatedMin: 40 },
  { ref: 35, title: "CCTV recorder offline", description: "The CCTV recorder is offline.", category: "HARDWARE", priority: "HIGH", status: "IN_PROGRESS", customer: "u-halima", assignee: "u-aisha", createdMin: 700, updatedMin: 120 },
  { ref: 34, title: "New access point for the warehouse", description: "We need a new access point installed in the warehouse.", category: "NETWORK", priority: "LOW", status: "OPEN", customer: "u-tolu", assignee: "u-aisha", createdMin: 2880, updatedMin: 2880 },
  { ref: 33, title: "Staff room switch keeps restarting", description: "The network switch in the staff room restarts on its own.", category: "HARDWARE", priority: "MEDIUM", status: "IN_PROGRESS", customer: "u-emeka", assignee: "u-aisha", createdMin: 1500, updatedMin: 1440 },
  { ref: 31, title: "Add 2 new pharmacists to the stock system", description: "Please create accounts for two new pharmacists.", category: "ACCOUNT", priority: "LOW", status: "CLOSED", customer: "u-ngozi", assignee: "u-funmi", createdMin: 21600, updatedMin: 21600 },
  { ref: 30, title: "Printer offline at reception", description: "Reception printer shows offline.", category: "HARDWARE", priority: "MEDIUM", status: "RESOLVED", customer: "u-halima", assignee: "u-aisha", createdMin: 1440, updatedMin: 1440 },
  { ref: 28, title: "Router reset after power cut", description: "Need the router reset after a power cut.", category: "NETWORK", priority: "MEDIUM", status: "RESOLVED", customer: "u-emeka", assignee: "u-aisha", createdMin: 2880, updatedMin: 2880 },
  { ref: 27, title: "Charged twice for the November support plan", description: "We were charged twice for the November support plan.", category: "BILLING", priority: "MEDIUM", status: "CLOSED", customer: "u-ngozi", assignee: "u-funmi", createdMin: 33000, updatedMin: 33000 },
  { ref: 26, title: "Set up guest Wi-Fi", description: "Please set up a guest Wi-Fi network.", category: "NETWORK", priority: "LOW", status: "RESOLVED", customer: "u-tolu", assignee: "u-aisha", createdMin: 4320, updatedMin: 4320 },
  { ref: 19, title: "Back office printer jams on every page", description: "The back office printer jams on every page.", category: "HARDWARE", priority: "MEDIUM", status: "CANCELLED", customer: "u-ngozi", assignee: null, createdMin: 54000, updatedMin: 54000 },
];

function buildRequest(s: Seed): ServiceRequest & { events: RequestEvent[] } {
  const id = RID(s.ref);
  const customer = summaryOf(userById(s.customer));
  const assignee = s.assignee ? summaryOf(userById(s.assignee)) : null;
  const events =
    s.events ??
    [ev(id, "CREATED", s.customer, min(s.createdMin), { toStatus: "OPEN" })];
  const lastNote = [...events].reverse().find((e) => e.note)?.note ?? null;
  return {
    id,
    reference: `SR-${String(s.ref).padStart(5, "0")}`,
    title: s.title,
    description: s.description,
    categoryId: s.category,
    category: s.category,
    priority: s.priority,
    status: s.status,
    version: s.version ?? 1,
    customer,
    assignee,
    latestNote: lastNote,
    resolvedAt: s.status === "RESOLVED" ? min(s.updatedMin) : null,
    createdAt: min(s.createdMin),
    updatedAt: min(s.updatedMin),
    events,
  };
}

export const requests: Array<ServiceRequest & { events: RequestEvent[] }> =
  SEEDS.map(buildRequest);

export function pendingCount(userId: string): number {
  return requests.filter(
    (r) => r.assignee?.id === userId && ["OPEN", "IN_PROGRESS", "ON_HOLD"].includes(r.status),
  ).length;
}

export function findUserByEmail(email: string): MockUser | undefined {
  return users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
}

export function findUserById(id: string): MockUser | undefined {
  return users.find((u) => u.id === id);
}

// In-app notifications, keyed by recipient. Empty by default; tests seed as needed.
export interface MockNotification {
  id: string;
  userId: string;
  type: NotificationType;
  message: string;
  requestId: string | null;
  read: boolean;
  createdAt: string;
}
export const notifications: MockNotification[] = [];

export type { MockUser };
