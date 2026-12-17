// Minimal OpenAPI document. Expanded with full schemas in Phase 7.
export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Service Request Management Platform API",
    version: "1.0.0",
    description:
      "REST API for submitting and managing service requests. See docs/ARCHITECTURE.md.",
  },
  servers: [{ url: "/", description: "Same-origin" }],
  paths: {},
} as const;
