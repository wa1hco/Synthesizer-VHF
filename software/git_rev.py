# SPDX-License-Identifier: GPL-3.0-or-later
# Inject GIT_REV and GIT_DIRTY so the firmware can print a docs URL
# for the exact commit that was built. Runs from software/, which is
# inside the repository, so git finds the root on its own.
import subprocess
from pathlib import Path

Import("env")

root = Path(env.subst("$PROJECT_DIR"))


def git(*args):
    return subprocess.check_output(
        ["git", *args],
        cwd=root,
        text=True,
        stderr=subprocess.STDOUT,
    ).strip()


try:
    rev = git("rev-parse", "--short", "HEAD")
except subprocess.CalledProcessError as exc:
    raise SystemExit(
        "git_rev.py: could not read git revision from %s: %s" % (root, exc.output)
    )

dirty = bool(git("status", "--porcelain"))

env.Append(
    CPPDEFINES=[
        ("GIT_REV", env.StringifyMacro(rev)),
        ("GIT_DIRTY", "1" if dirty else "0"),
    ]
)
