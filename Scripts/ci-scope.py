#!/usr/bin/env python3
"""Select a conservative desktop CI scope and validate the required result."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
LIGHT_FILES = {
    "README.md", "docs/i18n/README.zh-CN.md", "docs/i18n/README.ja.md",
    "docs/DEVELOPMENT.md", "docs/RELEASING.md",
}
LIGHT_PREFIXES = ("website/", "docs/promotion/")
SHA = re.compile(r"[0-9a-f]{40}")


def path_scope(paths):
    if paths and all(path in LIGHT_FILES or path.startswith(LIGHT_PREFIXES) for path in paths):
        return "light"
    return "full"


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], stderr=subprocess.PIPE)


def select_scope(event_name, payload, head, root=ROOT):
    if event_name not in ("push", "pull_request"):
        return "full", "Manual or unrecognized event."
    try:
        if event_name == "push":
            if payload["ref"] != "refs/heads/main" or payload["after"] != head:
                return "full", "Push ref or resulting SHA is uncertain."
            base = payload["before"]
        else:
            base = payload["pull_request"]["base"]["sha"]

        if not all(isinstance(sha, str) and SHA.fullmatch(sha) and sha != "0" * 40
                   for sha in (base, head)):
            return "full", "Missing or invalid comparison SHA."
        if git(root, "rev-parse", "HEAD").decode().strip() != head:
            return "full", "Checked-out commit does not match the event."
        git(root, "merge-base", "--is-ancestor", base, head)
        # Treat both paths of a rename as changes, including removals from desktop inputs.
        changed = git(root, "diff", "--no-ext-diff", "--no-textconv",
                      "--no-renames", "--name-only", "-z", base, head, "--")
        paths = [os.fsdecode(path) for path in changed.split(b"\0") if path]
    except (KeyError, TypeError, OSError, subprocess.CalledProcessError, UnicodeError):
        return "full", "Cannot prove the complete change set."

    mode = path_scope(paths)
    return mode, f"{len(paths)} changed paths; selected {mode} verification."


def required_passes(mode, classify_result, desktop_result):
    return classify_result == "success" and (
        (mode == "light" and desktop_result == "skipped")
        or (mode == "full" and desktop_result == "success")
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    select = commands.add_parser("select", help="Print the scope for the checked-out GitHub commit.")
    select.add_argument("--event", default=os.environ.get("GITHUB_EVENT_NAME", ""))
    select.add_argument("--event-path", type=Path, default=os.environ.get("GITHUB_EVENT_PATH"))
    select.add_argument("--sha", default=os.environ.get("GITHUB_SHA", ""))
    gate = commands.add_parser("gate", help="Require successful metadata and applicable desktop checks.")
    gate.add_argument("--mode", required=True)
    gate.add_argument("--classify", required=True)
    gate.add_argument("--desktop", required=True)
    args = parser.parse_args()

    if args.command == "select":
        payload = {}
        if args.event_path:
            try:
                payload = json.loads(args.event_path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                pass
        mode, reason = select_scope(args.event, payload, args.sha)
        print(reason, file=sys.stderr)
        print(mode)
        return 0

    print(f"Scope: {args.mode}; maintenance: {args.classify}; desktop: {args.desktop}")
    if not required_passes(args.mode, args.classify, args.desktop):
        print("Required verification did not complete successfully.", file=sys.stderr)
        return 1
    if args.mode == "light":
        print("Verified website/documentation-only change. Desktop verification was not applicable.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
