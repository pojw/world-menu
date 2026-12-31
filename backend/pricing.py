import logging
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

import httpx
from fastapi import HTTPException
from psycopg.types.json import Jsonb

CURRENCIES = {"USD", "GBP", "EUR", "MXN", "RUB", "CNY", "JPY", "KRW", "BRL"}


def fetch():
    targets = sorted(CURRENCIES - {"USD"})
    response = httpx.get(
        "https://api.frankfurter.dev/v2/rates",
        params={"base": "USD", "quotes": ",".join(targets)},
        timeout=4,
    )
    response.raise_for_status()
    quotes = {"USD": "1"}
    dates = []
    for row in response.json():
        value = Decimal(str(row["rate"]))
        if row["base"] != "USD" or not value.is_finite() or value <= 0:
            raise ValueError("unexpected rate")
        quotes[row["quote"]] = str(value)
        dates.append(date.fromisoformat(row["date"]))
    if quotes.keys() != CURRENCIES:
        raise ValueError("missing exchange rate")
    return quotes, min(dates)


def get_rates(db):
    now = datetime.now(timezone.utc)
    monday = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    row = db.execute("SELECT * FROM rates").fetchone()
    if row["fetched_at"] and row["fetched_at"] >= monday:
        return row["quotes"], row["rate_date"], row["rate_date"] < monday.date()
    # Serialize concurrent refreshes. Stale readers needn't wait for the upstream call.
    lock = " SKIP LOCKED" if row["quotes"] else ""
    locked = db.execute("SELECT * FROM rates FOR UPDATE" + lock).fetchone()
    if locked:
        if locked["fetched_at"] and locked["fetched_at"] >= monday:
            return (
                locked["quotes"],
                locked["rate_date"],
                locked["rate_date"] < monday.date(),
            )
        if not locked["attempted_at"] or locked["attempted_at"] < now - timedelta(
            minutes=5
        ):
            db.execute("UPDATE rates SET attempted_at=%s", (now,))
            try:
                quotes, day = fetch()
                if (
                    locked["rate_date"]
                    and day < locked["rate_date"]
                    and locked["fetched_at"]
                ):
                    raise ValueError("older rate")
            except (httpx.HTTPError, ValueError, KeyError, TypeError, InvalidOperation):
                logging.warning("Rate refresh failed, using last known rates")
            else:
                db.execute(
                    "UPDATE rates SET quotes=%s,rate_date=%s,fetched_at=%s",
                    (Jsonb(quotes), day, now),
                )
                return quotes, day, day < monday.date()
    if not row["quotes"]:
        db.commit()  # Keep the cooldown even on a cold cache failure.
        raise HTTPException(503, "Exchange rates temporarily unavailable")
    return row["quotes"], row["rate_date"], True


def amount(value, currency):
    quantum = Decimal("1") if currency in {"JPY", "KRW"} else Decimal("0.01")
    return value.quantize(quantum, rounding=ROUND_HALF_UP)


def quote(db, items, target):
    dishes = db.execute(
        """SELECT d.id, d.country_code code, c.info->>'currency' currency, d.info->>'estimated_price' price
    FROM dishes d JOIN countries c ON c.code=d.country_code
    WHERE d.id=ANY(%s) ORDER BY c.position,d.position""",
        (list(items),),
    ).fetchall()
    if len(items) != len(dishes):
        raise HTTPException(422, "Unknown dish")
    rates, day, stale = get_rates(db)
    groups = {}
    for dish in dishes:
        local = dish["currency"]
        group = groups.setdefault(
            dish["code"], dict(code=dish["code"], currency=local, lines=[])
        )
        qty = items[dish["id"]]
        subtotal = amount(Decimal(dish["price"]) * qty, local)
        converted = amount(
            subtotal * Decimal(rates[target]) / Decimal(rates[local]), target
        )
        group["lines"].append(
            dict(
                dish_id=dish["id"],
                quantity=qty,
                subtotal=str(subtotal),
                converted=str(converted),
            )
        )
    total = amount(Decimal(0), target)
    for group in groups.values():
        group["rate"] = str(Decimal(rates[group["currency"]]) / Decimal(rates[target]))
        for key in ("subtotal", "converted"):
            group[key] = str(sum(Decimal(line[key]) for line in group["lines"]))
        total += Decimal(group["converted"])
    return dict(
        currency=target,
        total=str(total),
        rate_date=day,
        stale=stale,
        groups=list(groups.values()),
    )
