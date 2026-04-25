from sqlmodel import SQLModel, Session, create_engine

from app.config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)


def init_db() -> None:
    from app import models  # noqa: F401  register tables
    SQLModel.metadata.create_all(engine)
    # tiny dev migrations
    with engine.begin() as conn:
        cols = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(splits)").all()]
        if "kind" not in cols:
            conn.exec_driver_sql(
                "ALTER TABLE splits ADD COLUMN kind VARCHAR DEFAULT 'request'"
            )
        for col, ddl in [
            ("category", "ALTER TABLE splits ADD COLUMN category VARCHAR"),
            ("location", "ALTER TABLE splits ADD COLUMN location VARCHAR"),
            ("lat", "ALTER TABLE splits ADD COLUMN lat FLOAT"),
            ("lon", "ALTER TABLE splits ADD COLUMN lon FLOAT"),
        ]:
            if col not in cols:
                conn.exec_driver_sql(ddl)
        scols = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(settings)").all()]
        for col, ddl in [
            ("monthly_social_budget", "ALTER TABLE settings ADD COLUMN monthly_social_budget FLOAT"),
            ("social_categories", "ALTER TABLE settings ADD COLUMN social_categories VARCHAR"),
            ("last_goal_warning_at", "ALTER TABLE settings ADD COLUMN last_goal_warning_at DATETIME"),
            ("last_goal_warning_level", "ALTER TABLE settings ADD COLUMN last_goal_warning_level VARCHAR"),
        ]:
            if col not in scols:
                conn.exec_driver_sql(ddl)


def get_session():
    with Session(engine) as session:
        yield session
