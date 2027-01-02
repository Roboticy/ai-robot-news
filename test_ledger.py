import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import ledger

STORY = {"id": "s1", "d": "2026-12-30", "kind": "robot", "cos": ["acme"], "url": "https://example.com/a", "src": "Outlet",
         "title": {"en": "Acme raises $50 million"}, "sum": {"en": "Acme raised $50 million on December 29 to build 200 robots.", "zh": "Acme 于 12 月 29 日融资 5000 万美元，将制造 200 台机器人。"}}
GOOD = {"story": "s1", "d": "2026-12-29", "kind": "fund", "cos": ["acme"], "amount_cur": "USD", "amount_bn": 0.05,
        "text_zh": "Acme 融资 5000 万美元", "text_en": "Acme Raised $50 million", "text_ja": "Acme 5000万ドルを調達"}


class LedgerTests(unittest.TestCase):
    def test_published_ledger_is_valid(self):
        companies, events, taxonomy = ledger.check()
        self.assertTrue(all(c["group"] in taxonomy["groups"] and all(c["name"].get(lang) for lang in ledger.LANGS) for c in companies))
        logos = Path(__file__).parent / "hub/assets/logos"
        self.assertEqual([], [c["id"] for c in companies if c.get("logo") and not (logos / c["logo"]).exists()])
        self.assertEqual(set(), {p.name for p in logos.iterdir()} - {c.get("logo") for c in companies})
        self.assertAlmostEqual(0, sum(share for _, share in taxonomy["shares"]["rows"]) // 101)

    def test_common_words_are_not_companies(self):
        patterns = {c["id"]: ledger.pattern(c) for c in ledger.load("companies.json")}
        self.assertEqual([], ledger.mentioned("A humanoid robot moved a metal figure at the foundation", patterns))
        self.assertEqual(["figure"], ledger.mentioned("Figure AI opens a plant", patterns))
        self.assertEqual(["agibot", "unitree"], ledger.mentioned("智元与宇树发布新机器人", patterns))


class ExtractionTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        base = Path(folder.name)
        rows = [{"id": key, "name": dict.fromkeys(ledger.LANGS, key.title()), "group": "robot", "cc": "US"} for key in ("acme", "bolt")]
        for name, value in (("companies.json", rows), ("events.json", []), ("auto_events.json", []), ("taxonomy.json", ledger.load("taxonomy.json"))):
            (base / name).write_text(json.dumps(value), encoding="utf-8")
        patch = mock.patch.object(ledger, "BASE", base)
        patch.start()
        self.addCleanup(patch.stop)

    def add(self, *changes, story=STORY):
        return ledger.extend([story], ask=lambda _: [{**GOOD, **change} for change in changes])

    def test_supported_event_is_added_once_and_labelled(self):
        self.assertEqual(1, self.add({}, {}))
        [event] = ledger.load("auto_events.json")
        self.assertTrue(event["auto"])
        self.assertEqual("https://example.com/a", event["url"])
        again = dict(STORY, id="s1", url="https://example.com/other-outlet")
        self.assertEqual(0, self.add({}, story=again))

    def test_unsupported_answers_are_rejected(self):
        for change in ({"text_en": "Acme raised $80 million"}, {"text_en": "Another firm raised $50 million", "text_zh": "另一家公司融资 5000 万美元", "text_ja": "別の会社が5000万ドルを調達"}, {"text_zh": "融资 9000 万美元"}, {"kind": "deal"}, {"cos": ["ghost"]}, {"cos": ["bolt"]}, {"kind": "rumour"},
                       {"d": "2027-03-01"}, {"d": "2025-01-01"}, {"d": "yesterday"}, {"story": "zz"}, {"kind": "supply"}, {"text_ja": "raised money"},
                       {"amount_bn": 50}, {"amount_bn": 0.5}, {"kind": "deploy", "count": 900}, {"text_ja": "8000万ドルを調達"}):
            self.assertEqual(0, self.add(change), change)

    def test_roundups_are_not_new_events(self):
        self.assertEqual(0, self.add({}, story=dict(STORY, title={"en": "Acme and others: year in review"})))
        self.assertEqual(1, self.add({}))
        later = dict(STORY, id="s1", url="https://example.com/later", d="2027-03-20")
        self.assertEqual(0, self.add({"d": "2027-03-19"}, story=later))

    def test_outage_or_nonsense_never_raises(self):
        self.assertEqual(0, ledger.extend([STORY], ask=mock.Mock(side_effect=TimeoutError("down"))))
        self.assertEqual(0, ledger.extend([STORY], ask=lambda _: {"error": "no"}))
        self.assertEqual(0, ledger.extend([STORY], ask=lambda _: [None, "x", {}]))
        self.assertEqual(0, ledger.extend([STORY]))


if __name__ == "__main__":
    unittest.main()
