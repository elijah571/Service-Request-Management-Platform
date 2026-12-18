export type Role = "CUSTOMER" | "AGENT" | "ADMIN";
export type RequestStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "RESOLVED"
  | "CLOSED"
  | "CANCELLED";
export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type Category = string;
export interface RequestCategory {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
export type EventType = "CREATED" | "STATUS_CHANGED" | "ASSIGNMENT_CHANGED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface UserSummary {
  id: string;
  name: string;
  email?: string;
  role: Role;
}

export interface StaffMember extends UserSummary {
  email: string;
  pendingCount: number;
  createdAt: string;
}

export interface ServiceRequest {
  id: string;
  reference: string; // "SR-00042"
  title: string;
  description: string;
  categoryId: string;
  category: Category;
  priority: Priority;
  status: RequestStatus;
  version: number;
  customer: UserSummary; // email included for agents and admins only
  assignee: UserSummary | null;
  latestNote: string | null; // note of the most recent event, for list sub-lines
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestEvent {
  id: string;
  type: EventType;
  actor: UserSummary;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  fromAssignee: UserSummary | null;
  toAssignee: UserSummary | null;
  note: string | null;
  createdAt: string;
}

export interface ServiceRequestDetail extends ServiceRequest {
  events: RequestEvent[];
}

export interface DashboardSummary {
  total: number;
  byStatus: Record<RequestStatus, number>;
  pending: number;
  resolved: number;
  cancelled: number;
  unassigned?: number; // admins only
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export type NotificationType =
  | "NEW_REQUEST"
  | "REQUEST_ASSIGNED"
  | "STATUS_CHANGED"
  | "NOTE_ADDED";

// Named AppNotification to avoid clashing with the DOM `Notification` type.
export interface AppNotification {
  id: string;
  type: NotificationType;
  message: string;
  requestId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationList {
  data: AppNotification[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    unreadCount: number;
  };
}
