/* Roboticy: pages built from the daily editions. */
'use strict';
(() => {
  const {$, all, t, esc, say, icon} = R;
  const TOPICS = () => ({robots: t('机器人', 'Robots', 'ロボット'), hands: t('灵巧手', 'Hands', 'ハンド'), parts: t('零件与芯片', 'Parts & chips', '部品・半導体'), software: t('模型与数据', 'Models & data', 'モデル・データ'), business: t('资本与政策', 'Capital & policy', '資本・政策'), musk: t('马斯克产业', 'Musk companies', 'マスク氏の事業'), markets: t('市场', 'Markets', '市場')});
  const daysBefore = (story, count) => (Date.parse(R.data.asOf) - Date.parse(story.d)) / 864e5 < count;
  const brief = story => { const lang = [R.lang, 'en', 'zh', 'ja'].find(code => story.sum?.[code]); return lang ? {lang, text: story.sum[lang]} : null; };
  const LANG = {zh: '中文', en: 'English', ja: '日本語'};

  R.item = (story, size = '') => {
    const note = brief(story), firms = (story.cos || []).slice(0, 3);
    return `<article class="item ${size}"><div class="meta">${firms.map(id => R.firmLink(id)).join('') || `<span>${esc(TOPICS()[story.topic])}</span>`}</div><h3><a href="#/story/${esc(story.id)}">${esc(say(story.title))}</a></h3>${note && size !== 'tiny' ? `<p lang="${note.lang}">${esc(note.text)}</p>` : ''}<div class="foot">${R.source(story.url, story.src)}<time>${R.day(story.d)}</time>${story.more?.length ? `<span>${t(`另有 ${story.more.length} 家报道`, `${story.more.length} more report${story.more.length > 1 ? 's' : ''}`, `ほか${story.more.length}件の報道`)}</span>` : ''}<button class="save" data-save="${esc(story.id)}" aria-pressed="${R.saved.has(story.id)}" aria-label="${t('收藏', 'Save', '保存')}" title="${t('收藏', 'Save', '保存')}">${icon('star')}</button></div></article>`;
  };
  /* Stories that several outlets ran, or that carry a ledger event, come first. */
  const weigh = story => (story.more?.length || 0) * 1.5 + (R.data.events.some(event => event.story === story.id) ? 3 : 0) + Math.min(2, story.cos?.length || 0) + (story.sum?.[R.lang] ? 1 : 0) - (Date.parse(R.data.asOf) - Date.parse(story.d)) / 864e5 * 2;
  const pickLead = (stories, count, by = story => story.cos?.[0]) => { const taken = new Set(); return stories.slice().sort((a, b) => weigh(b) - weigh(a)).filter(story => { const key = by(story) || story.id; return !taken.has(key) && taken.add(key); }).slice(0, count); };

  R.pages.today = () => {
    const fresh = R.data.news.filter(story => !story.dup && daysBefore(story, 3)), robots = fresh.filter(story => story.kind !== 'market' && (story.kind !== 'musk' || story.musk?.includes('optimus')));
    const lead = pickLead(robots, 5), used = new Set(lead.map(story => story.id)), rest = kind => R.data.news.filter(story => !story.dup && !used.has(story.id) && kind(story)).slice(0, 5);
    const month = R.data.asOf.slice(0, 7), due = R.industry.filter(event => event.kind === 'plan' && event.due >= month).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
    const column = (title, page, stories) => `<section><h2><a href="#/${page}">${title}${icon('chevron-right')}</a></h2>${stories.map(story => R.item(story, 'tiny')).join('') || R.none()}</section>`;
    $('#page').innerHTML = `${R.heading(R.day(R.data.asOf, true), t('机器人、灵巧手与具身智能，每天从原文整理', 'Robots, dexterous hands and physical AI, read from the original reports each day', 'ロボット、ハンド、フィジカル AI を毎日原文から整理'))}
      <div class="front"><div class="lead">${lead[0] ? R.item(lead[0], 'large') : R.none()}</div><div class="also">${lead.slice(1).map(story => R.item(story)).join('')}</div></div>
      <div class="duo"><section class="panel"><h2><a href="#/ledger">${t('最新入账的事件', 'Latest in the ledger', '台帳の最新イベント')}${icon('chevron-right')}</a></h2>${R.lines(R.industry.slice(0, 6))}</section><section class="panel"><h2><a href="#/plans">${t('快到期的计划', 'Plans coming due', '期限の近い計画')}${icon('chevron-right')}</a></h2><ul class="due">${due.map(event => `<li><b>${R.day(event.due)}</b><div>${R.firmLink(event.cos[0])}<p>${esc(say(event.text))}</p></div></li>`).join('')}</ul></section></div>
      <section class="block"><h2><a href="#/musk">${R.label('musk')}${icon('chevron-right')}</a></h2><div class="two">${pickLead(fresh.filter(story => story.musk && !used.has(story.id)), 6, story => story.musk[0]).map(story => R.item(story, 'tiny')).join('') || R.none()}</div></section>
      <div class="trio">${column(t('机器人', 'Robots', 'ロボット'), 'news', rest(story => story.kind === 'robot'))}${column(t('灵巧手', 'Dexterous hands', 'ロボットハンド'), 'hands', rest(story => story.topic === 'hands'))}${column(t('股市与宏观', 'Markets', '市場・マクロ'), 'markets', rest(story => story.kind === 'market'))}</div>`;
    return t('今日', 'Today', '今日');
  };

  /* Elon Musk's companies: our own edition plus every story and event elsewhere that names them. */
  const MUSK = () => ({optimus: t('Optimus 与机器人', 'Optimus & robots', 'Optimus・ロボット'), tesla: t('Tesla 汽车与能源', 'Tesla cars & energy', 'テスラの車・エネルギー'), spacex: t('SpaceX 与星链', 'SpaceX & Starlink', 'SpaceX・スターリンク'), xai: t('xAI 与 Grok', 'xAI & Grok', 'xAI・Grok'), neuralink: t('Neuralink', 'Neuralink', 'Neuralink'), other: t('其他', 'Other ventures', 'その他')});
  R.pages.musk = pick => {
    const areas = MUSK(), area = areas[pick] ? pick : '', here = entry => entry.musk && (!area || entry.musk.includes(area));
    const stories = R.data.news.filter(story => here(story) && !story.dup), events = R.data.events.filter(here), month = R.data.asOf.slice(0, 7);
    const top = pickLead(stories.filter(story => daysBefore(story, 4)), 5, area ? story => story.id : story => story.musk[0]), used = new Set(top.map(story => story.id)), rest = stories.filter(story => !used.has(story.id));
    const due = events.filter(event => event.due >= month).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6), week = key => R.data.news.filter(story => story.musk?.includes(key) && !story.dup && daysBefore(story, 7)).length;
    const firm = id => { const latest = R.eventsOf(id)[0], worth = R.worth(id); return `<a class="card" href="#/company/${id}">${R.badge(id, true)}<div><h3>${esc(R.name(id))}</h3><small>${worth ? `${t('估值 / 市值', 'Valued at', '評価額・時価総額')} ${R.money(worth.value.usd)} · ` : ''}${t(`${R.eventsOf(id).length} 条事件`, `${R.eventsOf(id).length} events`, `イベント${R.eventsOf(id).length}件`)}</small><p>${latest ? esc(say(latest.text)) : ''}</p></div></a>`; };
    $('#page').innerHTML = `${R.heading(R.label('musk'), t('Tesla、人形机器人、SpaceX，以及 xAI、Neuralink 等公司', 'Tesla, humanoid robots and SpaceX, with xAI, Neuralink and the rest', 'テスラ、ヒューマノイド、SpaceX と、xAI、Neuralink など'))}
      <div class="spread"><a href="#/musk"${area ? '' : ' aria-current="true"'}>${t('全部', 'All', 'すべて')}</a>${Object.entries(areas).map(([key, label]) => `<a href="#/musk/${key}"${key === area ? ' aria-current="true"' : ''}>${label} <b title="${t('最近一周的新闻数', 'Stories this week', '直近1週間の記事数')}">${week(key)}</b></a>`).join('')}</div>
      ${top.length ? `<div class="front"><div class="lead">${R.item(top[0], 'large')}</div><div class="also">${top.slice(1).map(story => R.item(story)).join('')}</div></div>` : ''}
      <div class="duo"><section class="panel"><h2>${t('发生了什么', 'What happened', '主な出来事')}</h2>${R.lines(events.filter(event => event.kind !== 'plan').slice(0, 10))}</section><section class="panel"><h2>${t('说过要做的事', 'What they say comes next', '今後の計画')}</h2>${due.length ? `<ul class="due">${due.map(event => `<li><b>${R.day(event.due)}</b><div>${R.firmLink(event.cos[0])}<p>${esc(say(event.text))}</p><small>${R.source(event.url, event.src)}</small></div></li>`).join('')}</ul>` : R.none()}</section></div>
      ${area ? '' : `<section class="block"><h2>${t('公司', 'Companies', '企業')}</h2><div class="cards">${['tesla', 'spacex', 'xai', 'neuralink', 'boringco'].map(firm).join('')}</div></section>`}
      <section class="block"><h2>${t('更多新闻', 'More stories', 'その他のニュース')}</h2><div id="stream"></div></section>`;
    let count = 30;
    const fill = () => { let day = ''; $('#stream').innerHTML = `${rest.slice(0, count).map(story => `${story.d !== day ? `<h2 class="date">${R.day(day = story.d, true)}</h2>` : ''}${R.item(story)}`).join('') || R.none()}${rest.length > count || !R.full ? `<button class="more">${t('看更早的', 'Show older', 'さらに表示')}</button>` : ''}`; const more = $('.more'); if (more) more.onclick = () => { count += 30; if (rest.length >= count || R.full) { fill(); R.draw(); } else R.needAll(() => { rest.push(...R.data.news.filter(story => here(story) && !story.dup && !used.has(story.id) && !rest.includes(story))); fill(); }); }; };
    fill();
    return area ? areas[area] : '';
  };

  const filter = {topic: 'all', area: 'all', span: '7', saved: false, text: ''};
  let shown = 40;
  const AREA = {CN: '中国', JP: '日本', US: '美国'};
  function list(market) {
    const spans = [['1', t('最近一天', 'Latest day', '直近1日')], ['7', t('一周', 'One week', '1週間')], ['31', t('一个月', 'One month', '1か月')], ['all', t('全部', 'Everything', 'すべて')]];
    const tools = `<input type="search" id="within" value="${esc(filter.text)}" placeholder="${t('筛选标题和摘要', 'Filter headlines and summaries', '見出しと要約を絞り込む')}" aria-label="${t('筛选标题和摘要', 'Filter headlines and summaries', '見出しと要約を絞り込む')}">${market ? '' : R.pick('topic', t('主题', 'Topic', 'テーマ'), [['all', t('所有主题', 'Any topic', '全テーマ')], ...Object.entries(TOPICS()).filter(([key]) => key !== 'markets')], filter.topic) + R.pick('area', t('地区', 'Region', '地域'), [['all', t('所有地区', 'Any region', '全地域')], ...['CN', 'JP', 'US', 'KR', 'DE'].map(code => [code, R.place(code)])], filter.area)}${R.pick('span', t('时间', 'Period', '期間'), spans, filter.span)}<button class="toggle" id="onlySaved" aria-pressed="${filter.saved}">${icon('star')}${t('收藏', 'Saved', '保存済み')}</button>`;
    $('#page').innerHTML = `${R.heading(R.label(market ? 'markets' : 'news'), '', tools)}<div id="stream"></div>`;
    const fill = () => {
      const needle = filter.text.toLowerCase(), rows = R.data.news.filter(story => {
        if ((story.kind === 'market') !== market || filter.saved && !R.saved.has(story.id) || !filter.saved && story.dup) return false;
        if (!filter.saved && filter.span !== 'all' && !daysBefore(story, +filter.span)) return false;
        if (!market && filter.topic !== 'all' && story.topic !== filter.topic) return false;
        if (!market && filter.area !== 'all' && !(AREA[filter.area] && story.section?.includes(AREA[filter.area])) && !story.cos?.some(id => R.firm.get(id)?.cc === filter.area)) return false;
        return !needle || [...Object.values(story.title), ...Object.values(story.sum || {}), story.src, ...(story.cos || []).flatMap(id => Object.values(R.firm.get(id)?.name || {}))].join(' ').toLowerCase().includes(needle);
      });
      let day = '';
      $('#stream').innerHTML = `<p class="tally">${t(`${rows.length} 篇`, `${rows.length} stories`, `${rows.length}件`)}</p>${rows.slice(0, shown).map(story => `${story.d !== day ? `<h2 class="date">${R.day(day = story.d, true)}</h2>` : ''}${R.item(story)}`).join('') || R.none()}${rows.length > shown ? `<button class="more">${t('再看 40 篇', 'Show 40 more', 'さらに40件')}</button>` : ''}`;
      const more = $('.more'); if (more) more.onclick = () => { shown += 40; fill(); };
      R.draw();
      if (filter.saved || filter.span === 'all') R.needAll(fill);
    };
    R.onPick((key, value) => { filter[key] = value; shown = 40; fill(); });
    $('#within').oninput = event => { filter.text = event.target.value; shown = 40; fill(); };
    $('#onlySaved').onclick = event => { filter.saved = !filter.saved; event.currentTarget.setAttribute('aria-pressed', filter.saved); fill(); };
    shown = 40; fill();
  }
  R.pages.news = () => { list(false); };
  /* The market edition is refreshed more often than this site, so its newest stories are added in the browser. */
  let live = false;
  R.pages.markets = () => {
    list(true);
    if (live) return;
    live = true;
    fetch('https://roboticy.github.io/stock-market-daily/feed.json', {cache: 'no-cache'}).then(reply => reply.json()).then(feed => {
      const known = new Set(R.data.news.map(story => story.url)), code = {Japanese: 'ja', Chinese: 'zh'};
      const added = (feed.articles || []).filter(item => !known.has(item.url) && R.href(item.url) !== '#').map((item, index) => { const lang = code[item.language] || 'en'; return {id: `live${index}`, url: item.url, d: item.date.replaceAll('.', '-'), src: item.source, kind: 'market', topic: 'markets', lang, title: {[lang]: item.headline}, sum: {[lang]: item.summary, ...(item.summary_zh && {zh: item.summary_zh})}}; });
      if (!added.length) return;
      added.forEach(story => R.story.set(story.id, story)); R.data.news.unshift(...added); R.data.news.sort((a, b) => b.d.localeCompare(a.d));
      if (location.hash === '#/markets') { list(true); R.draw(); }
    }).catch(() => {});
  };

  R.pages.story = id => {
    const story = R.story.get(id);
    if (!story) { if (R.needAll(() => R.show({stay: true}))) $('#page').innerHTML = R.none(t('这篇新闻不在库里', 'This story is not in the library', 'この記事は収録されていません')); else $('#page').innerHTML = '<p class="blank">…</p>'; return; }
    const title = say(story.title), original = story.title[story.lang], note = brief(story), others = Object.entries(story.sum || {}).filter(([lang]) => lang !== note?.lang);
    const events = R.data.events.filter(event => event.story === id), again = (story.more || []).map(key => R.story.get(key)).filter(Boolean);
    const near = R.data.news.filter(other => other.id !== id && !other.dup && !story.more?.includes(other.id) && other.cos?.some(firm => story.cos?.includes(firm))).slice(0, 5);
    $('#page').innerHTML = `<article class="read"><p class="meta">${R.day(story.d, true)} · ${esc(story.src)}</p><h1>${esc(title)}</h1>${original && original !== title ? `<p class="original" lang="${story.lang}">${esc(original)}</p>` : ''}<div class="meta">${(story.cos || []).map(firm => R.firmLink(firm)).join('')}</div>
      ${note ? `${note.lang !== R.lang ? `<p class="hint">${t('中文摘要还没有，先看', 'No English summary yet. Shown in', '日本語の要約はまだありません。表示中：')} ${LANG[note.lang]}</p>` : ''}<p class="body" lang="${note.lang}">${esc(note.text)}</p>${others.map(([lang, text]) => `<details><summary>${LANG[lang]}</summary><p class="body" lang="${lang}">${esc(text)}</p></details>`).join('')}` : `<p class="hint">${t('这篇只收录了标题和出处，没有摘要。', 'Only the headline and source are stored for this story.', 'この記事は見出しと出典のみ収録しています。')}</p>`}
      <div class="act"><a class="button" href="${R.href(story.url)}" target="_blank" rel="noopener noreferrer">${t('读原文', 'Read the original', '原文を読む')}${icon('arrow-up-right')}</a><button class="save" data-save="${esc(id)}" aria-pressed="${R.saved.has(id)}">${icon('star')}${t('收藏', 'Save', '保存')}</button></div></article>
      ${events.length ? `<section class="block"><h2>${t('由此入账的事件', 'Recorded from this story', 'この記事から記録したイベント')}</h2>${R.lines(events)}</section>` : ''}${again.length ? `<section class="block"><h2>${t('其他媒体的报道', 'Other coverage', '他の報道')}</h2>${again.map(other => R.item(other, 'tiny')).join('')}</section>` : ''}${near.length ? `<section class="block"><h2>${t('相关公司的新闻', 'More on these companies', '関連企業のニュース')}</h2>${near.map(other => R.item(other, 'tiny')).join('')}</section>` : ''}`;
    return title;
  };
})();
