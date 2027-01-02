import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

import musk_news as musk
from tools import ledger

NOW = datetime(2027, 1, 2, 12, tzinfo=timezone(timedelta(hours=9)))


def rss(*rows):
    return ("<rss><channel>" + "".join(f"<item><title>{title} - {outlet}</title><link>https://example.com/{i}</link><pubDate>{date}</pubDate></item>"
                                         for i, (title, outlet, date) in enumerate(rows)) + "</channel></rss>").encode()


class MuskNewsTests(unittest.TestCase):
    def test_only_company_news_is_wanted(self):
        for section, headline in (("optimus", "Tesla shows Optimus Gen 3"), ("optimus", "テスラのロボットがサッカー"), ("spacex", "SpaceX catches Starship"), ("xai", "Grok 5 enters beta"), ("neuralink", "Neuralink has 30 participants")):
            self.assertTrue(musk.wanted(section, headline), headline)
        for section, headline in (("tesla", "Tesla price target raised"), ("tesla", "12,000 Tesla shares sold by Smith LLC"), ("spacex", "NASA delays Artemis"), ("xai", "Rocks grokked"), ("other", "Elon Musk's girlfriend speaks")):
            self.assertFalse(musk.wanted(section, headline), headline)

    def test_old_repeated_and_copied_reports_are_dropped(self):
        fresh = "Fri, 01 Jan 2027 10:00:00 GMT"
        rows = [("SpaceX catches booster and ship of Starship on one mission", "Reuters", fresh), ("SpaceX catches booster and ship of Starship on one mission", "Other", fresh),
                ("Starlink adds service in a new country", "shattered.io", fresh), ("SpaceX wins a launch contract", "Reuters", "Fri, 04 Dec 2026 10:00:00 GMT")]
        chosen, answered = musk.candidates("spacex", [], NOW, lambda _: rss(*rows))
        self.assertEqual(["SpaceX catches booster and ship of Starship on one mission"], [c["headline"] for c in chosen])
        self.assertGreater(answered, 1)
        self.assertEqual([], musk.candidates("spacex", [chosen[0]["headline"]], NOW, lambda _: rss(*rows))[0])

    def test_month_files_keep_every_story_once(self):
        row = {"date": "2027.01.01", "published_at": "2027-01-01T10:00:00+09:00", "headline": "A", "url": "https://example.com/a", "summary": "", "summary_zh": "甲"}
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            musk.store([row], {}, NOW, folder)
            status = musk.store([row, dict(row, url="https://example.com/b", date="2026.12.31")], {}, NOW, folder)
            self.assertEqual([1, 1], [len(json.loads((folder / f"{m}.json").read_text())) for m in ("2026-12", "2027-01")])
            self.assertEqual((2, "ok"), (status["articles"], status["state"]))

    def test_areas(self):
        self.assertEqual(["optimus"], ledger.musk_areas("Tesla Optimus robots play football"))
        self.assertEqual(["tesla"], ledger.musk_areas("Musk says Tesla will open a plant"))
        self.assertEqual(["spacex", "xai"], ledger.musk_areas("SpaceX releases Grok 5"))
        self.assertEqual([], ledger.musk_areas("Unitree ships humanoids"))
        words = dict.fromkeys(ledger.LANGS, "Builds its 10 millionth vehicle")
        self.assertTrue(ledger.tag_event({"cos": ["tesla"], "text": words})["side"])
        self.assertNotIn("side", ledger.tag_event({"cos": ["tesla"], "text": dict(words, en="Optimus line starts")}))
        self.assertNotIn("musk", ledger.tag_event({"cos": ["unitree"], "text": words}))


if __name__ == "__main__":
    unittest.main()
