---
trigger: model_decision
description: Conventions for FisioCare PostgreSQL schema, Supabase Auth, Row-Level Security (RLS), RPC transactions, Realtime subscriptions, and decoupled Angular repository adapters.
---

# Supabase & PostgreSQL Backend Rules (FisioCare)

Before writing any SQL, migration, RLS policy, or Supabase client code, load and follow the installed `supabase` and `supabase-postgres-best-practices` skills.

## 1. Portability & Decoupling (No Vendor Lock-In)
- Write **standard PostgreSQL** (tables, foreign keys, constraints, PL/pgSQL functions, triggers) so the database can be migrated via `pg_dump` to self-hosted PostgreSQL or NestJS without rewriting business logic.
- Isolate all `@supabase/supabase-js` usage inside `src/app/core/repositories/supabase/` adapters implementing domain repository interfaces.
- Map `snake_case` SQL columns to `camelCase` TypeScript models inside the repository layer.

## 2. Schema, Integrity & Concurrency
- **Schedule Conflicts:** Enforce therapist + date + time slot uniqueness at the database level (partial unique index excluding `status = 'Cancelada'`) in addition to UI validation.
- **Atomic Transactions (RPCs):** Package session deductions (`Completada` / `No asistió`), package purchases in Cashier, and station finalizations must run inside PostgreSQL `SECURITY DEFINER` RPC functions with row-level locking (`FOR UPDATE`) to prevent race conditions or negative session balances.
- **Clinical History Integrity:** Treat `session_evolutions` as append-only clinical records (`created_by`, `created_at`). Never hard-delete clinical evolutions or payment records.

## 3. Security & Row-Level Security (RLS)
- Enable RLS on **every** table in the `public` schema.
- Enforce role-based access (`admin`, `fisioterapeuta`, `recepcion`) via helper functions reading JWT/profile claims:
  - `recepcion` and `admin`: full access to `appointments`, `patients`, and `payments`.
  - `fisioterapeuta`: read/write `clinical_assessments`, `session_evolutions`, and `stations`; read-only on `patients` and `appointments`; no write access to `payments` or `exchange_rates`.
- Never expose `service_role` keys in Angular environment files (`environment.ts` must only hold the public URL and `anon` / `publishable` key).

## 4. Realtime Sync
- Use Supabase Realtime (`postgres_changes`) only on `appointments` and `stations` so Reception and Physiotherapists stay synchronized across devices without polling.
- Unsubscribe cleanly from Realtime channels using Angular `DestroyRef`.
