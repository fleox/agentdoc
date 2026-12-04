"""Tests of the Hermes Python helpers against a fake agentdoc engine.

    python3 -m unittest discover -s hermes/tests
"""

import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "python"))

import agentdoc  # noqa: E402
import translate_batch  # noqa: E402


def ok(data):
    return {"ok": True, "data": data}


class FakeEngine(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.log = os.path.join(self.dir, "calls.jsonl")
        self.script = os.path.join(self.dir, "script.json")
        os.environ["AGENTDOC_CMD"] = f'"{sys.executable}" "{os.path.join(HERE, "fake_engine.py")}"'
        os.environ["FAKE_LOG"] = self.log
        os.environ["FAKE_SCRIPT"] = self.script

    def answer(self, *pairs):
        with open(self.script, "w", encoding="utf-8") as fh:
            json.dump([[list(p), r] for p, r in pairs], fh)

    def commands(self):
        if not os.path.exists(self.log):
            return []
        with open(self.log, encoding="utf-8") as fh:
            return [json.loads(l) for l in fh if l.strip()]

    def capture(self, fn, argv):
        buf = StringIO()
        with redirect_stdout(buf):
            code = fn(argv)
        return code, json.loads(buf.getvalue())


class WrapperTest(FakeEngine):
    def test_run_returns_data_and_adds_json_and_site(self):
        self.answer((["docs", "list"], ok({"total": 1, "docs": [{"ref": "intro"}]})))
        data = agentdoc.run("docs", "list", site="acme-docs")
        self.assertEqual(data["docs"], [{"ref": "intro"}])
        self.assertEqual(self.commands()[0], ["docs", "list", "--site", "acme-docs", "--json"])

    def test_errors_carry_code_and_hint(self):
        self.answer((["docs", "get"], {"ok": False, "error": {"code": "notFound", "message": "No doc", "hint": "List them"}, "__exit__": 1}))
        with self.assertRaises(agentdoc.AgentdocError) as ctx:
            agentdoc.run("docs", "get", "x", site="acme-docs")
        self.assertEqual((ctx.exception.code, ctx.exception.hint, ctx.exception.exit_code), ("notFound", "List them", 1))

    def test_no_json_output(self):
        self.answer((["status"], {"__raw__": "boom", "__exit__": 1}))
        with self.assertRaises(agentdoc.AgentdocError) as ctx:
            agentdoc.run("status")
        self.assertEqual(ctx.exception.code, "no-output")

    def test_node_missing_is_explained(self):
        del os.environ["AGENTDOC_CMD"]
        path = os.environ.get("PATH", "")
        os.environ["PATH"] = self.dir
        try:
            with self.assertRaises(agentdoc.AgentdocError) as ctx:
                agentdoc.engine_command()
            self.assertEqual(ctx.exception.code, "node-missing")
            self.assertIn("nodejs.org", ctx.exception.hint)
        finally:
            os.environ["PATH"] = path

    def test_pinned_package(self):
        self.assertEqual(agentdoc.PACKAGE, "@fleox-agent-doc/agentdoc")

    def test_needs_confirmation_and_result(self):
        self.assertTrue(agentdoc.needs_confirmation({"needsConfirmation": True, "plan": {}}))
        self.assertFalse(agentdoc.needs_confirmation({"uploaded": 3}))
        self.assertTrue(agentdoc.needs_confirmation({"tool": "publish_site", "result": {"needsConfirmation": True}}))
        self.assertEqual(agentdoc.result({"tool": "get_doc", "result": [1]}), [1])

    def test_interactive_commands(self):
        self.assertTrue(agentdoc._interactive(["credentials", "set", "github:acme"]))
        self.assertFalse(agentdoc._interactive(["credentials", "set", "github:acme", "--from-gh"]))
        self.assertFalse(agentdoc._interactive(["docs", "list"]))

    def test_main_prints_the_cli_object(self):
        self.answer((["lint"], {"ok": True, "data": {"ok": False, "stats": {"errors": 2}}, "__exit__": 1}))
        code, out = self.capture(agentdoc.main, ["lint"])
        self.assertEqual(code, 1)
        self.assertEqual(out["data"]["stats"]["errors"], 2)


class TranslateBatchTest(FakeEngine):
    def test_lists_then_saves_from_a_file(self):
        self.answer(
            (["translate"], ok({"locale": "fr", "pending": 2, "remaining": 1, "items": [{"source": "current:en:intro.md", "title": "Intro", "body": "Hello"}]})),
            (["locales", "save"], ok({"filePath": "i18n/fr/docusaurus-plugin-content-docs/current/intro.md"})),
        )
        code, out = self.capture(translate_batch.main, ["--to", "fr", "--limit", "1", "--site", "acme-docs"])
        self.assertEqual(code, 0)
        self.assertEqual(out["data"]["items"][0]["source"], "current:en:intro.md")
        self.assertEqual(self.commands()[0], ["translate", "--to", "fr", "--limit", "1", "--site", "acme-docs", "--json"])
        body = os.path.join(self.dir, "fr.md")
        with open(body, "w", encoding="utf-8") as fh:
            fh.write("Bonjour")
        code, out = self.capture(translate_batch.main, ["--to", "fr", "--save", "current:en:intro.md", "--title", "Intro FR", "--body-file", body, "--dir", "./docs"])
        self.assertEqual(code, 0)
        self.assertEqual(self.commands()[1], ["locales", "save", "fr", "--source", "current:en:intro.md", "--body", "@" + body, "--dir", "./docs", "--title", "Intro FR", "--json"])

    def test_save_needs_a_body_file(self):
        self.answer()
        code, out = self.capture(translate_batch.main, ["--to", "fr", "--save", "x"])
        self.assertEqual(code, 2)
        self.assertEqual(out["error"]["code"], "usage")
        self.assertEqual(self.commands(), [])


if __name__ == "__main__":
    unittest.main()
