#!/usr/bin/env python3
"""Daily stories about Elon Musk's companies: Optimus, Tesla, SpaceX, xAI, Neuralink and the rest.

Writes musk-news/YYYY-MM.json (every story kept) and musk-news/feed.json (last three days and status).
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

from ai_robot_news_automation import duplicate_story, parse_google_news_title
from article_summaries import deduplicate_summaries, enrich_articles, fetch_rss_bytes, remove_repeated_summary_sentences, summarize_articles, summary_quality_issues

NOW = datetime.now(timezone(timedelta(hours=9)))
FOLDER = Path(__file__).resolve().parent / "musk-news"
EDITIONS = {"English": ("en-US", "US", "US:en"), "Chinese": ("zh-CN", "CN", "CN:zh-Hans"), "Japanese": ("ja", "JP", "JP:ja")}

# goal: stories wanted per run; match: what the headline must name; queries: one or more per language.
SECTIONS = {
    "optimus": {"goal": 4, "match": r"Optimus|擎天柱|オプティマス|(?:Tesla|特斯拉|テスラ).*(?:robots?\b|humanoid|机器人|ロボット|ヒューマノイド)", "queries": {
        "English": ['Tesla Optimus robot', 'Optimus production OR factory OR hand OR suppliers Tesla', 'Musk humanoid robot'],
        "Chinese": ['特斯拉 Optimus', '特斯拉 人形机器人 供应链 OR 量产'], "Japanese": ['テスラ オプティマス', 'テスラ ヒューマノイド']}},
    "tesla": {"goal": 5, "match": r"Tesla|特斯拉|テスラ|Cybercab|Cybertruck|Megapack", "queries": {
        "English": ['Tesla FSD OR robotaxi OR Cybercab', 'Tesla deliveries OR factory OR recall', 'Tesla energy Megapack OR battery', 'Tesla AI5 OR Dojo OR Terafab chip'],
        "Chinese": ['特斯拉 FSD OR Robotaxi', '特斯拉 上海工厂 OR 交付 OR 储能'], "Japanese": ['テスラ 自動運転 OR 新型 OR 販売']}},
    "spacex": {"goal": 5, "match": r"SpaceX|Starship|Starlink|Falcon (?:9|Heavy)|星舰|星链|スペースX|スターシップ|スターリンク", "queries": {
        "English": ['SpaceX Starship', 'Starlink OR Starshield', 'SpaceX launch OR contract OR shares', 'SpaceX orbital data center'],
        "Chinese": ['SpaceX 星舰 OR 星链'], "Japanese": ['スペースX OR スターリンク']}},
    "xai": {"goal": 3, "match": r"\bxAI\b|\bGrok\b|Colossus|SpaceXAI", "queries": {
        "English": ['xAI Grok model', 'xAI Colossus data center'], "Chinese": ['xAI Grok 马斯克'], "Japanese": ['xAI Grok']}},
    "neuralink": {"goal": 2, "match": r"Neuralink|ニューラリンク|脑机接口公司", "queries": {
        "English": ['Neuralink'], "Chinese": ['Neuralink 马斯克'], "Japanese": ['ニューラリンク']}},
    "other": {"goal": 2, "match": r"Boring Company|Vegas Loop|Music City Loop|X Money|\bX\b.*Musk|Musk.*\bX\b|Musk|马斯克|マスク氏", "queries": {
        "English": ['"Boring Company" tunnel OR Loop', '"X Money" OR "X Corp" Musk', 'Elon Musk company'], "Chinese": ['马斯克 公司'], "Japanese": ['マスク氏 企業']}},
}
# Investment tips, holdings notices, gossip and shopping posts say nothing about the companies.
NOISE = re.compile(r"price target|stocks? to (?:buy|watch)|should you buy|buy or sell|better buy|shares? (?:sold|bought|acquired) by|holdings in|position in|\bLLC\b|\bETF\b|"
                   r"horoscope|girlfriend|ex-wife|\bson\b|daughter|net worth|lookalike|giveaway|crypto|dogecoin|coupon|% off|deal alert|used tesla|for sale|nikola|tesla coil|"
                   r"crash(?:es|ed)? into|arrested|vandal|stock quote|stock price|earnings multiple|launch schedule|is there a launch|free tier|how to (?:use|watch)|stun(?:s|ned)|hoodie|merch|seasonal returns|design studio|fans turn on|what it means for (?:the stock|investors)|株価・株式|FAQ|哪个好|值不值|暗盘|目标价|概念股|涨停|跌停|龙虎榜|前妻|儿子|女儿|株価予想", re.I)

# Sites that mostly rewrite other reports, or borrow a company's name.
SKIP = re.compile(r"shattered\.io|spacexsi|pasquale|ceo economy|fello ai|mikekalil|emerald book|erithazhal|netflix junkie|mashdigi|biggo|benzinga|stocktwits|motley fool|simply wall|tipranks|marketbeat|24/7 wall", re.I)
TRUSTED = re.compile(r"reuters|bloomberg|associated press|\bap news|financial times|wall street journal|new york times|nikkei|日経|日本経済|cnbc|bbc|the verge|ars technica|techcrunch|electrek|teslarati|spacenews|space\.com|payload|"
                     r"spaceflight now|nasaspaceflight|ieee spectrum|the robot report|the next web|insideevs|not a tesla app|tesla north|fortune|business insider|the information|wired|財新|财新|财联社|第一财经|澎湃|36氪|36kr|观察者网|itmedia|impress|ロボスタ|forbes|evcafe|axios|semafor", re.I)


def wanted(section, headline):
    return bool(re.search(SECTIONS[section]["match"], headline, re.I if section != "other" else 0)) and not NOISE.search(headline)


def candidates(section, known, now=NOW, fetch=fetch_rss_bytes):
    """Recent headlines for one section, best covered language first, one per event and two per outlet."""
    found, answered = [], 0
    for language, queries in SECTIONS[section]["queries"].items():
        hl, gl, ceid = EDITIONS[language]
        for query in queries:
            url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": query + " when:3d", "hl": hl, "gl": gl, "ceid": ceid})
            try:
                root = ET.fromstring(fetch(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})))
                answered += 1
            except Exception as exc:
                print(f"   Query failed: {query} ({exc})")
                continue
            for rank, node in enumerate(root.findall("./channel/item")[:25]):
                headline, source = parse_google_news_title(node.findtext("title", ""))
                try:
                    dt = parsedate_to_datetime(node.findtext("pubDate", "")).astimezone(now.tzinfo)
                except (ValueError, TypeError):
                    continue
                if headline and not SKIP.search(source) and wanted(section, headline) and now - timedelta(days=3) <= dt <= now:
                    found.append({"rank": rank - (8 if TRUSTED.search(source) else 0), "date": dt.strftime("%Y.%m.%d"), "dt": dt, "headline": headline, "source": source,
                                  "link": node.findtext("link", ""), "summary_language": language, "region_label": section})
    # Google ranks by relevance; each day of age costs as much as five places, and a known newsroom gains eight.
    found.sort(key=lambda item: item["rank"] + (now - item["dt"]).total_seconds() / 17280)
    chosen, outlets, tongues = [], {}, {}
    limit = SECTIONS[section]["goal"] * 2 + 3
    for item in found:
        outlet, tongue = item["source"].lower(), item["summary_language"]
        if outlets.get(outlet, 0) >= 2 or tongues.get(tongue, 0) >= max(2, limit * 2 // 3) or duplicate_story(item["headline"], known + [c["headline"] for c in chosen]):
            continue
        chosen.append(item)
        outlets[outlet], tongues[tongue] = outlets.get(outlet, 0) + 1, tongues.get(tongue, 0) + 1
        if len(chosen) >= limit:
            break
    return chosen, answered


def read(path, fallback):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return fallback


def store(articles, counts, now=NOW, folder=FOLDER):
    """Add to the month files by address, then rebuild the three-day feed."""
    folder.mkdir(exist_ok=True)
    months = {}
    for article in articles:
        months.setdefault(article["date"][:7].replace(".", "-"), []).append(article)
    for month, rows in months.items():
        path = folder / f"{month}.json"
        merged = {row["url"]: row for row in read(path, []) + rows}
        path.write_text(json.dumps(sorted(merged.values(), key=lambda r: r["published_at"]), ensure_ascii=False, indent=1), encoding="utf-8")
    oldest = (now - timedelta(days=3)).strftime("%Y.%m.%d")
    recent = [row for path in sorted(folder.glob("20??-??.json"))[-2:] for row in read(path, []) if row["date"] >= oldest]
    missing = sum(not row["summary_zh"] for row in recent)
    status = {"state": "partial" if missing or not recent else "ok", "checked_at": now.isoformat(), "articles": len(recent), "added": len(articles),
              "sections": counts, "translations_missing": missing}
    (folder / "feed.json").write_text(json.dumps({"kind": "musk", "updated_at": now.isoformat(), "status": status, "articles": recent[::-1]}, ensure_ascii=False, indent=1), encoding="utf-8")
    return status


def main():
    known = [row["headline"] for path in sorted(FOLDER.glob("20??-??.json"))[-2:] for row in read(path, [])][-400:]
    items, answered = [], 0
    for section, rule in SECTIONS.items():
        picked, replies = candidates(section, known)
        answered += replies
        with ThreadPoolExecutor(6) as pool:  # some sites take half a minute to refuse
            readable = [item for group in pool.map(lambda item: enrich_articles([item]), picked) for item in group][:rule["goal"]]
        print(f"   {section}: {len(picked)} candidates, {len(readable)} readable")
        items.extend(readable)
        known.extend(item["headline"] for item in readable)
    if not answered:
        print("No source answered; the previous edition and its check time stay as they are")
        return 0
    done, _ = deduplicate_summaries(summarize_articles(items, os.environ.get("GEMINI_API_KEY", "")))
    done, _ = remove_repeated_summary_sentences(done)
    done = [item for item in done if not summary_quality_issues([item])]
    articles = [{"date": i["date"], "published_at": i["dt"].isoformat(), "headline": i["headline"], "source": i["source"], "url": i["link"], "language": i["summary_language"],
                 "section": i["region_label"], "summary": i.get("local_summary", ""), "summary_zh": i.get("zh_summary", "")} for i in done]
    counts = {section: sum(a["section"] == section for a in articles) for section in SECTIONS}
    print("   Added:", store(articles, counts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
