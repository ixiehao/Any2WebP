#!/usr/bin/env python3
"""Synchronize local desktop version fields and published download links."""

import argparse
import json
from pathlib import Path
import re
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
VERSION = r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"
APP_FIELDS = {
    "src-tauri/tauri.conf.json": r'^  "version": "([^"]+)",$',
    "src-tauri/Cargo.toml": r'^\[package\]\nname = "any2webp"\nversion = "([^"]+)"$',
    "src-tauri/Cargo.lock": r'^\[\[package\]\]\nname = "any2webp"\nversion = "([^"]+)"$',
}
DOWNLOADS = "website/releases.mjs"
DOWNLOAD_FIELDS = {
    "mac": r'^export const version = "([^"]+)";$',
    "windows": r'^export const windowsVersion = "([^"]+)";$',
}
READMES = ("README.md", "docs/i18n/README.zh-CN.md", "docs/i18n/README.ja.md")
REPO = "https://github.com/ixiehao/Any2WebP"


def version_arg(value):
    if not re.fullmatch(VERSION, value):
        raise argparse.ArgumentTypeError("Version must have the form X.Y.Z.")
    return value


def single_match(text, pattern, path):
    matches = list(re.finditer(pattern, text, re.MULTILINE))
    if len(matches) != 1:
        raise ValueError(f"{path}: expected exactly one match for {pattern}")
    return matches[0]


def read_version(text, pattern, path):
    value = single_match(text, pattern, path).group(1)
    if not re.fullmatch(VERSION, value):
        raise ValueError(f"{path}: invalid version {value!r}")
    return value


def replace_version(text, pattern, path, version):
    match = single_match(text, pattern, path)
    start, end = match.span(1)
    return text[:start] + version + text[end:]


def sync_readme(text, path, version):
    for arch in ("AppleSilicon", "Intel"):
        prefix = f"{REPO}/releases/download/"
        pattern = re.escape(prefix) + rf'[^/\s)]+/Any2WebP-[^/\s)]+-Mac-{arch}-Notarized\.dmg(?=\))'
        match = single_match(text, pattern, path)
        url = f"{prefix}v{version}/Any2WebP-{version}-Mac-{arch}-Notarized.dmg"
        text = text[:match.start()] + url + text[match.end():]
    return text


def write_file(path, contents):
    # Keep each file intact if interrupted; rerunning the command repairs version drift.
    temp = tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False)
    staged = Path(temp.name)
    try:
        with temp:
            temp.write(contents)
        staged.chmod(path.stat().st_mode)
        staged.replace(path)
    finally:
        staged.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check", help="Verify app version fields and existing public download links.")
    app = commands.add_parser("app", help="Update desktop build version only.")
    app.add_argument("version", type=version_arg)
    downloads = commands.add_parser("downloads", help="Update local public-download references only.")
    downloads.add_argument("--mac", type=version_arg)
    downloads.add_argument("--windows", type=version_arg)
    args = parser.parse_args()
    if args.command == "downloads" and not (args.mac or args.windows):
        downloads.error("Specify --mac VERSION and/or --windows VERSION.")

    paths = [*APP_FIELDS, DOWNLOADS, *READMES]
    files = {path: (ROOT / path).read_text(encoding="utf-8") for path in paths}
    updated = files.copy()
    app_versions = {path: read_version(files[path], pattern, path) for path, pattern in APP_FIELDS.items()}
    public = {platform: read_version(files[DOWNLOADS], pattern, DOWNLOADS)
              for platform, pattern in DOWNLOAD_FIELDS.items()}
    if json.loads(files["src-tauri/tauri.conf.json"])["version"] != app_versions["src-tauri/tauri.conf.json"]:
        raise ValueError("Tauri version field is ambiguous.")

    if args.command == "app":
        for path, pattern in APP_FIELDS.items():
            updated[path] = replace_version(files[path], pattern, path, args.version)
        app_versions = dict.fromkeys(APP_FIELDS, args.version)
    if args.command == "downloads":
        for platform, pattern in DOWNLOAD_FIELDS.items():
            value = getattr(args, platform)
            if value is not None:
                updated[DOWNLOADS] = replace_version(updated[DOWNLOADS], pattern, DOWNLOADS, value)
                public[platform] = value
        if args.mac:
            for path in READMES:
                updated[path] = sync_readme(files[path], path, args.mac)

    if len(set(app_versions.values())) != 1:
        raise ValueError("Desktop version mismatch: " + ", ".join(f"{path}={value}" for path, value in app_versions.items()))
    for path in READMES:
        if sync_readme(updated[path], path, public["mac"]) != updated[path]:
            raise ValueError(f"{path}: Mac download links do not match website release {public['mac']}.")

    for path, contents in updated.items():
        if contents != files[path]:
            write_file(ROOT / path, contents)
            print(f"Updated {path}")
    print(f"Desktop {next(iter(app_versions.values()))}; Mac downloads {public['mac']}; Windows preview {public['windows']}.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError) as error:
        sys.exit(str(error))
