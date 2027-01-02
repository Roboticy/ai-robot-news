"""Combine our daily editions with our own company ledger into the files the site reads."""
import argparse
import hashlib
import json
import os
import re
import shutil
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

try:
    from tools import ledger, localize
except ImportError:
    import ledger
    import localize

ROOT = Path(__file__).resolve().parents[1]
HUB = ROOT / "hub"
DATA = HUB / "data"
MARKET_FEED = "https://roboticy.github.io/stock-market-daily/feed.json"
RECENT_DAYS = 31
BOILERPLATE = ("后续要看", "后续应关注", "这条消息涉及", "the practical read-through", "is reporting a specific")
NOISE = ("harassment", "alleged assault", "police seize", "robot attends parade", "parade of")
TOPICS = [
    ("hands", ("dexter", "robot hand", "robotic hand", "gripper", "灵巧手", "夹爪", "ロボットハンド")),
    ("parts", ("sensor", "actuator", "lidar", "芯片", "传感", "执行器", "减速器", "supply chain", "供应链")),
    ("software", ("model", "dataset", "foundation", "大模型", "模型", "数据", "训练", "世界模型", "open source", "开源")),
    ("business", ("fund", "invest", "merger", "acquir", "融资", "收购", "投资", "ipo", "上市", "政策")),
]


def canonical_url(url):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return ""
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query) if not k.startswith("utm_") and k not in ("fbclid", "gclid")]
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc.lower(), parts.path.rstrip("/"), urllib.parse.urlencode(query), ""))


def topic_of(title, kind):
    if kind in ("hand", "market", "musk"):
        return {"hand": "hands", "market": "markets", "musk": "musk"}[kind]
    value = title.lower()
    return next((topic for topic, terms in TOPICS if any(term in value for term in terms)), "robots")


def markdown_articles(text, kind):
    section, articles, current = "Global", [], None
    for line in text.splitlines():
        clean = line.strip()
        if clean.startswith("## "):
            section = clean[3:]
        match = re.match(r"^- \*\*\[([\d.\-/]+)\] (.*?)\*\*", clean)
        if match:
            current = None
            if "行情快照 / Quote" in match[2] or "No readable source" in match[2]:
                continue
            source, _, headline = match[2].partition(" — ")
            current = {"date": match[1], "headline": headline or source, "source": source, "section": section,
                       "summary": "", "summary_zh": "", "url": "", "kind": kind}
            articles.append(current)
        elif current:
            if re.match(r"^(English|En|日本語)\s*[：:]", clean, re.I):
                current["summary"] = re.split(r"[：:]", clean, maxsplit=1)[1].strip()
                current["language"] = "Japanese" if clean.startswith("日本語") else "English"
            elif clean.startswith("中文"):
                current["summary_zh"] = re.sub(r"^中文\s*[：:]\s*(总结[：:]\s*)?", "", clean)
            elif clean.startswith("📰"):
                link = re.search(r"\]\((https?://[^)]+)\)", clean)
                if link:
                    current["url"] = link[1]
    return [a for a in articles if a["url"] and (a["summary"] or a["summary_zh"])]


