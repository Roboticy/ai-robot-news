/* Roboticy: state, language, formatting and routing. Source text is always escaped, never run as HTML. */
'use strict';
const R = window.R = {pages: {}, data: null, story: new Map(), firm: new Map(), full: false};
(() => {
  const keep = (key, value) => { try { value === undefined ? localStorage.removeItem('roboticy.' + key) : localStorage.setItem('roboticy.' + key, value); } catch {} };
  const kept = key => { try { return localStorage.getItem('roboticy.' + key); } catch { return null; } };
  const LOCALE = {zh: 'zh-CN', en: 'en-US', ja: 'ja-JP'};
  const wanted = [new URLSearchParams(location.search).get('lang'), kept('lang'), ...(navigator.languages || []).map(code => code.slice(0, 2)), 'en'];
  R.lang = wanted.find(code => LOCALE[code]);
  R.mode = kept('mode') || 'auto';
  R.saved = new Set((kept('saved') || '').split(' ').filter(Boolean));
  R.$ = (query, root = document) => root.querySelector(query);
  R.all = (query, root = document) => [...root.querySelectorAll(query)];
  R.t = (zh, en, ja) => ({zh, en, ja})[R.lang];
  R.esc = value => String(value ?? '').replace(/[&<>"']/g, mark => `&#${mark.charCodeAt(0)};`);
  R.say = words => words ? words[R.lang] ?? words.en ?? words.zh ?? words.ja ?? '' : '';
  R.icon = name => `<i data-lucide="${name}"></i>`;
  R.draw = () => window.lucide?.createIcons({attrs: {'aria-hidden': 'true'}});
  const {$, all, t, esc, say, icon} = R;

  R.href = url => { try { const parsed = new URL(url); return /^https?:$/.test(parsed.protocol) ? esc(parsed.href) : '#'; } catch { return '#'; } };
  R.source = (url, name) => `<a class="source" href="${R.href(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}${icon('arrow-up-right')}</a>`;
  R.day = (value, long) => {
    if (!value) return '—';
    const [year, month, date] = value.split('-');
    const options = {timeZone: 'UTC', month: long ? 'long' : 'short'};
    if (date) options.day = 'numeric';
    if (date && long) options.weekday = 'short';
    if (!date || year !== R.data.asOf.slice(0, 4)) options.year = 'numeric';
    return new Date(Date.UTC(year, month - 1, date || 1)).toLocaleDateString(LOCALE[R.lang], options);
  };
  R.money = billions => {
    if (billions == null) return '—';
    if (R.lang === 'en') return '$' + (billions >= 1000 ? +(billions / 1000).toFixed(2) + 'T' : billions >= 1 ? +billions.toFixed(billions < 10 ? 2 : 1) + 'B' : Math.round(billions * 1000) + 'M');
    const unit = R.lang === 'zh' ? ['亿美元', '万美元', '万亿美元'] : ['億ドル', '万ドル', '兆ドル'];
    if (billions >= 1000) return +(billions / 1000).toFixed(2) + unit[2];
    return billions >= .1 ? +(billions * 10).toPrecision(3) + unit[0] : Math.round(billions * 1e5).toLocaleString('en-US') + unit[1];
  };
  R.count = number => R.lang === 'en' ? number.toLocaleString('en-US') : number >= 1e4 ? +(number / 1e4).toPrecision(4) + '万' : number.toLocaleString('en-US');
  R.place = code => { try { return new Intl.DisplayNames([LOCALE[R.lang]], {type: 'region', style: 'short'}).of(code); } catch { return code; } };

  R.name = id => say(R.firm.get(id)?.name) || id;
  R.badge = (id, big) => {
    const firm = R.firm.get(id), letters = (firm?.name.en || id).replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean);
    const short = letters.length > 1 ? letters[0][0] + letters[1][0] : (letters[0] || '?').slice(0, 2);
    return firm?.logo ? `<img class="badge${big ? ' big' : ''}" src="${esc(firm.logo.startsWith('data:') ? firm.logo : 'assets/logos/' + firm.logo)}" alt="" loading="lazy">` : `<span class="badge${big ? ' big' : ''}" data-group="${esc(firm?.group)}" aria-hidden="true">${esc(short.toUpperCase())}</span>`;
  };
  R.firmLink = (id, plain) => `<a class="firm" href="#/company/${esc(id)}">${plain ? '' : R.badge(id)}<span>${esc(R.name(id))}</span></a>`;
  R.eventsOf = id => R.data.events.filter(event => event.cos.includes(id) || event.investors?.includes(id));
  R.worth = id => R.data.events.find(event => event.cos[0] === id && event.value);
  R.raised = id => R.data.events.filter(event => event.cos[0] === id && ['fund', 'list'].includes(event.kind)).reduce((sum, event) => sum + (event.amount?.usd || 0), 0);

  /* One ledger line, used by every page that shows evidence. */
  R.line = (event, {firms = true, kind = true} = {}) => `<li class="line"><time>${R.day(event.d)}</time><div>${kind ? `<span class="kind" data-kind="${event.kind}">${esc(say(R.data.kinds[event.kind]))}</span>` : ''}${firms ? event.cos.map(id => R.firmLink(id)).join('') : ''}<p>${esc(say(event.text))}</p>${event.investors?.length ? `<p class="with">${t('投资方', 'Investors', '投資家')} ${event.investors.map(id => R.firmLink(id, true)).join(' · ')}</p>` : ''}</div><div class="proof">${R.source(event.url, event.src)}${event.auto ? `<span class="auto" title="${t('由程序从当日新闻提取，尚未复核', 'Extracted by software from the day’s news, not yet reviewed', '当日のニュースから自動抽出。未確認')}">${t('自动', 'Auto', '自動')}</span>` : ''}</div></li>`;
  R.lines = (events, options) => events.length ? `<ul class="lines">${events.map(event => R.line(event, options)).join('')}</ul>` : R.none();
  R.none = text => `<p class="blank">${esc(text || t('暂时没有符合条件的记录', 'Nothing matches yet', '該当する記録はありません'))}</p>`;
  R.heading = (title, note = '', tools = '') => `<header class="head"><div><h1>${esc(title)}</h1>${note ? `<p>${esc(note)}</p>` : ''}</div>${tools ? `<div class="tools">${tools}</div>` : ''}</header>`;
  R.pick = (key, label, options, chosen) => `<select data-pick="${key}" aria-label="${esc(label)}">${options.map(([value, text]) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
  R.onPick = act => all('[data-pick]').forEach(select => select.onchange = () => act(select.dataset.pick, select.value));

  R.nav = () => [
    [t('每天', 'Daily', '毎日'), [['today', 'sun', t('今日', 'Today', '今日')], ['musk', 'rocket', t('马斯克产业', 'Musk companies', 'マスク氏の事業')], ['news', 'newspaper', t('全部新闻', 'All news', 'すべてのニュース')], ['markets', 'candlestick-chart', t('股市与宏观', 'Markets', '市場・マクロ')]]],
    [t('产业', 'Industry', '産業'), [['hands', 'hand', t('灵巧手', 'Dexterous hands', 'ロボットハンド')], ['output', 'factory', t('产量与出货', 'Output', '生産・出荷')], ['adoption', 'map-pin-check', t('谁在用', 'Who uses them', '導入先')], ['funding', 'banknote', t('融资与上市', 'Funding', '資金調達')], ['sourcing', 'package', t('供应与零件', 'Supply', '部品供給')], ['plans', 'calendar-clock', t('计划跟踪', 'Plan tracker', '計画の追跡')]]],
    [t('资料', 'Reference', '資料'), [['companies', 'building-2', t('公司', 'Companies', '企業')], ['links', 'waypoints', t('公司往来', 'Connections', '企業のつながり')], ['compare', 'scale', t('并排看', 'Side by side', '並べて比較')], ['ledger', 'notebook-text', t('事件账本', 'Event ledger', 'イベント台帳')], ['method', 'badge-check', t('数据说明', 'How we work', 'データについて')]]]];
  R.label = key => R.nav().flatMap(([, rows]) => rows).find(([name]) => name === key)?.[2];

  function frame() {
    const here = location.hash.split('/')[1] || 'today';
    $('#find').innerHTML = `${icon('search')}<span>${t('搜索', 'Search', '検索')}</span><kbd>${/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl '}K</kbd>`;
    $('#menu').innerHTML = R.nav().map(([title, rows]) => `<h2>${title}</h2>${rows.map(([key, glyph, text]) => `<a href="#/${key}"${key === here ? ' aria-current="page"' : ''}>${icon(glyph)}${text}</a>`).join('')}`).join('');
    $('#prefs').innerHTML = `<div class="choice" role="group" aria-label="Language">${[['zh', '中文'], ['en', 'EN'], ['ja', '日本語']].map(([code, text]) => `<button data-lang="${code}" aria-pressed="${code === R.lang}">${text}</button>`).join('')}</div><div class="choice" role="group" aria-label="${t('外观', 'Appearance', '外観')}">${[['light', 'sun', t('浅色', 'Light', 'ライト')], ['dark', 'moon', t('深色', 'Dark', 'ダーク')], ['auto', 'monitor', t('跟随系统', 'System', '自動')]].map(([mode, glyph, text]) => `<button data-mode="${mode}" aria-pressed="${mode === R.mode}" title="${text}" aria-label="${text}">${icon(glyph)}</button>`).join('')}</div>`;
    $('#barFind').setAttribute('aria-label', t('搜索', 'Search', '検索'));
    $('#barMenu').setAttribute('aria-label', t('菜单', 'Menu', 'メニュー'));
    document.documentElement.lang = LOCALE[R.lang];
  }
  const shadeOff = () => { document.body.classList.remove('open'); $('#shade').hidden = true; $('#barMenu').setAttribute('aria-expanded', 'false'); };
  R.show = ({stay} = {}) => {
    const [, page = 'today', detail = ''] = location.hash.split('/'), known = R.pages[page] ? page : 'today';
    frame(); shadeOff();
    const title = R.pages[known](decodeURIComponent(detail));
    document.title = `${title || R.label(known) || ''} · Roboticy`;
    R.draw();
    if (!stay) { scrollTo(0, 0); $('#page').focus({preventScroll: true}); }
  };
  /* Stories older than a month are a second file, loaded when a page needs them. */
  let older;
  R.needAll = then => {
    if (R.full) return true;
    older ||= fetch('data/archive.json').then(reply => reply.ok ? reply.json() : Promise.reject(new Error(reply.status))).then(rows => { R.data.news.push(...rows); rows.forEach(row => R.story.set(row.id, row)); R.full = true; }).catch(error => { older = null; console.warn('archive', error.message); });
    const at = location.hash;
    older.then(() => { if (R.full && location.hash === at) { then(); R.draw(); } });
    return false;
  };
  document.addEventListener('click', event => {
    const hit = query => event.target.closest?.(query);
    const lang = hit('button[data-lang]'), mode = hit('button[data-mode]'), save = hit('[data-save]');
    if (lang) { R.lang = lang.dataset.lang; keep('lang', R.lang); const url = new URL(location); url.searchParams.delete('lang'); history.replaceState(null, '', url); R.show({stay: true}); }
    if (mode) { R.mode = mode.dataset.mode; keep('mode', R.mode); paint(); frame(); R.draw(); }
    if (save) { const id = save.dataset.save; R.saved.has(id) ? R.saved.delete(id) : R.saved.add(id); keep('saved', [...R.saved].join(' ')); save.setAttribute('aria-pressed', R.saved.has(id)); }
    if (hit('#barMenu')) { const open = document.body.classList.toggle('open'); $('#shade').hidden = !open; $('#barMenu').setAttribute('aria-expanded', open); }
    if (event.target.id === 'shade') shadeOff();
    if (hit('#find') || hit('#barFind')) finder();
  });
  const paint = () => { document.documentElement.dataset.mode = R.mode === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : R.mode; };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);

  /* Search across pages, companies, ledger events and stories in all three languages. */
  const box = $('#finder'), field = $('input', box);
  let cursor = 0;
  function seek() {
    const words = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean), fits = (...texts) => { const hay = texts.join(' ').toLowerCase(); return words.every(word => hay.includes(word)); };
    const values = object => Object.values(object || {});
    const blocks = [
      [t('公司', 'Companies', '企業'), R.data.companies.filter(firm => words.length && fits(...values(firm.name), firm.id)).sort((a, b) => R.eventsOf(b.id).length - R.eventsOf(a.id).length).slice(0, 6).map(firm => [`#/company/${firm.id}`, R.badge(firm.id) + esc(say(firm.name))])],
      [t('页面', 'Pages', 'ページ'), R.nav().flatMap(([, rows]) => rows).filter(([key, , text]) => !words.length || fits(key, text)).slice(0, words.length ? 4 : 14).map(([key, glyph, text]) => [`#/${key}`, icon(glyph) + text])],
      [t('新闻', 'News', 'ニュース'), words.length ? R.data.news.filter(story => !story.dup && fits(...values(story.title), ...values(story.sum), story.src)).slice(0, 8).map(story => [`#/story/${story.id}`, `<span>${esc(say(story.title))}</span><small>${R.day(story.d)}</small>`]) : []],
      [t('事件', 'Events', 'イベント'), words.length ? R.data.events.filter(event => fits(...values(event.text), ...event.cos.flatMap(id => values(R.firm.get(id)?.name)))).slice(0, 6).map(event => [`#/company/${event.cos[0]}`, `<span>${esc(say(event.text))}</span><small>${R.day(event.d)}</small>`]) : []]];
    let index = -1;
    $('#found').innerHTML = blocks.filter(([, rows]) => rows.length).map(([title, rows]) => `<h3>${title}</h3>${rows.map(([href, html]) => `<a role="option" href="${esc(href)}" aria-selected="${++index === cursor}">${html}</a>`).join('')}`).join('') || R.none();
    R.draw();
  }
  function finder() {
    if (!R.data || box.open) return;
    shadeOff(); field.value = ''; cursor = 0; field.placeholder = t('公司、新闻、事件或页面', 'Company, story, event or page', '企業、ニュース、イベント、ページ');
    field.setAttribute('aria-label', field.placeholder); box.showModal(); seek(); R.needAll(seek);
  }
  field.oninput = () => { cursor = 0; seek(); };
  box.onclick = event => { if (event.target === box || event.target.closest('a')) box.close(); };
  addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); box.open ? box.close() : finder(); }
    if (event.key === 'Escape' && !box.open) shadeOff();
    if (!box.open || event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); box.close(); return; }
    const rows = all('a', box);
    if (['ArrowDown', 'ArrowUp'].includes(event.key) && rows.length) { event.preventDefault(); rows[cursor]?.setAttribute('aria-selected', 'false'); cursor = (cursor + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; rows[cursor].setAttribute('aria-selected', 'true'); rows[cursor].scrollIntoView({block: 'nearest'}); }
    if (event.key === 'Enter' && rows[cursor]) { event.preventDefault(); rows[cursor].click(); }
  });

  addEventListener('DOMContentLoaded', async () => {
    paint();
    try {
      const reply = await fetch('data/catalog.json', {cache: 'no-cache'});
      if (!reply.ok) throw new Error(reply.status);
      R.data = await reply.json();
      R.industry = R.data.events.filter(event => !event.side);
      R.data.companies.forEach(firm => R.firm.set(firm.id, firm));
      R.data.news.forEach(story => R.story.set(story.id, story));
      addEventListener('hashchange', () => R.show());
      R.show();
    } catch (error) {
      console.error(error);
      $('#page').innerHTML = `<p class="blank">${t('数据暂时没有载入，请稍后刷新。', 'The data did not load. Please refresh in a moment.', 'データを読み込めませんでした。しばらくして再読み込みしてください。')}</p>`;
    }
  });
})();
