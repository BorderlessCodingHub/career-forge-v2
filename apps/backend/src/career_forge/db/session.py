"""Single DB entry point — engine, session factory, health check."""

from __future__ import annotations

import os
from collections.abc import Callable, Generator
from typing import ParamSpec, TypeVar

from anyio import CancelScope
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from starlette.concurrency import run_in_threadpool

from career_forge.db.base import Base

P = ParamSpec("P")
T = TypeVar("T")

DEFAULT_DATABASE_URL = (
    "postgresql+psycopg://careerforge:careerforge@localhost:5432/careerforge"
)

DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)

# An error message must not carry what a learner wrote.
engine = create_engine(DATABASE_URL, pool_pre_ping=True, hide_parameters=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


async def off_loop(work: Callable[P, T], *args: P.args, **kwargs: P.kwargs) -> T:
    """Do database work in a thread. A wait for a row or a connection must not stop the API.

    It finishes also when the visitor leaves, so what it had to write is written.
    """
    with CancelScope(shield=True):
        return await run_in_threadpool(work, *args, **kwargs)


async def off_loop_then_release(
    db: Session, work: Callable[P, T], *args: P.args, **kwargs: P.kwargs,
) -> T:
    """The same, and give the connection back. Use it before waiting for a model.

    What was not committed is dropped, and rows are read again on their next use.
    """

    def _work() -> T:
        try:
            return work(*args, **kwargs)
        finally:
            db.rollback()

    return await off_loop(_work)


def check_database_connection() -> bool:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


__all__ = [
    "Base",
    "DATABASE_URL",
    "SessionLocal",
    "check_database_connection",
    "engine",
    "get_db",
    "off_loop",
    "off_loop_then_release",
]
