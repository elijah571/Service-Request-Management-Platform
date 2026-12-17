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
    category: {
      type: "string",
      enum: ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"],
    },
    priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
    status: {
      type: "string",
      enum: ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED", "CANCELLED"],
    },
    version: { type: "integer" },
    customer: USER_REF_SCHEMA,
    assignee: USER_REF_SCHEMA,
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
        summary: "Register a customer and sign in",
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
          "201": dataResponse("#/components/schemas/User", "Created"),
          "400": errorResponse("Validation error"),
          "409": errorResponse("Email already taken"),
          "429": errorResponse("Rate limited"),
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
            name: "category",
            in: "query",
            schema: {
              type: "string",
              enum: ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"],
            },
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
                required: ["title", "description", "category"],
                properties: {
                  title: { type: "string", maxLength: 150 },
                  description: { type: "string", maxLength: 5000 },
                  category: {
                    type: "string",
                    enum: ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"],
                  },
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
        },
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
                            timeline: {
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
  },
} as const;
