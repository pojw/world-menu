import json
import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parent
LOCAL = os.getenv("WORLD_MENU_LOCAL") == "true"


def connect():
    return psycopg.connect(
        os.environ["DATABASE_URL"],
        row_factory=dict_row,
        prepare_threshold=None,
        connect_timeout=5,
    )


def database():
    with connect() as db:
        db.execute("SET LOCAL search_path TO world_menu")
        yield db


def init(countries=None):
    if countries is None:
        countries = json.loads((ROOT.parent / "catalog.json").read_text())
    with connect() as db:
        db.execute((ROOT / "schema.sql").read_text())
        for i, country in enumerate(countries):
            info = {k: v for k, v in country.items() if k != "dishes"}
            db.execute(
                """INSERT INTO countries VALUES (%s,%s,%s)
            ON CONFLICT(code) DO UPDATE SET info=excluded.info, position=excluded.position""",
                (country["code"], i, Jsonb(info)),
            )
            for j, dish in enumerate(country["dishes"]):
                db.execute(
                    """INSERT INTO dishes VALUES (%s,%s,%s,%s)
                ON CONFLICT(id) DO UPDATE SET info=excluded.info, position=excluded.position,
                country_code=excluded.country_code""",
                    (dish["id"], country["code"], j, Jsonb(dish)),
                )
        # Dated Frankfurter snapshot for offline local demonstrations only.
        if LOCAL:
            db.execute("""CREATE TABLE IF NOT EXISTS dev_users (
        username text PRIMARY KEY, id uuid UNIQUE REFERENCES profiles ON DELETE CASCADE,
        token uuid UNIQUE NOT NULL DEFAULT gen_random_uuid())""")
            db.execute(
                """UPDATE rates SET rate_date='2026-12-30',quotes=%s WHERE quotes IS NULL""",
                (
                    Jsonb(
                        dict(
                            USD="1",
                            BRL="5.6758",
                            CNY="6.6689",
                            EUR="0.93913",
                            GBP="0.78404",
                            JPY="162.68",
                            KRW="1333.25",
                            MXN="19.9122",
                            RUB="82.33",
                        )
                    ),
                ),
            )
