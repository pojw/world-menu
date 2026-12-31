# World Menu HTTP contract

All routes below are relative to `/api`. Vite proxies these to 127.0.0.1 on port 8791. See the running [OpenAPI interface](http://127.0.0.1:8791/docs) for request schemas. Send JSON and use `Authorization: Bearer <access_token>` on signed-in routes. The server verifies Supabase access tokens and derives ownership from the subject. The local demo alone accepts `POST /dev/login` with a username and returns an access token.

## Public reads and estimates

| Method | Path | Behaviour |
|---|---|---|
| GET | `/catalog` | Ordered array of countries with dishes. Filter with `?country=JP`. Unknown codes return an empty array. |
| POST | `/quote` | Price a selection in the requested currency using current catalogue values. This can refresh the shared rates cache. |
| GET | `/explore` | One page of public menus ordered by most recent edit, as `menus` and `next_cursor`. Set the page size with `?limit=` from 1 through 50, default 20. |
| GET | `/shared/{token}` | One public or unlisted menu by active share token. Hidden menus return 404. |

To read the next Explore page, send `next_cursor` back unchanged as `?cursor=`. A null `next_cursor` marks the last page. An invalid cursor or limit returns 422. A menu edited while a client is paging moves to the top, so clients should drop repeated IDs.

Country records have code, name, currency and dishes. Each dish has a stable slug ID, name, native_name, description, cultural_significance, estimated_price and restaurants. Each restaurant has a name, city and map URL. Resolve artwork at `/images/{id}.webp`. See [the catalogue](../catalog.json) for actual records.

An item contains a dish_id and integer quantity from 1 through 99. Send each ID only once, with at most 500 items. The server rejects unknown fields including client-supplied prices. Supported codes are USD, GBP, EUR, MXN, RUB, CNY, JPY, KRW and BRL.

### Reproduce a local estimate

```sh
curl -fsS http://127.0.0.1:8791/api/quote \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"dish_id":"gyoza","quantity":2}],"currency":"JPY"}'
```

Example with a dated reference rate. The date and freshness depend on the database.

```json
{
  "currency": "JPY",
  "total": "900",
  "rate_date": "2026-12-30",
  "stale": false,
  "groups": [{
    "code": "JP",
    "currency": "JPY",
    "rate": "1",
    "lines": [{"dish_id":"gyoza","quantity":2,"subtotal":"900","converted":"900"}],
    "subtotal": "900",
    "converted": "900"
  }]
}
```

Quote amounts are decimal strings. Each group’s `rate` gives local currency units per one requested currency unit, calculated before line rounding. Each subtotal is local and each converted value uses the requested currency. The first quote in a UTC week can fetch rates. Display stale results with a warning.

## Signed-in operations

| Method | Path | Behaviour |
|---|---|---|
| GET | `/me` | Return username, preferred_currency and items |
| PATCH | `/me` | Update username or preferred_currency and return current profile |
| DELETE | `/me` | Delete account and associated data, returning 204 |
| PUT | `/cart` | Save cart replaces the private selection with the full draft, including an empty array. Returns items. |
| POST | `/cart/merge` | Submit merge_id (UUID) and items. Returns items at time of merge. |
| GET | `/menus` | List owned menus |
| POST | `/menus` | Create from name and nonempty items with optional description, visibility and is_anonymous. Return the menu. |
| PATCH | `/menus/{id}` | Update supplied fields and return the menu. Replacing items requires a nonempty array. |
| DELETE | `/menus/{id}` | Remove an owned menu and its link, returning 204 |
| POST | `/menus/{id}/report` | Report another account's public or unlisted menu with a reason of 1 to 500 characters, returning 204. Only the first open report from an account counts. |

Normal cart edits are client-side. On Save cart, send the full draft to `PUT /cart`. Quotes and named menus can use the current draft independently. For legacy merge requests, keep the merge UUID and payload together for uncertain retries. The backend adds quantities once per account and merge ID. Replays return the original result. Reload `/me` for current state. On a lost response across sign-out, the first account retains its pending operation. New guest selections enter the signed-in draft when the user signs in.

A menu includes id, name, description, visibility, is_anonymous, creator, items, share_token and hidden. Hidden is true when a moderator has withdrawn the menu, which only its owner can still read. Creator is null for anonymous publication. Public responses omit account IDs. Visibility defaults to private with a null token. Each visibility change rotates the token for public or unlisted access, or revokes it when made private. Only the owner can mutate the menu.

## Failures

Read the FastAPI `detail` string or validation array. Handle 401 by reauthenticating. A missing or inaccessible menu returns 404. A conflicting merge ID or combined quantity above 99 returns 409. Invalid input returns 422. A failed rate refresh without any snapshot returns 503. Keep cart selections intact when estimates are unavailable.
