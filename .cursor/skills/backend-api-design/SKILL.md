---
name: backend-api-design
description: Designs and implements production-grade REST APIs with Express, TypeScript, Prisma 7, and MySQL. Use when building or refactoring routes, services, database access, validation, errors, auth, or API contracts for blog-api or similar backends. Aligns layering and clarity with blog-ui project conventions while targeting Node server patterns.
---

# Backend API design (blog-api)

This skill guides **intentional API design** for the blog stack: **Express**, **TypeScript**, **Prisma 7**, **MySQL** — mirroring the **clear boundaries and consistency** mindset from blog-ui, applied to servers.

## Design thinking (before coding)

- **Purpose**: Which resources and actions? Who calls (blog-ui, mobile, admin)?
- **Contracts**: Request/response shapes stable and versioned when breaking changes appear; document status codes and error shape.
- **Boundaries**: Router → validation → controller (thin) → service → Prisma. No business rules hidden in middleware except cross-cutting concerns.
- **Data**: Align entities with domain docs (users, posts, tags, comments, etc.); prefer UTC timestamps in DB and explicit timezone policy in API docs.

## Express + structure

- Register routes in modules; use `Router()` per domain (`users`, `posts`).
- Centralize error handling: async errors reach an error middleware; never rely on unhandled promise on route handlers.
- Validate **before** service: body/query/params schema (e.g. Zod) → typed DTOs.

## Prisma 7 + MySQL

- Single Prisma Client instance per process; disconnect on graceful shutdown in production.
- Use `select`/`include` to minimize columns and relations loaded.
- Use transactions when multiple writes must succeed or fail together.
- Migrations are source of truth; keep `schema.prisma` readable with `@@map`/`@map` when DB uses `snake_case`.

## Security and operations

- Secrets only via environment; validate env at startup.
- CORS, Helmet, rate limits on sensitive endpoints; never return internal errors verbatim in production.
- Structured logging (level, message, request id); no PII/passwords in logs.

## Quality bar

- **Readable**: small functions, names that match domain language from `docs/database.md` and blog-ui.
- **Testable**: services accept dependencies or use pure functions where possible; integration tests for critical routes with a test DB.

**IMPORTANT**: Match complexity to need — a minimal CRUD endpoint stays thin; complex flows (publish, clap, threaded comments) deserve explicit state rules and transactions.
