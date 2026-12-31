# World Menu architecture

The user chose the culinary journal, interaction model, persistence boundaries, USD cross-rates and weekly freshness policy. Codex implements and verifies these decisions. The application is one HTTP API with PostgreSQL and a separate responsive client. This keeps the cart transaction in one database while allowing on-demand hosting.

```mermaid
flowchart LR
    B[React journal] -->|guest selection| L[Browser storage]
    B -->|session| S[Supabase Auth]
    B -->|items and currency| A[FastAPI]
    A -->|read dishes and rates| P[(PostgreSQL)]
    A -->|weekly cache miss| F[Frankfurter]
    A -->|itemised estimate| B
```

## Ownership and flow

- React with TypeScript and Tailwind renders the book. React Router owns the country and relative page. Each leaf has one expanded entry. The query cache owns server reads. The shared store exposes guest and account operations through one interface. A country-relative URL remains stable when preceding countries grow.
- The [design system](design-system.md) defines shared CSS and Tailwind tokens. React view transitions animate the outgoing and incoming faces of a leaf. Reduced motion uses immediate navigation. The book keeps selection by logical page across layout changes, and the cart keeps quantity controls mounted while fetching replacement prices for the same dishes.
- The client caches a compact catalogue. Images are bundled WebP files keyed by dish slug for a reproducible local demo. Static hosting or Supabase Storage can serve these files later. Catalogue order determines page order. To add a country with a supported currency, append a country and dishes to catalog.json, add matching artwork and rerun the loader. New currency codes require rate coverage, precision rules and selector updates.
- FastAPI validates payloads and reads prices from PostgreSQL. Countries and dishes use stable keys with read-mostly metadata in JSONB, including venue references. Normalize venues if they acquire independent editing or search. The [schema](../backend/schema.sql) defines relational ownership and uniqueness for profiles, carts, merge receipts and saved menus. The loader upserts current IDs. Removing an entry from the file does not delete a referenced database row.
- Supabase supplies identity for hosted accounts. FastAPI verifies the session and scopes writes to its owner. Keep the world_menu schema outside directly exposed schemas. Demo mode uses a separate loopback-only instance. Never deploy it. Shared links are bearer capabilities. Anonymous publication hides attribution, but a title or description can still identify its author.
- Guest selections use browser storage. On sign-in the client combines them with the saved account items to form a draft. Signed-in edits live in React state across routes. Save cart sends the full selection to the API. A failed request leaves the draft available to retry. Earlier clients may have left pending guest merges. The server records merge IDs so replaying an outstanding request cannot increment quantities twice. Whole-cart replacements from multiple devices have last-writer-wins semantics. Revisit version checks if concurrent editing becomes a requirement.
- [Bill](../frontend/src/features/cart/Bill.tsx) renders estimates in the cart, community menus, shared links and the editor. The editor owns a separate draft and requests quotes as quantities change. Only Save menu submits the draft. Cancelling unmounts it without writing to the cart or saved menu.
- Explore pages by edit time and menu ID instead of by offset, so newly published menus do not shift later pages. The client appends pages on request and drops repeated IDs.
- Public menus appear at once. Signed-in readers can report a menu, and reports alone never remove it. The project owner reviews reports and hides or restores menus with [moderate.py](../backend/moderate.py), which needs the database owner login. Hiding applies to the menu ID, so edits and visibility changes do not undo it, but an author can still publish the same content as a new menu. The API login can record reports but cannot hide or restore. A client can show a hidden menu from its cache until it next refreshes.
- Explore treats public menus as fresh for five minutes in the client query cache. Returning to Explore or to its browser tab revalidates stale results in the background while the cached list stays visible. Refresh fetches on demand, and local menu edits invalidate the list immediately.

## Estimate a meal

For each line multiply local price by quantity, divide by units of local currency per USD, then multiply by target units per USD. Round once per displayed line using Decimal half-up, zero places for JPY and KRW and two for the other supported currencies. Sum displayed lines so the bill reconciles. The displayed rate divides local units per USD by target units per USD using the same snapshot. It stays independent of line rounding. Saved menus never freeze totals.

The first quote after Monday 00:00 UTC refreshes the shared rates row. A PostgreSQL row lock coordinates concurrent refreshes. Record fetch time separately from the oldest provider observation date. A failed refresh retains the previous snapshot with a stale warning and a five-minute cooldown. Without any usable snapshot the API returns 503. Local setup seeds a dated fallback. No scheduler or persistent worker is required. A deployed API must still be reachable when requested.

## Operational boundaries

Local development runs Vite and Uvicorn. A future host must route /api to FastAPI, serve SPA deep links, support outbound HTTPS and connect to PostgreSQL within its connection limits. Keep database credentials and service role server-side. Before hosting, verify real Auth and deletion, reporting and hiding against the hosted database, link handling, database backups and restore, and refresh failure monitoring. Preserve a database backup before schema changes. The bootstrap script does not perform destructive migrations.

## Hosted development

The local hosted-data API uses the Supabase session pooler over verified TLS and a dedicated world_menu_api login. The [role grants and row policies](../backend/hosted_permissions.sql) allow the trusted API to read the catalogue, maintain pricing and manage application records. FastAPI checks ownership per request. The database role has no schema creation or catalogue write access. `hosted.py init` prompts for the owner password, applies the schema, catalogue, grants and policies, and enables this login. The owner password is never stored, and the helper refuses to serve with an owner login. Use an owner for migrations. Never distribute the runtime password. A fresh checkout needs its own credentials.

The bundled [Supabase public CA](https://supabase-downloads.s3.amazonaws.com/prod/ssl/prod-ca-2021.crt) authenticates the pooler. Refresh the CA from Supabase before it expires or if the certificate chain changes. Account deletion uses a separate server-only key. A retry handles a confirmed missing Auth user, but an interrupted deletion without a successful retry may require manual reconciliation.
