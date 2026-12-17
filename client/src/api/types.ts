export type Role = "CUSTOMER" | "AGENT" | "ADMIN";
export type RequestStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "RESOLVED"
  | "CLOSED"
  | "CANCELLED";
export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type Category =
  | "HARDWARE"
  | "SOFTWARE"
  | "NETWORK"
  | "ACCOUNT"
  | "BILLING"
  | "OTHER";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt?: string;
}

export interface UserRef {
  id: string;
  name: string;
  email?: string;
}

export interface ServiceRequest {
  id: string;
  referenceNo: number;
  reference: string;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: RequestStatus;
  version: number;
  customer: UserRef | null;
  assignee: UserRef | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEvent {
  id: string;
  type: "CREATED" | "STATUS_CHANGED" | "ASSIGNMENT_CHANGED";
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  fromAssignee: UserRef | null;
  toAssignee: UserRef | null;
  actor: UserRef | null;
  note: string | null;
  createdAt: string;
}

export interface RequestDetail extends ServiceRequest {
  timeline: TimelineEvent[];
}

export interface DashboardSummary {
  total: number;
  pending: number;
  resolved: number;
  cancelled: number;
  unassigned?: number;
  byStatus: Record<RequestStatus, number>;
}