def own_articles(stock_dir=None, offline=False):
    """Every story from our robot, hand, Musk and market editions, oldest source first."""
    result, states = [], {}
    # First, so that the robot or hand edition wins when both carry the same article.
    for path in sorted((ROOT / "musk-news").glob("20??-??.json")):
        result.extend(dict(a, kind="musk") for a in json.loads(path.read_text(encoding="utf-8")))
    if (ROOT / "musk-news/feed.json").exists():
        states["musk"] = json.loads((ROOT / "musk-news/feed.json").read_text(encoding="utf-8"))["status"]
    for directory, kind, files in [(ROOT, "robot", "AI_Robot_News_*.md"), (ROOT / "dexterous-hand-news", "hand", "Dexterous_Hand_News_*.md")]:
        for path in sorted(directory.glob(files)):
            result.extend(markdown_articles(path.read_text(encoding="utf-8"), kind))
        path = directory / "feed.json"
        if path.exists():
            feed = json.loads(path.read_text(encoding="utf-8"))
            result.extend(dict(a, kind=kind) for a in feed["articles"])
            states[kind] = feed.get("status", {})
    cache, stock = DATA / "market-cache.json", {}
    try:
        if stock_dir and (stock_dir / "feed.json").exists():
            stock = json.loads((stock_dir / "feed.json").read_text(encoding="utf-8"))
        elif offline:
            raise OSError("offline")
        else:
            request = urllib.request.Request(MARKET_FEED, headers={"User-Agent": "Roboticy/1.0", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(request, timeout=25) as response:
                stock = json.loads(response.read())
        if not isinstance(stock.get("articles"), list):
            raise ValueError("invalid market feed")
        cache.write_text(json.dumps(stock, ensure_ascii=False), encoding="utf-8")
    except (OSError, ValueError) as exc:
        print(f"Market feed unavailable: {exc}; using the saved copy")
        stock = json.loads(cache.read_text(encoding="utf-8")) if cache.exists() else {}
        if stock_dir:
            for path in sorted(stock_dir.glob("Stock_Market_Daily_*.md"))[-90:]:
                result.extend(markdown_articles(path.read_text(encoding="utf-8"), "market"))
    result.extend(dict(a, kind="market") for a in stock.get("articles", []))
    states["market"] = stock.get("status", {})
    return result, states


def stories_from(articles, companies):
    """One record per original article, linked to the companies it is about."""
    patterns, stories = {c["id"]: ledger.pattern(c) for c in companies}, {}
    for article in articles:
        headline, url = article.get("headline", ""), canonical_url(article.get("url", ""))
        day = article.get("date", "").replace(".", "-").replace("/", "-")
        if not url or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or article["kind"] != "market" and any(term in headline.lower() for term in NOISE):
            continue
        summary, summary_zh = article.get("summary", ""), article.get("summary_zh", "")
        if any(term in (summary + summary_zh).lower() for term in BOILERPLATE):
            summary = summary_zh = ""
        body = summary_zh or summary
        about = ledger.mentioned(headline, patterns) or ledger.mentioned(body[:160], patterns)
        stories[url] = {"id": hashlib.sha256(url.encode()).hexdigest()[:16], "url": article["url"], "d": day, "title": {"orig": headline},
                        "src": article.get("source", ""), "summary": summary, "summary_zh": summary_zh, "language": article.get("language", "English"),
                        "section": article.get("section", ""), "published_at": article.get("published_at"), "kind": article["kind"],
                        "topic": topic_of(headline, article["kind"]), "cos": about[:4],
                        "musk": ledger.musk_areas(headline, article.get("section") if article["kind"] == "musk" else None)}
    return sorted(stories.values(), key=lambda s: (s["d"], s.get("published_at") or ""), reverse=True)


def write(catalog, api_key=None):
    """Localize, group repeated coverage, and keep the first download small."""
    news, cache = catalog["news"], localize.load_cache()
    localize.localize_news(news, cache)
    added = localize.fill_gaps(news, cache, api_key)
    if added:
        print(f"Translations added: {added}")
        localize.apply(news, cache)
    localize.save_cache(cache, {item["id"] for item in news})
    localize.group_stories(news)
    for item in news:
        for key in ("section", "cos", "published_at", "musk"):
            if not item.get(key):
                item.pop(key, None)
    cutoff = (date.fromisoformat(news[0]["d"]) - timedelta(days=RECENT_DAYS)).isoformat() if news else ""
    old = [n for n in news if n["d"] < cutoff]
    for name, value in (("catalog.json", dict(catalog, news=[n for n in news if n["d"] >= cutoff], archive=len(old))), ("archive.json", old)):
        (DATA / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stock-dir", type=Path)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    DATA.mkdir(parents=True, exist_ok=True)
    key = None if args.offline else os.environ.get("GEMINI_API_KEY")
    companies, _, taxonomy = ledger.check()
    articles, feeds = own_articles(args.stock_dir, args.offline)
    news = stories_from(articles, companies)
    draft = [dict(s, sum={k: v for k, v in (("en", s["summary"]), ("zh", s["summary_zh"])) if v}) for s in news]
    print(f"Events added: {ledger.extend(draft, key)}")
    _, events, _ = ledger.check()
    by_id = {story["id"]: story for story in news}
    for event in events:
        ledger.tag_event(event)
        if event.get("story") in by_id:  # a reviewed event also links its story to the companies
            story = by_id[event["story"]]
            story["cos"] = list(dict.fromkeys(story["cos"] + event["cos"]))[:5]
        for field in ("amount", "value"):
            if event.get(field):
                event[field]["usd"] = ledger.usd(event[field], taxonomy["fx"])
    write({"built": datetime.now(timezone.utc).isoformat(), "asOf": news[0]["d"] if news else "", **taxonomy, "feeds": feeds,
           "companies": [{k: v for k, v in c.items() if k != "alias"} for c in companies],
           "events": sorted(events, key=lambda e: e["d"], reverse=True), "news": news}, key)
    lucide = HUB / "node_modules" / "lucide/dist/umd/lucide.js"
    if lucide.exists():
        (HUB / "vendor").mkdir(exist_ok=True)
        shutil.copy2(lucide, HUB / "vendor" / "lucide.js")
    print(f"Site data: {len(companies)} companies, {len(events)} events, {len(news)} stories")


if __name__ == "__main__":
    main()
