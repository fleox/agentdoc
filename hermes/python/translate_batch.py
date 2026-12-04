#!/usr/bin/env python3
"""Get the next batch of docs to translate, or save one translation.

    python3 translate_batch.py --to fr [--limit 5] [--only-stale] [--site acme-docs | --dir ./docs]
    python3 translate_batch.py --to fr --save <source> --title "Titre" --body-file fr.md [--site …]

The first form prints the `translate` work list (items with source, title,
frontMatter, body; `remaining`). The second saves one translated body (a
file, never inline text) with `locales save`. Each run prints one JSON
object: {"ok": true, "data": …} or {"ok": false, "error": …}.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from agentdoc import AgentdocError, run  # noqa: E402


def main(argv):
    p = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    p.add_argument("--to", required=True, help="Target locale code.")
    p.add_argument("--site")
    p.add_argument("--dir")
    p.add_argument("--version")
    p.add_argument("--limit", type=int, default=5)
    p.add_argument("--only-stale", action="store_true")
    p.add_argument("--save", metavar="SOURCE", help="Save the translation of this source doc.")
    p.add_argument("--title")
    p.add_argument("--body-file")
    a = p.parse_args(argv)
    where = []
    if a.dir:
        where += ["--dir", a.dir]
    if a.version:
        where += ["--version", a.version]
    try:
        if a.save:
            if not a.body_file or not os.path.exists(a.body_file):
                raise AgentdocError("usage", "--save needs --body-file <existing file>.", "Write the translated Markdown body to a file first.", 2)
            args = ["locales", "save", a.to, "--source", a.save, "--body", "@" + a.body_file] + where
            if a.title:
                args += ["--title", a.title]
            data = run(*args, site=a.site)
        else:
            args = ["translate", "--to", a.to, "--limit", str(a.limit)] + where
            if a.only_stale:
                args.append("--only-stale")
            data = run(*args, site=a.site)
    except AgentdocError as err:
        print(json.dumps(err.as_json(), indent=2, ensure_ascii=False))
        return err.exit_code or 1
    print(json.dumps({"ok": True, "data": data}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
