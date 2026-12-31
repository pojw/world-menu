import base64
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import FastAPI, HTTPException, Query, Request
from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict, Field, field_validator

import pricing
from auth import DB, User, delete_account, login
from storage import LOCAL, init

app = FastAPI(title="World Menu API")
Username = Annotated[str, Field(min_length=1, max_length=48)]
Name = Annotated[str, Field(min_length=1, max_length=100)]
Description = Annotated[str, Field(max_length=1000)]
Visibility = Literal["private", "unlisted", "public"]


class Model(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, allow_inf_nan=False
    )

    @field_validator("*", mode="before")
    @classmethod
    def validate_input(cls, v):
        if v is None or (isinstance(v, str) and "\0" in v):
            raise ValueError("Invalid value")
        return v


class Profile(Model):
    preferred_currency: str | None = None
    username: Username | None = None


class Login(Model):
    username: Username


class Item(Model):
    dish_id: str = Field(min_length=1, max_length=128)
    quantity: int = Field(strict=True, ge=1, le=99)


Items = Annotated[list[Item], Field(max_length=500)]


class Cart(Model):
    items: Items


class Merge(Cart):
    merge_id: UUID


class Quote(Cart):
    currency: str


class Menu(Cart):
    name: Name
    description: Description = ""
    visibility: Visibility = "private"
    is_anonymous: bool = False


class Report(Model):
    reason: Annotated[str, Field(min_length=1, max_length=500)]


class PatchMenu(Model):
    name: Name | None = None
    description: Description | None = None
    visibility: Visibility | None = None
    is_anonymous: bool | None = None
    items: Items | None = None


def quantities(items):
    amounts = {i.dish_id: i.quantity for i in items}
    if len(amounts) != len(items):
        raise HTTPException(422, "Combine duplicate dishes")
    return amounts


def validate(db, items):
    ids = list(quantities(items))
    count = db.execute(
        "SELECT count(*) n FROM dishes WHERE id=ANY(%s)", (ids,)
    ).fetchone()["n"]
    if count != len(ids):
        raise HTTPException(422, "Unknown dish")


def currency(code):
    if code not in pricing.CURRENCIES:
        raise HTTPException(422, "Unsupported currency")
    return code


if LOCAL:

    @app.post("/api/dev/login")
    def dev_login(data: Login, request: Request, db: DB):
        return login(db, request, data.username)


@app.get("/api/catalog")
def catalog(db: DB, country: str | None = None):
    rows = db.execute(
        """SELECT c.info,jsonb_agg(d.info ORDER BY d.position) dishes
      FROM countries c JOIN dishes d ON d.country_code=c.code
      WHERE (%s::text IS NULL OR c.code=%s) GROUP BY c.code ORDER BY c.position""",
        (country, country),
    ).fetchall()
    return [r["info"] | {"dishes": r["dishes"]} for r in rows]


@app.post("/api/quote")
def quote(data: Quote, db: DB):
    return pricing.quote(db, quantities(data.items), currency(data.currency))


def cart(db, user):
    return db.execute(
        "SELECT dish_id,quantity FROM cart WHERE owner=%s ORDER BY dish_id", (user,)
    ).fetchall()


@app.get("/api/me")
def me(db: DB, user: User):
    row = db.execute(
        "SELECT username,currency AS preferred_currency FROM profiles WHERE id=%s",
        (user,),
    ).fetchone()
    return row | {"items": cart(db, user)}


@app.patch("/api/me")
def update(data: Profile, db: DB, user: User):
    if data.preferred_currency is not None:
        currency(data.preferred_currency)
    db.execute(
        "UPDATE profiles SET username=coalesce(%s,username),currency=coalesce(%s,currency) WHERE id=%s",
        (data.username, data.preferred_currency, user),
    )
    return me(db, user)


@app.delete("/api/me", status_code=204)
def delete(db: DB, user: User):
    delete_account(db, user)


@app.put("/api/cart")
def replace_cart(data: Cart, db: DB, user: User):
    validate(db, data.items)
    db.execute("DELETE FROM cart WHERE owner=%s", (user,))
    db.cursor().executemany(
        "INSERT INTO cart VALUES (%s,%s,%s)",
        [(user, i.dish_id, i.quantity) for i in data.items],
    )
    return {"items": cart(db, user)}


@app.post("/api/cart/merge")
def merge(data: Merge, db: DB, user: User):
    # authenticate locks this account until the merge receipt and cart commit together.
    payload = quantities(data.items)
    previous = db.execute(
        "SELECT * FROM merges WHERE owner=%s AND merge_id=%s", (user, data.merge_id)
    ).fetchone()
    if previous:
        if previous["payload"] != payload:
            raise HTTPException(409, "Merge ID reused with different selections")
        return {"items": previous["result"]}
    validate(db, data.items)
    for row in cart(db, user):
        if payload.get(row["dish_id"], 0) + row["quantity"] > 99:
            raise HTTPException(409, "Combined quantity exceeds 99")
    db.cursor().executemany(
        """INSERT INTO cart VALUES (%s,%s,%s)
      ON CONFLICT(owner,dish_id) DO UPDATE SET quantity=cart.quantity+excluded.quantity""",
        [(user, i.dish_id, i.quantity) for i in data.items],
    )
    result = cart(db, user)
    db.execute(
        "INSERT INTO merges VALUES (%s,%s,%s,%s)",
        (user, data.merge_id, Jsonb(payload), Jsonb(result)),
    )
    return {"items": result}


