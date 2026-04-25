"""Wipe data tables (keep users + sessions) and seed clean demo data for ilgara.

Run from backend/ with the venv:
    ./.venv/bin/python seed.py
"""
from __future__ import annotations

import json
import random
from datetime import datetime, timedelta

from sqlmodel import Session, delete, select

from app.db import engine, init_db
from app.models import (
    ChatMessage,
    Debt,
    DebtStatus,
    Friend,
    Notification,
    Settings,
    Split,
    User,
)

TARGET_EMAIL = "ilgara@splitq.app"

FRIENDS = [
    ("Sam Kessler", "sam@example.com"),
    ("Jess Tanaka", "jess@example.com"),
    ("Alex Romero", "alex@example.com"),
    ("Mira Patel", "mira@example.com"),
    ("Theo Brandt", "theo@example.com"),
    ("Nora Lindqvist", "nora@example.com"),
]

# (title, total, kind, category, location, lat, lon)
PLACES = [
    ("Café de Klos", 52.3622, 4.8896),
    ("Toki Coffee", 52.3711, 4.8839),
    ("Vondelpark picnic", 52.3580, 4.8686),
    ("Foodhallen", 52.3653, 4.8722),
    ("De Bierfabriek", 52.3702, 4.8923),
    ("Albert Heijn run", 52.3667, 4.8945),
    ("Uber to Schiphol", 52.3105, 4.7683),
    ("Pllek beach bar", 52.4046, 4.8979),
]


def seed():
    init_db()
    with Session(engine) as db:
        user = db.exec(select(User).where(User.email == TARGET_EMAIL)).first()
        if not user:
            raise SystemExit(f"user {TARGET_EMAIL} not found")

        # —— wipe all data tables (keep users + sessions) ——
        db.exec(delete(Notification))
        db.exec(delete(Debt))
        db.exec(delete(Split))
        db.exec(delete(Friend))
        db.exec(delete(ChatMessage))
        db.exec(delete(Settings))
        db.commit()

        # —— settings: budget that puts us at ~70% (warn-ish but ok) ——
        s = Settings(
            user_id=user.id,
            monthly_social_budget=250.0,
            social_categories=json.dumps(
                ["food", "drinks", "fun", "shopping", "transport"]
            ),
        )
        db.add(s)

        # —— friends ——
        friends: list[Friend] = []
        for name, email in FRIENDS:
            f = Friend(owner_id=user.id, name=name, email=email)
            db.add(f)
            friends.append(f)
        db.flush()

        # —— splits + debts spread over last 60 days ——
        random.seed(42)
        now = datetime.utcnow()
        cats = ["food", "drinks", "fun", "shopping", "transport", "groceries", "rent"]

        plan = [
            # (days_ago, friends_idx, total, kind, category, place_idx, paid, title)
            (58, [0, 1], 64.50, "request", "food", 0, True, "Dinner at Café de Klos"),
            (54, [2], 18.00, "request", "drinks", 1, True, "Toki coffees"),
            (49, [0, 1, 3], 92.40, "request", "food", 3, True, "Foodhallen lunch"),
            (44, [4], 12.20, "send", "transport", 6, True, "Split the Uber"),
            (40, [0], 22.00, "request", "drinks", 4, True, "Beers Friday"),
            (36, [1, 3], 41.80, "request", "food", 2, True, "Picnic supplies"),
            (32, [5], 14.00, "request", "drinks", 1, False, "Sat coffee"),
            (28, [2, 4], 58.20, "request", "fun", 7, False, "Pllek hangout"),
            (24, [0, 1], 36.00, "request", "food", 0, False, "Klos dinner round 2"),
            (21, [3], 9.50, "request", "groceries", 5, True, "AH late-night"),
            (17, [4, 5], 48.00, "request", "drinks", 4, False, "Bierfabriek round"),
            (12, [1], 24.00, "request", "shopping", None, False, "Concert tee"),
            (8, [0, 2], 31.20, "request", "food", 3, False, "Foodhallen takeaway"),
            (5, [3, 4], 28.40, "request", "drinks", 1, True, "Toki morning"),
            (3, [0], 19.00, "request", "fun", 7, False, "Pllek sundowner"),
            (1, [5], 7.80, "request", "transport", 6, False, "Tram top-up split"),
        ]

        for days, fidxs, total, kind, cat, place_idx, paid, title in plan:
            ts = now - timedelta(days=days, hours=random.randint(0, 12))
            location, lat, lon = (None, None, None)
            if place_idx is not None:
                location, lat, lon = PLACES[place_idx]
            sp = Split(
                creator_id=user.id,
                title=title,
                total_amount=total,
                kind=kind,
                category=cat,
                location=location,
                lat=lat,
                lon=lon,
                created_at=ts,
            )
            db.add(sp)
            db.flush()

            # split equally among (creator + selected friends)
            n_people = len(fidxs) + 1
            per_head = round(total / n_people, 2)
            for fi in fidxs:
                f = friends[fi]
                d = Debt(
                    split_id=sp.id,
                    creditor_id=user.id,
                    debtor_friend_id=f.id,
                    amount=per_head,
                    reason=title,
                    status=DebtStatus.paid if paid else DebtStatus.open,
                    created_at=ts,
                    settled_at=(ts + timedelta(days=random.randint(1, 3))) if paid else None,
                )
                db.add(d)

        db.commit()
        print(f"seeded for {user.display_name} ({user.email})")
        print(f"  friends: {len(friends)}")
        print(f"  splits:  {len(plan)}")


if __name__ == "__main__":
    seed()
