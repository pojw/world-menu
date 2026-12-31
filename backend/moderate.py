"""Review reported menus, then hide or restore them. Requires the database owner."""

import argparse
import json
import os
from uuid import UUID

import psycopg
from psycopg.rows import dict_row

import hosted


def printable(text):
    # Menu text is untrusted, so keep control characters away from the terminal.
    return "".join(c if c.isprintable() else " " for c in text)


def pending(db):
    """Menus that are hidden or have open reports, most reported first."""
    return db.execute(
        """SELECT m.id,m.name,m.description,m.visibility,p.username author,
        h.menu_id IS NOT NULL hidden,count(r.reporter) reports,
        coalesce(array_agg(r.reason ORDER BY r.created_at)
          FILTER (WHERE r.reporter IS NOT NULL),'{}') reasons
        FROM world_menu.menus m JOIN world_menu.profiles p ON p.id=m.owner
        LEFT JOIN world_menu.hidden_menus h ON h.menu_id=m.id
        LEFT JOIN world_menu.reports r ON r.menu_id=m.id
        WHERE h.menu_id IS NOT NULL OR r.menu_id IS NOT NULL
        GROUP BY m.id,p.username,h.menu_id
        ORDER BY hidden,reports DESC,m.updated_at DESC"""
    ).fetchall()


def hide(db, mid):
    if not db.execute("SELECT 1 FROM world_menu.menus WHERE id=%s", (mid,)).fetchone():
        raise SystemExit("No menu has that ID.")
    db.execute(
        "INSERT INTO world_menu.hidden_menus(menu_id) VALUES (%s) ON CONFLICT DO NOTHING",
        (mid,),
    )


def restore(db, mid):
    """Show a menu again and dismiss its reports."""
    if not db.execute("SELECT 1 FROM world_menu.menus WHERE id=%s", (mid,)).fetchone():
        raise SystemExit("No menu has that ID.")
    db.execute("DELETE FROM world_menu.hidden_menus WHERE menu_id=%s", (mid,))
    db.execute("DELETE FROM world_menu.reports WHERE menu_id=%s", (mid,))


def show(rows):
    if not rows:
        print("No reported or hidden menus.")
    for row in rows:
        state = "HIDDEN" if row["hidden"] else row["visibility"]
        print(f"{row['id']}  {state}  reports: {row['reports']}")
        print(f"  {printable(row['name'])} (by {printable(row['author'])})")
        if row["description"]:
            print(f"  {printable(row['description'])}")
        for reason in row["reasons"]:
            print(f"  - {printable(reason)}")


def connection(local):
    if local:
        data = hosted.ROOT / ".pgdata"
        return f"dbname=postgres user=worldmenu host='{data}'"
    if not hosted.CONFIG.exists():
        raise SystemExit("Run hosted.py configure first, or pass --local.")
    os.environ.update(json.loads(hosted.CONFIG.read_text()))
    hosted.require_api_login()
    return hosted.owner_conninfo()


def main(args=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--local", action="store_true", help="use the local demo database"
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="show reported and hidden menus")
    for name, text in (
        ("hide", "remove a menu from Explore and stop its link"),
        ("restore", "show a menu again and dismiss its reports"),
    ):
        commands.add_parser(name, help=text).add_argument("menu_id", type=UUID)
    options = parser.parse_args(args)
    with psycopg.connect(connection(options.local), row_factory=dict_row) as db:
        if options.command == "list":
            show(pending(db))
        elif options.command == "hide":
            hide(db, options.menu_id)
        else:
            restore(db, options.menu_id)
    if options.command != "list":
        print("Menu hidden." if options.command == "hide" else "Menu restored.")


if __name__ == "__main__":
    try:
        main()
    except psycopg.Error as exc:
        raise SystemExit(
            f"Moderation failed ({type(exc).__name__}). Check the password and that init has run."
        ) from None
