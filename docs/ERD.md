# Entity relationship diagram

This diagram reflects the Prisma data model. PostgreSQL-specific constraints
and indexes are described in [`ARCHITECTURE.md`](./ARCHITECTURE.md#7-data-model).

```mermaid
erDiagram
    USER ||--o{ SERVICE_REQUEST : submits
    USER o|--o{ SERVICE_REQUEST : assigned_to
    REQUEST_CATEGORY ||--o{ SERVICE_REQUEST : classifies
    SERVICE_REQUEST ||--o{ REQUEST_EVENT : records
    USER ||--o{ REQUEST_EVENT : acts
    USER o|--o{ REQUEST_EVENT : from_assignee
    USER o|--o{ REQUEST_EVENT : to_assignee
    USER ||--o{ REFRESH_TOKEN : owns
    REFRESH_TOKEN o|--o| REFRESH_TOKEN : replaced_by
    USER ||--o{ VERIFICATION_CODE : receives
    USER o|--o{ REQUEST_CATEGORY : creates
    USER ||--o{ NOTIFICATION : receives
    SERVICE_REQUEST o|--o{ NOTIFICATION : referenced_by

    USER {
        uuid id PK
        string email UK
        string name
        enum role
        boolean email_verified
        datetime deleted_at
    }
    REQUEST_CATEGORY {
        uuid id PK
        string name UK
        boolean is_active
        uuid created_by_id FK
    }
    SERVICE_REQUEST {
        uuid id PK
        int reference_no UK
        string title
        string description
        uuid category_id FK
        enum priority
        enum status
        uuid customer_id FK
        uuid assignee_id FK
        int version
        datetime created_at
        datetime updated_at
    }
    REQUEST_EVENT {
        uuid id PK
        uuid request_id FK
        uuid actor_id FK
        enum type
        enum from_status
        enum to_status
        uuid from_assignee_id FK
        uuid to_assignee_id FK
        string note
        datetime created_at
    }
    REFRESH_TOKEN {
        uuid id PK
        uuid user_id FK
        uuid family_id
        string token_hash UK
        uuid replaced_by_id FK
        datetime expires_at
        datetime family_expires_at
        datetime revoked_at
    }
    VERIFICATION_CODE {
        uuid id PK
        uuid user_id FK
        enum purpose
        string code_hash
        int attempts
        datetime expires_at
        datetime consumed_at
    }
    NOTIFICATION {
        uuid id PK
        uuid user_id FK
        enum type
        string message
        uuid request_id FK
        datetime read_at
        datetime created_at
    }
```

`request_events` is append-only. A request mutation and its corresponding event
are committed in the same transaction. User/category relationships use
restrictive or nullable deletion behavior where retaining request history is
important. See `server/prisma/schema.prisma` and the migrations for exact
constraints.
