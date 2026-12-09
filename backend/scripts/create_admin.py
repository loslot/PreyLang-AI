"""Create an Admin account (DB role MANAGER). The only way to make an admin.

Run from backend/:   python -m scripts.create_admin
It asks for the email, name and password (typed twice, not shown). There is no default password.
"""

import getpass
import re
import sys

from app.database import SessionLocal, init_db
from app.models import ROLE_MANAGER, User
from app.security import MIN_PASSWORD_LEN, hash_password, normalize_email

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


def ask_password() -> str:
    while True:
        pw = getpass.getpass(f"Password (at least {MIN_PASSWORD_LEN} characters): ")
        if len(pw) < MIN_PASSWORD_LEN:
            print(f"Too short. Use at least {MIN_PASSWORD_LEN} characters.")
            continue
        if getpass.getpass("Type the password again: ") != pw:
            print("The two passwords are different. Try again.")
            continue
        return pw


def main() -> int:
    if not sys.stdin.isatty():
        print("Run this in a terminal: it must ask you for the password.", file=sys.stderr)
        return 1
    init_db()
    email = normalize_email(input("Admin email: "))
    if not EMAIL_RE.match(email):
        print("That is not a valid email.", file=sys.stderr)
        return 1
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).first()
        if user is not None:
            if user.role == ROLE_MANAGER:
                print("This email is already an admin. To set a new password use: python -m scripts.reset_link")
                return 1
            if input(f"{email} is a User account. Make it an Admin? [y/N] ").strip().lower() != "y":
                print("Nothing changed.")
                return 1
            user.role = ROLE_MANAGER
            user.password_hash = hash_password(ask_password())
            user.is_blocked = False
        else:
            name = " ".join(input("Name: ").split()) or email.split("@")[0]
            user = User(email=email, name=name[:100], password_hash=hash_password(ask_password()),
                        role=ROLE_MANAGER, onboarded=True)
            db.add(user)
        db.commit()
        print(f"Admin ready: {email}. Log in at /login.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
