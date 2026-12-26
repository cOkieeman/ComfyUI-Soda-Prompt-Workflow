import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import test_workflow as base

nodes = sys.modules["soda_test.suite_nodes"]


class OutputTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.user = root / "user"
        self.output = root / "output"
        self.output.mkdir()
        self.enterContext(patch.object(base.HOST, "get_user_directory", return_value=str(self.user), create=True))
        self.enterContext(patch.object(base.HOST, "get_output_directory", return_value=str(self.output), create=True))

    async def test_manual_edit_with_unevaluated_lazy_links(self):
        node = nodes.SodaPromptOutput()
        self.assertEqual(node.check_lazy_status(True, source_prompt=None, source_record=None), [])
        text, raw = await node.run(None, True, "handwritten", "Krea2", source_record=None,
                                   adapt_to_target=False)
        self.assertEqual(text, "handwritten")
        self.assertEqual(json.loads(raw)["source_record"], {})

    async def test_off_preserves_source_and_validation(self):
        record = {"faithful_prompt": "source", "validation": {"passed": False, "problems": ["review"]}}
        text, raw = await nodes.SodaPromptOutput().run("source", False, "ignored", "Krea2", json.dumps(record), adapt_to_target=False)
        self.assertEqual(text, "source")
        self.assertFalse(json.loads(raw)["validation"]["passed"])

    async def test_edit_keeps_original_and_exports_selected(self):
        source = {"faithful_prompt": "original", "expanded_prompt": "expanded", "selected_prompt": "expanded"}
        text, raw = await nodes.SodaPromptOutput().run("expanded", True, "corrected", "Krea2", json.dumps(source), adapt_to_target=False)
        result = json.loads(raw)
        self.assertEqual(text, "corrected")
        self.assertEqual(result["faithful_prompt"], "original")
        self.assertEqual(result["expanded_prompt"], "expanded")
        status = nodes.SodaSuiteRecord().run(raw, True)["result"][0]
        saved = Path(status.splitlines()[-1])
        self.assertEqual(saved.parent, self.user / "soda_prompt_workflow" / "records")
        self.assertEqual(json.loads((saved / "record.json").read_text(encoding="utf-8")), result)
        self.assertEqual((saved / "selected_prompt.txt").read_text(encoding="utf-8"), "corrected")
        self.assertEqual(list(self.output.iterdir()), [])

    def test_workbench_defaults_archive_only_in_user_directory(self):
        node = nodes.SodaSuiteRecord()
        default = node.INPUT_TYPES()["required"]["save"][1]["default"]
        self.assertIs(default, True)
        for name in ("Soda-Prompt-Workbench.json", "Soda-Prompt-Workbench-本地Qwen反推版.json"):
            with self.subTest(workflow=name):
                workflow = json.loads((base.PACKAGE / "workflows" / name).read_text(encoding="utf-8"))
                archive, = (n for n in workflow["nodes"] if n["type"] == "SodaSuiteRecord")
                self.assertEqual(archive["widgets_values"], [default])
                node.run('{"validation":{"passed":true}}', archive["widgets_values"][0])
                self.assertEqual(list(self.output.iterdir()), [])
        records = self.user / "soda_prompt_workflow" / "records"
        self.assertEqual(len(list(records.glob("*/record.json"))), 2)

    def test_disabled_archive_still_reports_status_without_writing(self):
        status = nodes.SodaSuiteRecord().run('{"validation":{"passed":true}}', False)["result"][0]
        self.assertIn("结构校验通过", status)
        self.assertFalse(self.user.exists())
        self.assertEqual(list(self.output.iterdir()), [])

    def test_archive_rejects_user_directory_inside_output_before_writing(self):
        with patch.object(base.HOST, "get_user_directory", return_value=str(self.output / "user")):
            with self.assertRaisesRegex(ValueError, "output"):
                nodes.SodaSuiteRecord().run("{}", True)
        self.assertEqual(list(self.output.iterdir()), [])

    async def test_empty_edit_does_not_silently_use_original(self):
        with self.assertRaises(ValueError):
            await nodes.SodaPromptOutput().run("source", True, "  ", "Anima")

    async def test_mismatched_record_does_not_claim_source_validation(self):
        source = {"faithful_prompt": "different", "validation": {"passed": True, "tokens": 5}}
        _, raw = await nodes.SodaPromptOutput().run("source", False, "", "Krea2", json.dumps(source), adapt_to_target=False)
        result = json.loads(raw)
        self.assertEqual(result["faithful_prompt"], "source")
        self.assertNotIn("tokens", result["validation"])

    async def test_anima_budget_is_checked_without_truncation(self):
        text = "A woman reads a book under the warm light. " * 200
        output, raw = await nodes.SodaPromptOutput().run(text, False, "", "Anima", adapt_to_target=False)
        self.assertEqual(output, text)
        self.assertFalse(json.loads(raw)["validation"]["passed"])


if __name__ == "__main__":
    unittest.main()
