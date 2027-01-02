# AI Robot News

## Published Pages

- [Integrated intelligence hub](https://roboticy.github.io/ai-robot-news/hub/)
- [AI Robot daily](https://roboticy.github.io/ai-robot-news/latest.html)
- [Dexterous Hand daily](https://roboticy.github.io/ai-robot-news/dexterous-hand-news/latest.html)
- [Stock Market daily](https://roboticy.github.io/stock-market-daily/latest.html)

The existing editions remain available. The hub, branded Roboticy, combines these
feeds with our own company ledger. Visiting a page does not call an AI API. The mark in
`hub/assets/brand` is original.

## Company ledger

Everything on the company, funding, supply, output and plan pages comes from `database/`:

- `companies.json`: organisations we follow, with names in three languages. Founding year
  and head office partly come from Wikidata (CC0, linked as `ref`).
- `events.json`: reviewed events. Each has one date, one original article and a sentence
  in Chinese, English and Japanese. Add a line here to add a fact.
- `auto_events.json`: events `tools/ledger.py` extracted from our own daily stories with
  Gemini. An answer is rejected when a figure is not printed in the stored summary, the
  date or company does not fit, or the event is already known. The site labels them
  "Auto". After checking one, move it to `events.json` and remove `auto`.
- `taxonomy.json`: groups, parts, event kinds, shipment shares and fixed exchange rates.

No company data is imported from another tracker. Keep it that way: read the original
article and cite it. Logos come from each company's own site and only identify it.

## Musk companies

`musk_news.py` runs with the AI Robot edition and covers Tesla, Optimus, SpaceX, xAI, Neuralink
and the smaller ventures. It searches in English, Chinese and Japanese, reads the original
articles, and drops share-price chatter, personal news, old reports and repeats. Each month is
one file in `musk-news/`. `#/musk` adds every robot, hand or market story that names one of
these companies, and their ledger events. Cars and rockets are marked `side` during the build,
so the robot output, funding and plan pages leave them out.

## Languages

The hub runs in Chinese, English and Japanese (`?lang=zh|en|ja`, then the saved choice,
then the browser language).

- Interface text: `t('中文', 'English', '日本語')` in the scripts. `test_hub_i18n.py` fails
  when one is missing.
- News titles and summaries: `tools/localize.py` asks Gemini for missing languages during
  each scheduled run, newest first and within four minutes, and caches the result in
  `hub/data/translations.json`. Without a key, or when the model is down, the source
  language is shown and labelled. Nothing is translated in the browser.

`catalog.json` holds the last month of news; `archive.json` loads on demand.

## Generation And Deployment

GitHub Actions runs in GitHub's cloud; a Mac does not need to stay on.
AI Robot runs at approximately 08:10 and 20:10 JST. Dexterous Hand runs at 08:00 JST.
Stock Market uses the schedule in its own repository (08:00, 21:00, 22:15, 23:00 JST).
GitHub scheduling may be delayed. The stock refreshes bracket US pre-market/open
across daylight-saving changes; they are not an exchange-synchronized quote stream.

Each generator reads original article bodies, produces source-language and Chinese
summaries, validates source dates and duplicates, and commits HTML plus `feed.json`
and `status.json`. Summaries describe the article rather than giving investment or
commercialization advice. API failure falls back to factual source-language extracts,
not fabricated Chinese summaries.

`tools/build_portal.py` combines the feeds, recent archives and ledger. A stock-feed
outage keeps the saved copy. Old template-based paragraphs are not republished as
summaries. Original publisher links are retained.

Bot pushes explicitly dispatch `pages.yml`: pushes made with `GITHUB_TOKEN` do not
trigger another workflow's `push` event. Pages exports only static assets; Jekyll is
not used. Transient Pages deployment failures get one bounded retry. Do not replace
this with `continue-on-error` on the whole job, or disable failure notifications.

An individual section below its editorial target is marked `partial`, preserving
other verified fresh sections. Zero real articles, invalid dates, and repeated or
unreadable content still block publication and retain the previous edition.
Quote snapshots never satisfy the article minimum.

## Local Checks

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s . -v
python -m unittest discover -s dexterous-hand-news -v
python tools/build_portal.py --offline --stock-dir ../stock-market-daily
python tools/prepare_site.py
python -m http.server 8874
```

Open `http://localhost:8874/hub/`. Omit `--offline` to fetch the market feed and, with
`GEMINI_API_KEY` set, to translate and extract events.
Committed `hub/vendor` files allow GitHub Pages deployment without npm or a bundler.
To update the icon library, use `npm ci` inside `hub`, then run the portal builder.
Never put API keys, access tokens or `.env` files in the static directory.

For a failed run, inspect the failed step and original exception in Actions, then
dispatch the corresponding generator. Check `/hub/#/method` and the public feed dates
after Pages completes; a successful HTML download alone is not content verification.