# Moderators hide menus with moderate.py. Every public read must apply VISIBLE.
VISIBLE = "NOT EXISTS (SELECT 1 FROM hidden_menus h WHERE h.menu_id=m.id)"
SHARED = "m.visibility!='private' AND " + VISIBLE
PUBLIC = "m.visibility='public' AND " + VISIBLE


def fetch_menus(db, condition, params=()):
    # Conditions are static owner or visibility checks supplied by the route.
    return db.execute(
        """SELECT m.id,m.name,m.description,m.visibility,m.is_anonymous,
       CASE WHEN m.is_anonymous THEN NULL ELSE p.username END creator,m.share_token,
       EXISTS (SELECT 1 FROM hidden_menus h WHERE h.menu_id=m.id) hidden,
       jsonb_agg(jsonb_build_object('dish_id',i.dish_id,'quantity',i.quantity) ORDER BY i.dish_id) items
       FROM menus m JOIN menu_items i ON i.menu_id=m.id JOIN profiles p ON p.id=m.owner
       WHERE """
        + condition
        + " GROUP BY m.id,p.username ORDER BY m.updated_at DESC,m.id DESC",
        params,
    ).fetchall()


def require(row):
    if not row:
        raise HTTPException(404, "Menu unavailable")
    return row


def put_items(db, mid, items):
    if not items:
        raise HTTPException(422, "Choose at least one dish")
    validate(db, items)
    db.execute("DELETE FROM menu_items WHERE menu_id=%s", (mid,))
    db.cursor().executemany(
        "INSERT INTO menu_items VALUES (%s,%s,%s)",
        [(mid, i.dish_id, i.quantity) for i in items],
    )


def encode_cursor(row):
    raw = f"{row['updated_at'].isoformat()}|{row['id']}"
    return base64.urlsafe_b64encode(raw.encode()).decode()


def decode_cursor(cursor):
    try:
        raw = base64.b64decode(cursor, altchars=b"-_", validate=True).decode()
        edited, mid = raw.split("|")
        edited = datetime.fromisoformat(edited)
        if edited.tzinfo is None:
            raise ValueError("Missing timezone")
        return edited, UUID(mid)
    except ValueError:
        raise HTTPException(422, "Invalid cursor")


@app.get("/api/explore")
def explore(
    db: DB,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
):
    # Resume after the last menu seen, so new menus do not shift later pages.
    condition, params = PUBLIC, ()
    if cursor is not None:
        condition += " AND (m.updated_at,m.id)<(%s,%s)"
        params = decode_cursor(cursor)
    # One extra row shows whether another page exists.
    page = db.execute(
        f"""SELECT m.id,m.updated_at FROM menus m WHERE {condition}
        ORDER BY m.updated_at DESC,m.id DESC LIMIT %s""",
        (*params, limit + 1),
    ).fetchall()
    more, page = len(page) > limit, page[:limit]
    # Check visibility again in case a menu was withdrawn between the two reads.
    ids = [row["id"] for row in page]
    return {
        "menus": fetch_menus(db, f"m.id=ANY(%s) AND {PUBLIC}", (ids,)),
        "next_cursor": encode_cursor(page[-1]) if more else None,
    }


@app.get("/api/shared/{token}")
def shared(token: UUID, db: DB):
    return require(fetch_menus(db, "m.share_token=%s AND " + SHARED, (token,)))[0]


@app.get("/api/menus")
def mine(db: DB, user: User):
    return fetch_menus(db, "m.owner=%s", (user,))


@app.post("/api/menus")
def create(data: Menu, db: DB, user: User):
    token = None if data.visibility == "private" else uuid4()
    mid = db.execute(
        """INSERT INTO menus(owner,name,description,visibility,is_anonymous,share_token)
       VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
        (user, data.name, data.description, data.visibility, data.is_anonymous, token),
    ).fetchone()["id"]
    put_items(db, mid, data.items)
    return fetch_menus(db, "m.id=%s", (mid,))[0]


@app.patch("/api/menus/{mid}")
def patch(mid: UUID, data: PatchMenu, db: DB, user: User):
    row = require(
        db.execute(
            "SELECT * FROM menus WHERE owner=%s AND id=%s", (user, mid)
        ).fetchone()
    )
    if data.items is not None:
        put_items(db, mid, data.items)
    if data.visibility and data.visibility != row["visibility"]:
        row["share_token"] = None if data.visibility == "private" else uuid4()
    row.update(data.model_dump(exclude_unset=True))
    db.execute(
        """UPDATE menus SET name=%(name)s,description=%(description)s,visibility=%(visibility)s,
       is_anonymous=%(is_anonymous)s,share_token=%(share_token)s,updated_at=now()
       WHERE id=%(id)s AND owner=%(owner)s""",
        row,
    )
    return fetch_menus(db, "m.id=%s", (mid,))[0]


@app.delete("/api/menus/{mid}", status_code=204)
def remove(mid: UUID, db: DB, user: User):
    require(
        db.execute(
            "DELETE FROM menus WHERE owner=%s AND id=%s RETURNING id", (user, mid)
        ).fetchone()
    )


@app.post("/api/menus/{mid}/report", status_code=204)
def report(mid: UUID, data: Report, db: DB, user: User):
    # Hold the row so the menu cannot be deleted before its report is stored.
    row = require(
        db.execute(
            f"SELECT m.owner FROM menus m WHERE m.id=%s AND {SHARED} FOR KEY SHARE",
            (mid,),
        ).fetchone()
    )
    if row["owner"] == user:
        raise HTTPException(422, "You can't report your own menu")
    db.execute(
        "INSERT INTO reports(menu_id,reporter,reason) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING",
        (mid, user, data.reason),
    )


if __name__ == "__main__":
    init()
