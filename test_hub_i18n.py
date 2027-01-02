import json
import unittest
from pathlib import Path

from tools import localize

ROOT = Path(__file__).parent
SCRIPTS = ("core.js", "pages.js", "ledger.js")


def calls(source):
    """Yield (text, argument count) of every t(...) call, including calls nested in templates."""
    def skip(i, mark):  # past a quoted string or template
        while source[i] != mark:
            if source[i] == "\\":
                i += 1
            elif mark == "`" and source.startswith("${", i):
                i = walk(i + 2, "}")[0]
            i += 1
        return i

    def walk(i, end):  # to the closing bracket; returns position and top-level commas
        commas = 0
        while source[i] != end:
            if source[i] in "'\"`":
                i = skip(i + 1, source[i])
            elif source[i] in "([{":
                i = walk(i + 1, {"(": ")", "[": "]", "{": "}"}[source[i]])[0]
            elif source[i] == ",":
                commas += 1
            i += 1
        return i, commas

    at = 0
    while (at := source.find("t(", at)) >= 0:
        if not (source[at - 1].isalnum() or source[at - 1] in "_$.") and not source.startswith("t(...", at):
            stop, commas = walk(at + 2, ")")
            yield source[at:stop + 1], commas + 1
        at += 2


def story(key, day, title, lang="en"):
    return {"id": key, "d": day, "title": {lang: title}, "lang": lang, "cos": [], "src": key, "url": f"https://example.com/{key}"}


class InterfaceTests(unittest.TestCase):
    def test_every_interface_string_has_three_languages(self):
        found = [call for name in SCRIPTS for call in calls((ROOT / "hub" / name).read_text(encoding="utf-8"))]
        self.assertGreater(len(found), 150)
        self.assertEqual([], [text for text, count in found if count != 3])

    def test_every_label_in_the_taxonomy_has_three_languages(self):
        taxonomy = json.loads((ROOT / "database/taxonomy.json").read_text(encoding="utf-8"))
        for group in ("groups", "parts", "kinds"):
            for key, label in taxonomy[group].items():
                self.assertEqual({"zh", "en", "ja"}, {lang for lang, text in label.items() if text}, key)


class TranslationTests(unittest.TestCase):
    def cache(self):
        return {"titles": {}, "summaries": {}}

    def test_wrong_language_or_runaway_output_is_rejected(self):
        self.assertIsNone(localize.accept("Robot ships", "ja", ""))
        self.assertIsNone(localize.accept("Robot ships", "zh", "これはロボットのニュースです"))
        self.assertIsNone(localize.accept("Robot ships", "en", "机器人开始出货了"))
        self.assertIsNone(localize.accept("Robot", "en", "word " * 200))
        self.assertEqual("ロボットを出荷", localize.accept("Robot ships", "ja", " ロボットを出荷 "))

    def test_only_missing_languages_are_requested(self):
        news, asked = [story("a", "2027-01-01", "Robot ships")], []

        def ask(rows, targets, context):
            asked.append(targets)
            return [{"id": row["id"], "zh": "机器人出货", "ja": "ロボットを出荷"} for row in rows]

        cache = self.cache()
        self.assertEqual(2, localize.fill_gaps(news, cache, None, ask=ask))
        self.assertEqual([("zh", "ja")], asked)
        self.assertEqual({"zh": "机器人出货", "ja": "ロボットを出荷"}, cache["titles"]["a"])

    def test_model_outage_does_not_stop_the_edition(self):
        def ask(*_):
            raise TimeoutError("down")

        cache = self.cache()
        self.assertEqual(0, localize.fill_gaps([story(str(i), "2027-01-01", "Robot ships") for i in range(200)], cache, None, ask=ask))
        self.assertEqual({}, cache["titles"])

    def test_no_key_means_no_request(self):
        self.assertEqual(0, localize.fill_gaps([story("a", "2027-01-01", "Robot ships")], self.cache(), None))


if __name__ == "__main__":
    unittest.main()
