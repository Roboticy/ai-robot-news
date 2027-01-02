import unittest

from tools import build_portal as portal


class PortalTests(unittest.TestCase):
    def test_tracking_parameters_do_not_hide_distinct_article_ids(self):
        self.assertEqual("https://example.com/story?id=42", portal.canonical_url("https://example.com/story/?id=42&utm_source=rss#section"))
        self.assertNotEqual(portal.canonical_url("https://example.com/?id=1"), portal.canonical_url("https://example.com/?id=2"))
        self.assertEqual("", portal.canonical_url("javascript:alert(1)"))

    def test_quotes_are_not_counted_as_market_news(self):
        markdown = '- **[2026.10.15] 行情快照 / Quote — Index**\n中文：snapshot\n📰 [source](https://example.com/quote)'
        self.assertEqual([], portal.markdown_articles(markdown, "market"))

    def test_edition_markdown_becomes_a_story(self):
        markdown = '## China\n- **[2026.12.30] Outlet — Acme shows a hand**\nEnglish: Acme showed a hand.\n中文：Acme 展示了灵巧手。\n📰 [source](https://example.com/a)'
        [article] = portal.markdown_articles(markdown, "hand")
        [story] = portal.stories_from([article], [{"id": "acme", "name": {"en": "Acme"}}])
        self.assertEqual(("2026-12-30", "Outlet", ["acme"], "hands"), (story["d"], story["src"], story["cos"], story["topic"]))
        self.assertEqual(("Acme showed a hand.", "Acme 展示了灵巧手。"), (story["summary"], story["summary_zh"]))

    def test_old_template_text_is_not_shown_as_a_summary(self):
        article = {"date": "2026.10.15", "headline": "Robot launch", "source": "Outlet", "url": "https://example.com/story", "summary_zh": "后续要看是否量产", "kind": "robot"}
        [story] = portal.stories_from([article], [])
        self.assertEqual(("", ""), (story["summary"], story["summary_zh"]))


if __name__ == "__main__":
    unittest.main()
