"""Offline erasure of one reviewed, already confirmed learner request."""

from argparse import ArgumentParser
from datetime import datetime
from uuid import UUID

from career_forge.db.session import SessionLocal
from career_forge.services.account_erasure import complete_request


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--user-id", type=UUID, required=True)
    parser.add_argument("--requested-at", type=datetime.fromisoformat, required=True)
    parser.add_argument(
        "--commit-reviewed-request", action="store_true",
        help="Irreversible. Use only after retention review and stopping all writers.",
    )
    args = parser.parse_args()
    if not args.commit_reviewed_request:
        parser.error("No change made. This operation requires an explicit reviewed request.")
    with SessionLocal.begin() as db:
        completed = complete_request(db, args.user_id, args.requested_at)
    print("Learner data erased on", completed.isoformat())


if __name__ == "__main__":
    main()
