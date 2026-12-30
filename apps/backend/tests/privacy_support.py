"""Look for a marker in everything Postgres holds."""

from sqlalchemy import text

from career_forge.db.session import SessionLocal


def stored_in(marker: str, owner: str = "") -> list[str]:
    """Tables with a row that contains the marker, and the owner's id when given."""
    with SessionLocal() as session:
        tables = session.scalars(
            text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"),
        ).all()
        return [
            table
            for table in tables
            if session.scalar(
                text(f'SELECT EXISTS (SELECT 1 FROM "{table}" t '
                     "WHERE t::text LIKE :marker AND t::text LIKE :owner)"),
                {"marker": f"%{marker}%", "owner": f"%{owner}%"},
            )
        ]
