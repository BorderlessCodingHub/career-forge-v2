"""Offline erasure of one reviewed, already confirmed learner request.

Run with --list to see the requests that wait. Nothing changes.
"""

from argparse import ArgumentParser
from datetime import datetime
from uuid import UUID

from career_forge.db.session import SessionLocal
from career_forge.services.account_erasure import complete_request, waiting_requests


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--list", action="store_true", help="Show the requests that wait")
    parser.add_argument("--user-id", type=UUID)
    parser.add_argument("--requested-at", type=datetime.fromisoformat)
    parser.add_argument(
        "--commit-reviewed-request", action="store_true",
        help="Irreversible. Use only after retention review and stopping all writers.",
    )
    args = parser.parse_args()
    if args.list:
        with SessionLocal() as db:
            waiting = waiting_requests(db)
        for user_id, requested_at in waiting:
            print(f"--user-id {user_id} --requested-at {requested_at.isoformat()}")
        print(len(waiting), "waiting")
        return
    if not args.user_id or not args.requested_at:
        parser.error("--user-id and --requested-at are required. Use --list to find them.")
    if not args.commit_reviewed_request:
        parser.error("No change made. This operation requires an explicit reviewed request.")
    with SessionLocal.begin() as db:
        completed = complete_request(db, args.user_id, args.requested_at)
    print("Learner data erased on", completed.isoformat())


if __name__ == "__main__":
    main()
