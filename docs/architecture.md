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
- The client caches a compact catalogue. Images are bundled WebP files keyed by dish slug for a reproducible local demo. Static hosting or Supabase Storage can serve these files later. Catalogue order determines page order. To add a country with a supported currency, append a country and dishes to catalog.json, add matching artwork and rerun the loader. New currency codes require rate coverage, precision rules and selector updates.
- FastAPI validates payloads and reads prices from PostgreSQL. Countries and dishes use stable keys with read-mostly metadata in JSONB, including venue references. Normalize venues if they acquire independent editing or search. The [schema](../backend/schema.sql) defines relational ownership and uniqueness for profiles, carts, merge receipts and saved menus. The loader upserts current IDs. Removing an entry from the file does not delete a referenced database row.
- Supabase supplies identity for hosted accounts. FastAPI verifies the session and scopes writes to its owner. Keep the world_menu schema outside directly exposed schemas. Demo mode uses a separate loopback-only instance. Never deploy it. Shared links are bearer capabilities. Anonymous publication hides attribution, but a title or description can still identify its author.
- Guest reconciliation persists a UUID and payload before sending. A transaction claims the owner and merge ID, applies quantities and records the result. A retry of that payload cannot increment twice. Load the current profile after replay. Whole-cart replacements from multiple devices have last-writer-wins semantics. Revisit version checks if concurrent editing becomes a requirement.

## Estimate a meal

For each line multiply local price by quantity, divide by units of local currency per USD, then multiply by target units per USD. Round once per displayed line using Decimal half-up, zero places for JPY and KRW and two for the other supported currencies. Sum displayed lines so the bill reconciles. Saved menus never freeze totals.

The first quote after Monday 00:00 UTC refreshes the shared rates row. A PostgreSQL row lock coordinates concurrent refreshes. Record fetch time separately from the oldest provider observation date. A failed refresh retains the previous snapshot with a stale warning and a five-minute cooldown. Without any usable snapshot the API returns 503. Local setup seeds a dated fallback. No scheduler or persistent worker is required. A deployed API must still be reachable when requested.

## Operational boundaries

Local development runs Vite and Uvicorn. A future host must route /api to FastAPI, serve SPA deep links, support outbound HTTPS and connect to PostgreSQL within its connection limits. Keep database credentials and service role server-side. Before hosting, verify real Auth and deletion, public-content moderation, link handling, database backups and restore, and refresh failure monitoring. Preserve a database backup before schema changes. The bootstrap script does not perform destructive migrations.
