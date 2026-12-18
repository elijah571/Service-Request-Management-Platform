// OpenAPI 3 description of the API. Served at /api/docs (Swagger UI) and
// /api/openapi.json. Kept in sync with the routes and Zod schemas by hand.

const ERROR_SCHEMA = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: {
        code: { type: "string", example: "VALIDATION_ERROR" },
        message: { type: "string" },
        details: {
          type: "array",
          items: {
            type: "object",
            properties: {
              field: { type: "string" },
              message: { type: "string" },
            },
          },
        },
      },
      required: ["code", "message"],
    },
  },
} as const;

const USER_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    name: { type: "string" },
    email: { type: "string", format: "email" },
    role: { type: "string", enum: ["CUSTOMER", "AGENT", "ADMIN"] },
    emailVerified: { type: "boolean" },
    mustChangePassword: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const USER_REF_SCHEMA = {
  type: "object",
  nullable: true,
  properties: {
    id: { type: "string", format: "uuid" },
    name: { type: "string" },
    email: { type: "string", format: "email" },
  },
} as const;

const REQUEST_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    referenceNo: { type: "integer" },
    reference: { type: "string", example: "SR-00042" },
    title: { type: "string" },
    description: { type: "string" },
    categoryId: { type: "string", format: "uuid" },
    category: { type: "string", description: "Current category name" },
    priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
    status: {
      type: "string",
      enum: ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED", "CANCELLED"],
    },
    version: { type: "integer" },
    customer: USER_REF_SCHEMA,
    assignee: USER_REF_SCHEMA,
    latestNote: { type: "string", nullable: true },
    resolvedAt: { type: "string", format: "date-time", nullable: true },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const EVENT_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    type: {
      type: "string",
      enum: ["CREATED", "STATUS_CHANGED", "ASSIGNMENT_CHANGED"],
    },
    fromStatus: { type: "string", nullable: true },
    toStatus: { type: "string", nullable: true },
    fromAssignee: USER_REF_SCHEMA,
    toAssignee: USER_REF_SCHEMA,
    actor: USER_REF_SCHEMA,
    note: { type: "string", nullable: true },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const PAGE_META = {
  type: "object",
  properties: {
    page: { type: "integer" },
    pageSize: { type: "integer" },
    total: { type: "integer" },
    totalPages: { type: "integer" },
  },
} as const;

const CATEGORY_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    name: { type: "string", maxLength: 80 },
    description: { type: "string", nullable: true },
    isActive: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const NOTIFICATION_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    type: {
      type: "string",
      enum: ["NEW_REQUEST", "REQUEST_ASSIGNED", "STATUS_CHANGED", "NOTE_ADDED"],
    },
    message: { type: "string" },
    requestId: { type: "string", format: "uuid", nullable: true },
    read: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

function dataResponse(ref: string, description: string) {
  return {
    description,
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties: { data: { $ref: ref } },
        },
      },
    },
  };
}

function errorResponse(description: string) {
  return {
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
  };
}

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Service Request Management Platform API",
    version: "1.0.0",
    description:
      "REST API for submitting and managing service requests. Authentication uses httpOnly cookies set by the server; clients never read tokens. See docs/ARCHITECTURE.md.",
  },
  servers: [{ url: "/", description: "Same-origin" }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "srm_access" },
    },
    schemas: {
      Error: ERROR_SCHEMA,
      User: USER_SCHEMA,
      ServiceRequest: REQUEST_SCHEMA,
      TimelineEvent: EVENT_SCHEMA,
      RequestCategory: CATEGORY_SCHEMA,
      Notification: NOTIFICATION_SCHEMA,
      PageMeta: PAGE_META,
    },
  },
  security: [{ cookieAuth: [] }],
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Liveness",
        security: [],
        responses: { "200": { description: "Process is up" } },
      },
    },
    "/api/ready": {
      get: {
        tags: ["Health"],
        summary: "Readiness (database reachable)",
        security: [],
        responses: {
          "200": { description: "Ready" },
          "503": errorResponse("Database unreachable"),
        },
      },
    },
    "/api/v1/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a customer; emails a verification code (no session yet)",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", maxLength: 120 },
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Verification required",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: { email: { type: "string" }, verificationRequired: { type: "boolean" } },
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse("Validation error"),
          "409": errorResponse("Email already taken"),
          "429": errorResponse("Rate limited"),
        },
      },
    },
    "/api/v1/auth/email/verify": {
      post: {
        tags: ["Auth"],
        summary: "Verify the email with the 6-digit code; signs the user in",
        security: [],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["email", "code"], properties: { email: { type: "string" }, code: { type: "string" } } } } },
        },
        responses: {
          "200": dataResponse("#/components/schemas/User", "Verified and signed in"),
          "400": errorResponse("INVALID_CODE / CODE_EXPIRED"),
          "429": errorResponse("TOO_MANY_ATTEMPTS"),
        },
      },
    },
    "/api/v1/auth/email/resend": {
      post: {
        tags: ["Auth"],
        summary: "Resend the verification code (always 202)",
        security: [],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["email"], properties: { email: { type: "string" } } } } } },
        responses: { "202": { description: "Accepted" } },
      },
    },
    "/api/v1/auth/password/forgot": {
      post: {
        tags: ["Auth"],
        summary: "Email a password reset code (always 202)",
        security: [],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["email"], properties: { email: { type: "string" } } } } } },
        responses: { "202": { description: "Accepted" } },
      },
    },
    "/api/v1/auth/password/verify-code": {
      post: {
        tags: ["Auth"],
        summary: "Verify the reset code; returns a single-use reset token",
        security: [],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["email", "code"], properties: { email: { type: "string" }, code: { type: "string" } } } } } },
        responses: {
          "200": {
            description: "Reset token",
            content: { "application/json": { schema: { type: "object", properties: { data: { type: "object", properties: { resetToken: { type: "string" } } } } } } },
          },
          "400": errorResponse("INVALID_CODE / CODE_EXPIRED"),
        },
      },
    },
    "/api/v1/auth/password/reset": {
      post: {
        tags: ["Auth"],
        summary: "Set a new password with the reset token; signs out all sessions",
        security: [],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["resetToken", "password"], properties: { resetToken: { type: "string" }, password: { type: "string", minLength: 8 } } } } } },
        responses: { "204": { description: "Password reset" }, "400": errorResponse("RESET_TOKEN_INVALID") },
      },
    },
    "/api/v1/auth/password": {
      patch: {
        tags: ["Auth"],
        summary: "Change password (signs out other sessions)",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["currentPassword", "newPassword"], properties: { currentPassword: { type: "string" }, newPassword: { type: "string", minLength: 8 } } } } } },
        responses: { "204": { description: "Changed" }, "400": errorResponse("INVALID_CURRENT_PASSWORD") },
      },
    },
    "/api/v1/auth/account": {
      delete: {
        tags: ["Auth"],
        summary: "Delete (anonymise) the signed-in customer's account",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["password"], properties: { password: { type: "string" } } } } } },
        responses: {
          "204": { description: "Deleted" },
          "400": errorResponse("INVALID_CURRENT_PASSWORD"),
          "403": errorResponse("Not a customer"),
          "409": errorResponse("HAS_ACTIVE_REQUESTS"),
        },
      },
    },
    "/api/v1/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Sign in; sets access and refresh cookies",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": dataResponse("#/components/schemas/User", "Signed in"),
          "401": errorResponse("Invalid credentials"),
          "403": errorResponse("EMAIL_NOT_VERIFIED"),
          "429": errorResponse("Rate limited"),
        },
      },
    },
    "/api/v1/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Rotate the refresh token and issue a new access token",
        security: [],
        responses: {
          "200": dataResponse("#/components/schemas/User", "Rotated"),
          "401": errorResponse("Invalid or reused refresh token"),
        },
      },
    },
    "/api/v1/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Revoke the session and clear cookies",
        security: [],
        responses: { "200": { description: "Logged out" } },
      },
    },
    "/api/v1/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Current user",
        responses: {
          "200": dataResponse("#/components/schemas/User", "Current user"),
          "401": errorResponse("Not signed in"),
        },
      },
    },
    "/api/v1/users": {
      get: {
        tags: ["Users"],
        summary: "List staff (admin only)",
        parameters: [
          {
            name: "role",
            in: "query",
            schema: { type: "string", enum: ["AGENT", "ADMIN"] },
          },
        ],
        responses: {
          "200": {
            description: "Staff list",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/User" },
                    },
                  },
                },
              },
            },
          },
          "403": errorResponse("Not an admin"),
        },
      },
      post: {
        tags: ["Users"],
        summary: "Create an agent account (admin only)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string" },
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          "201": dataResponse("#/components/schemas/User", "Agent created"),
          "400": errorResponse("Validation error"),
          "403": errorResponse("Not an admin"),
          "409": errorResponse("Email already taken"),
        },
      },
    },
    "/api/v1/requests": {
      get: {
        tags: ["Requests"],
        summary: "List requests (scoped by role)",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" } },
          {
            name: "status",
            in: "query",
            description: "Comma-separated statuses",
            schema: { type: "string" },
          },
          {
            name: "priority",
            in: "query",
            schema: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
          },
          {
            name: "categoryId",
            in: "query",
            schema: { type: "string", format: "uuid" },
          },
          {
            name: "assigneeId",
            in: "query",
            description: 'A user id or "unassigned"',
            schema: { type: "string" },
          },
          { name: "page", in: "query", schema: { type: "integer", default: 1 } },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
          {
            name: "sortBy",
            in: "query",
            schema: {
              type: "string",
              enum: ["createdAt", "updatedAt", "priority"],
              default: "createdAt",
            },
          },
          {
            name: "sortOrder",
            in: "query",
            schema: { type: "string", enum: ["asc", "desc"], default: "desc" },
          },
        ],
        responses: {
          "200": {
            description: "Paginated list",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/ServiceRequest" },
                    },
                    meta: { $ref: "#/components/schemas/PageMeta" },
                  },
                },
              },
            },
          },
          "401": errorResponse("Not signed in"),
        },
      },
      post: {
        tags: ["Requests"],
        summary: "Submit a request (customer only)",
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: false,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["title", "description", "categoryId"],
                properties: {
                  title: { type: "string", maxLength: 150 },
                  description: { type: "string", maxLength: 5000 },
                  categoryId: { type: "string", format: "uuid" },
                  priority: {
                    type: "string",
                    enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
                    default: "MEDIUM",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": dataResponse("#/components/schemas/ServiceRequest", "Created"),
          "200": dataResponse(
            "#/components/schemas/ServiceRequest",
            "Idempotent replay of an existing request",
          ),
          "400": errorResponse("Validation error"),
          "403": errorResponse("Not a customer"),
          "409": errorResponse("Idempotency-Key was reused with a different payload"),
        },
      },
    },
    "/api/v1/categories": {
      get: {
        tags: ["Categories"],
        summary: "List active request categories (admins may include inactive)",
        parameters: [{ name: "includeInactive", in: "query", schema: { type: "boolean" } }],
        responses: {
          "200": {
            description: "Categories",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { data: { type: "array", items: { $ref: "#/components/schemas/RequestCategory" } } },
                },
              },
            },
          },
          "401": errorResponse("Not signed in"),
          "403": errorResponse("Only admins may include inactive categories"),
        },
      },
      post: {
        tags: ["Categories"],
        summary: "Create a request category (admin only)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: { name: { type: "string", minLength: 2, maxLength: 80 }, description: { type: "string", maxLength: 255 } },
              },
            },
          },
        },
        responses: { "201": dataResponse("#/components/schemas/RequestCategory", "Created"), "403": errorResponse("Not an admin"), "409": errorResponse("Category name already exists") },
      },
    },
    "/api/v1/categories/{id}": {
      patch: {
        tags: ["Categories"],
        summary: "Update a category (admin only)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                minProperties: 1,
                properties: { name: { type: "string", minLength: 2, maxLength: 80 }, description: { type: "string", nullable: true, maxLength: 255 }, isActive: { type: "boolean" } },
              },
            },
          },
        },
        responses: { "200": dataResponse("#/components/schemas/RequestCategory", "Updated"), "403": errorResponse("Not an admin"), "404": errorResponse("Category not found"), "409": errorResponse("Category name already exists") },
      },
    },
    "/api/v1/requests/{id}": {
      get: {
        tags: ["Requests"],
        summary: "Request detail with timeline",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": {
            description: "Request with timeline",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      allOf: [
                        { $ref: "#/components/schemas/ServiceRequest" },
                        {
                          type: "object",
                          properties: {
                            events: {
                              type: "array",
                              items: { $ref: "#/components/schemas/TimelineEvent" },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
          },
          "404": errorResponse("Not found or out of scope"),
        },
      },
    },
    "/api/v1/requests/{id}/status": {
      patch: {
        tags: ["Requests"],
        summary: "Change status (owner, assignee or admin per the rules)",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status", "version"],
                properties: {
                  status: {
                    type: "string",
                    enum: ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED", "CANCELLED"],
                  },
                  note: { type: "string", maxLength: 500 },
                  version: { type: "integer" },
                },
              },
            },
          },
        },
        responses: {
          "200": dataResponse("#/components/schemas/ServiceRequest", "Updated"),
          "404": errorResponse("Not found or out of scope"),
          "409": errorResponse("Version conflict or invalid transition"),
        },
      },
    },
    "/api/v1/requests/{id}/assignee": {
      patch: {
        tags: ["Requests"],
        summary: "Assign or unassign (admin only)",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["assigneeId", "version"],
                properties: {
                  assigneeId: {
                    type: "string",
                    format: "uuid",
                    nullable: true,
                    description: "Staff user id, or null to unassign",
                  },
                  version: { type: "integer" },
                },
              },
            },
          },
        },
        responses: {
          "200": dataResponse("#/components/schemas/ServiceRequest", "Updated"),
          "400": errorResponse("Invalid assignee"),
          "403": errorResponse("Not an admin"),
          "404": errorResponse("Not found"),
          "409": errorResponse("Version conflict or request finalized"),
        },
      },
    },
    "/api/v1/dashboard/summary": {
      get: {
        tags: ["Dashboard"],
        summary: "Role-scoped counts",
        responses: {
          "200": {
            description: "Summary counts",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        total: { type: "integer" },
                        pending: { type: "integer" },
                        resolved: { type: "integer" },
                        cancelled: { type: "integer" },
                        unassigned: { type: "integer" },
                        byStatus: { type: "object" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": errorResponse("Not signed in"),
        },
      },
    },
    "/api/v1/notifications": {
      get: {
        tags: ["Notifications"],
        summary: "List the signed-in user's notifications (newest first)",
        parameters: [
          { name: "unread", in: "query", schema: { type: "boolean" }, description: "Only unread" },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          "200": {
            description: "Notification feed; meta includes the total unread count",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "array", items: { $ref: "#/components/schemas/Notification" } },
                    meta: {
                      allOf: [
                        { $ref: "#/components/schemas/PageMeta" },
                        { type: "object", properties: { unreadCount: { type: "integer" } } },
                      ],
                    },
                  },
                },
              },
            },
          },
          "401": errorResponse("Not signed in"),
        },
      },
    },
    "/api/v1/notifications/unread-count": {
      get: {
        tags: ["Notifications"],
        summary: "Unread count only (lightweight badge poll)",
        responses: {
          "200": {
            description: "Unread count",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "object", properties: { count: { type: "integer" } } },
                  },
                },
              },
            },
          },
          "401": errorResponse("Not signed in"),
        },
      },
    },
    "/api/v1/notifications/read": {
      patch: {
        tags: ["Notifications"],
        summary: "Mark notifications read (specific ids, or all)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                oneOf: [
                  {
                    type: "object",
                    required: ["all"],
                    properties: { all: { type: "boolean", enum: [true] } },
                  },
                  {
                    type: "object",
                    required: ["ids"],
                    properties: {
                      ids: {
                        type: "array",
                        items: { type: "string", format: "uuid" },
                        minItems: 1,
                        maxItems: 200,
                      },
                    },
                  },
                ],
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Number marked read",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "object", properties: { updated: { type: "integer" } } },
                  },
                },
              },
            },
          },
          "400": errorResponse("Invalid body"),
          "401": errorResponse("Not signed in"),
        },
      },
    },
  },
} as const;
