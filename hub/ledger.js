/* Roboticy: pages built from our own event ledger. */
'use strict';
(() => {
  const {$, t, esc, say, icon} = R;
  const only = (...kinds) => R.industry.filter(event => kinds.includes(event.kind));
  const bar = (share, group) => `<span class="bar"><i data-group="${esc(group)}" style="width:${Math.max(1, share * 100).toFixed(1)}%"></i></span>`;
  const gather = (rows, key) => rows.reduce((map, row) => { const name = key(row); map.has(name) ? map.get(name).push(row) : map.set(name, [row]); return map; }, new Map());
  const block = (title, html, note = '') => `<section class="block"><h2>${esc(title)}</h2>${note ? `<p class="hint">${esc(note)}</p>` : ''}${html}</section>`;

  R.pages.hands = () => {
    const makers = R.data.companies.filter(firm => firm.group === 'hand').map(firm => ({firm, events: R.eventsOf(firm.id)})).sort((a, b) => b.events.length - a.events.length);
    const size = makers.map(({firm, events}) => events.find(event => event.kind === 'volume' && event.count && /hand/i.test(event.unit)) || null).filter(Boolean).sort((a, b) => b.count - a.count);
    const card = ({firm, events}) => { const top = R.worth(firm.id), latest = events[0]; return `<a class="card" href="#/company/${firm.id}">${R.badge(firm.id, true)}<div><h3>${esc(say(firm.name))}</h3><small>${esc(R.place(firm.cc))}${top ? ` · ${t('估值', 'valued at', '評価額')} ${R.money(top.value.usd)}` : ''}</small><p>${latest ? esc(say(latest.text)) : ''}</p></div></a>`; };
    const news = R.data.news.filter(story => story.topic === 'hands' && !story.dup).slice(0, 12), others = R.industry.filter(event => event.part === 'hand' || ['joyson', 'zhaowei', 'samsung', 'lginnotek'].includes(event.cos[0]) && event.kind === 'launch');
    $('#page').innerHTML = `${R.heading(R.label('hands'), t('灵巧手、夹爪和触觉：谁在做、做了多少、卖给谁', 'Hands, grippers and touch: who makes them, how many, and for whom', 'ハンド、グリッパー、触覚。誰が、どれだけ、誰に向けて作るか'))}
      ${block(t('已披露的交付数量', 'Disclosed deliveries', '公表された納入数'), `<ul class="bars">${size.map(event => `<li>${R.firmLink(event.cos[0])}${bar(event.count / size[0].count, 'hand')}<b>${R.count(event.count)}</b><small>${period(event)} · ${R.source(event.url, event.src)}</small></li>`).join('')}</ul>`, t('各家统计口径和截止时间不同，不宜直接排名。', 'Companies count differently and at different dates, so this is not a ranking.', '集計方法と時点が異なるため、順位ではありません。'))}
      ${block(t('厂商', 'Makers', 'メーカー'), `<div class="cards">${makers.filter(({events}) => events.length).map(card).join('')}</div>${makers.some(({events}) => !events.length) ? `<p class="also-list">${t('也在关注', 'Also followed', 'ほかに注目')} ${makers.filter(({events}) => !events.length).map(({firm}) => R.firmLink(firm.id)).join('')}</p>` : ''}`)}
      ${block(t('灵巧手用在哪里、谁也在做', 'Where hands go, and who else builds them', 'ハンドの採用先と新規参入'), R.lines(others))}
      ${block(t('最新报道', 'Latest reports', '最新の報道'), `<div class="two">${news.map(story => R.item(story)).join('')}</div>`)}`;
  };

  function period(event) {
    const fixed = {cumulative: t('累计', 'to date', '累計'), 'conditional orders': t('有条件订单', 'conditional orders', '条件付き受注')}[event.period];
    return esc(fixed || event.period || R.day(event.d));
  }
  const UNIT = {humanoid: ['人形机器人', 'humanoids', 'ヒューマノイド'], robot: ['机器人', 'robots', 'ロボット'], 'full-size humanoid': ['全尺寸人形', 'full-size humanoids', 'フルサイズ機'], 'industrial humanoid': ['工业人形', 'industrial humanoids', '産業用ヒューマノイド'], hand: ['灵巧手', 'hands', 'ハンド'], 'service robot': ['服务机器人', 'service robots', 'サービスロボット'], 'personal robot': ['个人机器人', 'personal robots', '個人向けロボット'], 'M1 home humanoid': ['家用人形 M1', 'M1 home humanoids', '家庭向け M1'], 'robot joint module': ['机器人动力模组', 'robot power modules', 'ロボット駆動モジュール'], 'industrial robot': ['工业机器人', 'industrial robots', '産業用ロボット'], 'tactile sensor': ['触觉传感器', 'tactile sensors', '触覚センサー'], 'adaptive gripper': ['自适应夹爪', 'adaptive grippers', '適応グリッパー'], vehicle: ['辆车', 'vehicles', '台（車）'], launch: ['次发射', 'launches', '回（打ち上げ）'], participant: ['名植入者', 'implant participants', '名（参加者）'], 'Journey chip': ['征程芯片', 'Journey chips', 'Journey チップ']};
  const unit = event => esc(UNIT[event.unit] ? t(...UNIT[event.unit]) : event.unit || '');
  R.pages.output = () => {
    const shares = R.data.shares, rows = only('volume').filter(event => event.count), rest = 100 - shares.rows.reduce((sum, [, share]) => sum + share, 0), max = shares.rows[0][1];
    $('#page').innerHTML = `${R.heading(R.label('output'), t('造出来多少、交付多少，以及数字是谁说的', 'How many were built or shipped, and who is counting', '何台つくり、何台出荷したか。数字の出どころも記載'))}
      ${block(t(`${shares.period} 人形机器人出货份额`, `Humanoid shipments, ${shares.period}`, `ヒューマノイド出荷シェア ${shares.period}`), `<ul class="bars">${shares.rows.map(([id, share]) => `<li>${R.firmLink(id)}${bar(share / max, 'robot')}<b>${share}%</b></li>`).join('')}<li><span class="firm"><span>${t('其他', 'Others', 'その他')}</span></span>${bar(rest / max, 'user')}<b>${rest.toFixed(1)}%</b></li></ul>`, t(`全球单季超过 ${R.count(shares.total)} 台，${shares.by} 统计`, `More than ${R.count(shares.total)} units worldwide, counted by ${shares.by}`, `世界で四半期${R.count(shares.total)}台超、${shares.by} 調べ`))}<p class="cite">${R.source(shares.url, shares.src)}</p>
      ${block(t('公司披露与第三方统计', 'Company figures and outside counts', '会社発表と第三者集計'), `<div class="scroll"><table><thead><tr><th>${t('公司', 'Company', '企業')}</th><th class="n">${t('数量', 'Units', '数量')}</th><th>${t('产品', 'Product', '製品')}</th><th>${t('期间', 'Period', '期間')}</th><th>${t('数字来自', 'Counted by', '集計元')}</th><th>${t('出处', 'Source', '出典')}</th></tr></thead><tbody>${rows.map(event => `<tr><td>${R.firmLink(event.cos[0])}</td><td class="n"><b>${R.count(event.count)}</b></td><td>${unit(event)}</td><td>${period(event)}</td><td>${event.by === 'press' ? t('媒体报道', 'Press', '報道') : esc(event.by || '—')}</td><td>${R.source(event.url, event.src)}</td></tr>`).join('')}</tbody></table></div>`, t('同一家公司可能有不同口径的数字，这里并列保留，不替它们取舍。', 'One company can have several figures on different bases. We keep them side by side.', '同じ企業でも基準の違う数字があり、そのまま併記しています。'))}
      ${block(t('工厂、产线与训练场', 'Plants, lines and training sites', '工場・ライン・訓練施設'), R.lines(only('site')))}`;
  };

  R.pages.adoption = () => {
    const rows = only('deploy'), places = gather(rows, event => event.cos[1] || ''), named = [...places].filter(([id]) => id).sort((a, b) => b[1].length - a[1].length || b[1][0].d.localeCompare(a[1][0].d));
    $('#page').innerHTML = `${R.heading(R.label('adoption'), t('机器人走进了哪些工厂、仓库和门店', 'The factories, warehouses and shops robots have reached', 'ロボットが入った工場、倉庫、店舗'))}
      <div class="sites">${named.map(([id, events]) => `<section class="panel"><h2>${R.firmLink(id)}<small>${esc(R.place(R.firm.get(id).cc))}</small></h2>${events.map(event => `<div class="visit">${R.firmLink(event.cos[0])}<p>${esc(say(event.text))}</p><small>${R.day(event.d)} · ${R.source(event.url, event.src)}</small></div>`).join('')}</section>`).join('')}</div>
      ${places.get('') ? block(t('客户没有公开名称', 'Customer not named', '導入先は非公表'), R.lines(places.get(''))) : ''}
      ${block(t('已经结束的合作', 'Ended', '終了した取り組み'), R.lines(only('end')))}`;
  };

  let money = 'all';
  R.pages.funding = () => {
    const pool = money === 'venture' ? R.data.events : R.industry, rows = pool.filter(event => ['fund', 'list'].includes(event.kind)).filter(event => money === 'all' || R.firm.get(event.cos[0])?.group === money), sized = rows.filter(event => event.amount).sort((a, b) => b.amount.usd - a.amount.usd), year = R.data.asOf.slice(0, 4) - 1 + R.data.asOf.slice(4, 7);
    const recent = sized.filter(event => event.d.slice(0, 7) >= year), sum = recent.reduce((total, event) => total + event.amount.usd, 0), values = new Map();
    for (const event of pool) if (event.value && !values.has(event.cos[0]) && (money === 'all' || R.firm.get(event.cos[0])?.group === money)) values.set(event.cos[0], event);
    const ranked = [...values.values()].sort((a, b) => b.value.usd - a.value.usd).slice(0, 15);
    const scale = (usd, top) => Math.sqrt(usd / top);
    $('#page').innerHTML = `${R.heading(R.label('funding'), t('只记有出处的融资、上市和估值', 'Only rounds, listings and valuations with a source', '出典のある資金調達、上場、評価額だけを記録'), R.pick('group', t('类别', 'Group', '分類'), [['all', t('所有类别', 'All groups', '全分類')], ...Object.entries(R.data.groups).filter(([key]) => !['user', 'capital'].includes(key)).map(([key, label]) => [key, say(label)])], money))}
      <div class="facts"><div><b>${R.money(sum)}</b><span>${t('近 12 个月，已披露金额合计', 'disclosed in the past 12 months', '直近12か月の公表額合計')}</span></div><div><b>${recent.length}</b><span>${t('笔有具体金额', 'rounds with a stated amount', '件（金額公表）')}</span></div><div><b>${rows.filter(event => !event.amount && event.d.slice(0, 7) >= year).length}</b><span>${t('笔只说了“数亿元”等，没有计入', 'rounds without an exact amount, not counted', '件（金額非公表、合計に含まず）')}</span></div></div>
      <div class="duo even">${block(t('金额最大的几笔', 'Largest amounts', '金額の大きい調達'), `<ul class="bars">${sized.slice(0, 15).map(event => `<li>${R.firmLink(event.cos[0])}${bar(scale(event.amount.usd, sized[0].amount.usd), R.firm.get(event.cos[0])?.group)}<b>${R.money(event.amount.usd)}</b><small>${R.day(event.d)} · ${R.source(event.url, event.src)}</small></li>`).join('')}</ul>`)}${block(t('最近一次估值或市值', 'Latest valuation or market value', '直近の評価額・時価総額'), `<ul class="bars">${ranked.map(event => `<li>${R.firmLink(event.cos[0])}${bar(scale(event.value.usd, ranked[0].value.usd), R.firm.get(event.cos[0])?.group)}<b>${R.money(event.value.usd)}</b><small>${R.day(event.d)} · ${R.source(event.url, event.src)}</small></li>`).join('')}</ul>`)}</div>
      <p class="hint">${t(`条形长度按平方根缩放。外币按固定汇率折算：1 美元 = ${R.data.fx.CNY} 元人民币 = ${R.data.fx.JPY} 日元。市值不是实时行情。`, `Bars use a square-root scale. Converted at fixed rates: $1 = CNY ${R.data.fx.CNY} = JPY ${R.data.fx.JPY}. Market values are not live quotes.`, `棒の長さは平方根で調整。1ドル＝${R.data.fx.CNY}元＝${R.data.fx.JPY}円の固定レートで換算。時価総額はリアルタイムではありません。`)}</p>
      ${block(t('按时间', 'By date', '時系列'), R.lines(rows))}`;
    R.onPick((key, value) => { money = value; R.show({stay: true}); });
  };

  R.pages.sourcing = () => {
    const rows = only('supply'), by = gather(rows, event => event.part);
    $('#page').innerHTML = `${R.heading(R.label('sourcing'), t('谁给谁供什么，按零件分开看', 'Who supplies what to whom, part by part', '誰が誰に何を供給するか、部品ごとに整理'))}
      ${Object.entries(R.data.parts).filter(([key]) => by.has(key)).map(([key, label]) => block(say(label), `<ul class="flow">${by.get(key).map(event => `<li>${R.firmLink(event.cos[0])}${icon('arrow-right')}${event.cos.slice(1).map(id => R.firmLink(id)).join('')}<p>${esc(say(event.text))}</p><small>${R.day(event.d)} · ${R.source(event.url, event.src)}</small></li>`).join('')}</ul>`)).join('')}
      <p class="hint">${t('没有公开的供应关系不做猜测。名单类来源已在文字里注明。', 'Relationships that are not public are not guessed. List-based sources are noted in the text.', '公表されていない取引は推測しません。リスト由来の情報は本文に明記しています。')}</p>
      ${block(t('并购与入股', 'Acquisitions and stakes', '買収と出資'), R.lines(only('deal', 'stake')))}`;
  };

  R.pages.plans = () => {
    const month = R.data.asOf.slice(0, 7), half = (() => { const date = new Date(R.data.asOf); date.setUTCMonth(date.getUTCMonth() + 6); return date.toISOString().slice(0, 7); })();
    const rows = R.industry.filter(event => event.due).sort((a, b) => a.due.localeCompare(b.due)), part = test => rows.filter(test);
    const shelf = (title, list, note) => list.length ? block(title, `<ul class="due wide">${list.map(event => `<li><b>${R.day(event.due)}</b><div>${event.cos.map(id => R.firmLink(id)).join('')}<p>${esc(say(event.text))}</p><small>${t('说于', 'stated', '発表')} ${R.day(event.d)} · ${R.source(event.url, event.src)}</small></div></li>`).join('')}</ul>`, note) : '';
    $('#page').innerHTML = `${R.heading(R.label('plans'), t('公司说过要做的事，到期后对照有没有做到', 'What companies said they would do, checked when the date arrives', '企業が掲げた計画を、期限が来たら照合'))}
      ${shelf(t('已过期，等待核对', 'Past due, to be checked', '期限超過・確認待ち'), part(event => event.due < month), t('到了日期不等于没有做到，只表示我们还没有记录到结果。', 'Past due does not mean missed. We have not yet recorded the outcome.', '期限超過は未達を意味しません。結果をまだ記録していない状態です。'))}${shelf(t('六个月内', 'Within six months', '6か月以内'), part(event => event.due >= month && event.due <= half))}${shelf(t('更晚', 'Later', 'それ以降'), part(event => event.due > half))}`;
  };

  const look = {group: 'all', cc: 'all', order: 'events', text: ''};
  R.pages.companies = () => {
    const places = [...new Set(R.data.companies.map(firm => firm.cc))].sort((a, b) => R.place(a).localeCompare(R.place(b)));
    const tools = `<input type="search" id="within" value="${esc(look.text)}" placeholder="${t('公司名', 'Company name', '企業名')}" aria-label="${t('公司名', 'Company name', '企業名')}">${R.pick('group', t('类别', 'Group', '分類'), [['all', t('所有类别', 'All groups', '全分類')], ...Object.entries(R.data.groups).map(([key, label]) => [key, say(label)])], look.group)}${R.pick('cc', t('地区', 'Region', '地域'), [['all', t('所有地区', 'Any region', '全地域')], ...places.map(code => [code, R.place(code)])], look.cc)}${R.pick('order', t('排序', 'Order', '並び順'), [['events', t('按事件多少', 'Most events', 'イベント数')], ['value', t('按估值', 'Valuation', '評価額')], ['name', t('按名称', 'Name', '名前')]], look.order)}`;
    $('#page').innerHTML = `${R.heading(R.label('companies'), '', tools)}<div id="stream"></div>`;
    const fill = () => {
      const needle = look.text.toLowerCase(), pool = R.data.companies.filter(firm => (look.cc === 'all' || firm.cc === look.cc) && (!needle || Object.values(firm.name).join(' ').toLowerCase().includes(needle)));
      const score = {events: firm => -R.eventsOf(firm.id).length, value: firm => -(R.worth(firm.id)?.value.usd || 0), name: () => 0}[look.order];
      const spread = [...gather(pool.filter(firm => look.group === 'all' || firm.group === look.group), firm => firm.cc)].sort((a, b) => b[1].length - a[1].length);
      $('#stream').innerHTML = `<div class="spread">${spread.slice(0, 8).map(([code, list]) => `<button data-cc="${code}" aria-pressed="${look.cc === code}">${esc(R.place(code))} <b>${list.length}</b></button>`).join('')}</div>${Object.entries(R.data.groups).filter(([key]) => look.group === 'all' || key === look.group).map(([key, label]) => { const list = pool.filter(firm => firm.group === key).sort((a, b) => score(a) - score(b) || R.name(a.id).localeCompare(R.name(b.id))); return list.length ? `<section class="block"><h2><i class="dot" data-group="${key}"></i>${esc(say(label))} <small>${list.length}</small></h2><div class="roster">${list.map(firm => { const top = R.worth(firm.id), total = R.eventsOf(firm.id).length; return `<a href="#/company/${firm.id}">${R.badge(firm.id)}<span><b>${esc(say(firm.name))}</b><small>${esc([say(firm.city), R.place(firm.cc)].filter(Boolean).join(R.lang === 'en' ? ', ' : ' · '))}</small></span><em>${top ? R.money(top.value.usd) : total ? t(`${total} 条`, `${total} event${total > 1 ? 's' : ''}`, `${total}件`) : ''}</em></a>`; }).join('')}</div></section>` : ''; }).join('') || R.none()}`;
      R.all('[data-cc]').forEach(button => button.onclick = () => { look.cc = look.cc === button.dataset.cc ? 'all' : button.dataset.cc; $('[data-pick=cc]').value = look.cc; fill(); });
    };
    R.onPick((key, value) => { look[key] = value; fill(); });
    $('#within').oninput = event => { look.text = event.target.value; fill(); };
    fill();
  };

  R.pages.company = id => {
    const firm = R.firm.get(id);
    if (!firm) { $('#page').innerHTML = R.none(); return; }
    const events = R.eventsOf(id), top = R.worth(id), raised = R.raised(id), output = events.find(event => event.kind === 'volume' && event.cos[0] === id && event.count), stories = R.data.news.filter(story => story.cos?.includes(id) && !story.dup);
    if (!R.full) R.needAll(() => R.show({stay: true}));
    const fact = (value, label) => value ? `<div><b>${value}</b><span>${label}</span></div>` : '';
    $('#page').innerHTML = `<header class="profile">${R.badge(id, true)}<div><h1>${esc(say(firm.name))}</h1><p><i class="dot" data-group="${firm.group}"></i>${esc(say(R.data.groups[firm.group]))} · ${esc([say(firm.city), R.place(firm.cc)].filter(Boolean).join(R.lang === 'en' ? ', ' : ' · '))}${firm.founded ? ` · ${t(`${firm.founded} 年成立`, `founded ${firm.founded}`, `${firm.founded}年設立`)}` : ''}</p><p class="links">${firm.site ? R.source(firm.site, new URL(firm.site).hostname.replace(/^www\./, '')) : ''}${firm.ref ? R.source(firm.ref, 'Wikidata') : ''}</p></div><a class="button quiet" href="#/compare/${id}">${icon('scale')}${t('并排看', 'Compare', '比較')}</a></header>
      <div class="facts">${fact(top && R.money(top.value.usd), t(`估值 / 市值，${top ? R.day(top.d) : ''}`, `valuation or market value, ${top ? R.day(top.d) : ''}`, `評価額・時価総額 ${top ? R.day(top.d) : ''}`))}${fact(raised && R.money(raised), t('账本内融资合计', 'raised, as recorded here', '台帳に記録した調達額'))}${fact(output && R.count(output.count), output ? `${unit(output)} · ${period(output)}` : '')}${fact(stories.length, t('篇新闻', 'stories', '件のニュース'))}</div>
      ${events.length ? block(t('事件', 'Events', 'イベント'), R.lines(events)) : `<p class="blank">${t('还没有入账的事件，先看新闻。', 'No ledger events yet. See the news below.', '台帳のイベントはまだありません。下のニュースをご覧ください。')}</p>`}
      ${events.some(event => event.cos.length > 1) ? `<p><a class="button quiet" href="#/links/${id}">${icon('waypoints')}${t('看它和谁有往来', 'See its connections', 'つながりを見る')}</a></p>` : ''}
      ${block(t('新闻', 'News', 'ニュース'), stories.slice(0, 20).map(story => R.item(story)).join('') || R.none())}`;
    return say(firm.name);
  };

  /* One company in the middle, everyone it deals with around it. Selecting a neighbour moves the centre. */
  const TIES = ['supply', 'team', 'deploy', 'deal', 'stake', 'fund', 'site', 'end'];
  R.pages.links = id => {
    const degree = new Map();
    const ties = R.data.events.flatMap(event => TIES.includes(event.kind) ? [event.cos[1], ...(event.investors || [])].filter(Boolean).map(other => ({a: event.cos[0], b: other, event})) : []);
    ties.forEach(({a, b}) => { for (const [from, to] of [[a, b], [b, a]]) degree.set(from, (degree.get(from) || new Set()).add(to)); });
    const busy = [...degree].sort((a, b) => b[1].size - a[1].size).map(([key]) => key), centre = degree.has(id) ? id : busy[0], mine = ties.filter(({a, b}) => a === centre || b === centre);
    const around = [...gather(mine, ({a, b}) => a === centre ? b : a)].sort((a, b) => TIES.indexOf(a[1][0].event.kind) - TIES.indexOf(b[1][0].event.kind));
    const narrow = innerWidth < 700, tight = around.length > (narrow ? 9 : 16), W = narrow ? 360 : 860, H = narrow ? 520 : 600, rx = W / 2 - (narrow ? 46 : 95), ry = H / 2 - 52;
    const spot = index => { const angle = index / around.length * Math.PI * 2 - Math.PI / 2, pull = tight && index % 2 ? .62 : 1; return [W / 2 + Math.cos(angle) * rx * pull, H / 2 + Math.sin(angle) * ry * pull]; };
    const clip = (text, limit) => { let width = 0, out = ''; for (const letter of text) { width += /[\u3040-\uffef]/.test(letter) ? 2 : 1; if (width > limit) return out + '…'; out += letter; } return out; };
    $('#page').innerHTML = `${R.heading(R.label('links'), t('选一家公司，看它的供应商、客户、伙伴和股东', 'Pick a company to see its suppliers, customers, partners and owners', '企業を選ぶと、供給元・顧客・提携先・株主が分かります'), `<select id="centre" aria-label="${t('公司', 'Company', '企業')}">${busy.slice().sort((a, b) => R.name(a).localeCompare(R.name(b))).map(key => `<option value="${key}"${key === centre ? ' selected' : ''}>${esc(R.name(key))} (${degree.get(key).size})</option>`).join('')}</select>`)}
      <div class="star"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(R.name(centre))}">${around.map(([, list], index) => { const [x, y] = spot(index); return `<line x1="${W / 2}" y1="${H / 2}" x2="${x}" y2="${y}" data-kind="${list[0].event.kind}"/>`; }).join('')}${around.map(([key, list], index) => { const [x, y] = spot(index); return `<a href="#/links/${key}" aria-label="${esc(R.name(key))}"><circle cx="${x}" cy="${y}" r="7" data-group="${esc(R.firm.get(key)?.group)}"/><text x="${x}" y="${y + 23}">${esc(clip(R.name(key), narrow ? tight && index % 2 ? 8 : 12 : 22))}</text><text class="tie" x="${x}" y="${y - 13}">${esc(say(R.data.kinds[list[0].event.kind]))}</text></a>`; }).join('')}<circle class="hub" cx="${W / 2}" cy="${H / 2}" r="${narrow ? 36 : 46}"/><text class="hubname" x="${W / 2}" y="${H / 2 + 5}">${esc(clip(R.name(centre), narrow ? 10 : 14))}</text></svg></div>
      <div class="spread">${busy.slice(0, 12).map(key => `<a href="#/links/${key}"${key === centre ? ' aria-current="true"' : ''}>${esc(R.name(key))} <b>${degree.get(key).size}</b></a>`).join('')}</div>
      ${block(t(`${R.name(centre)} 的往来记录`, `${R.name(centre)}: the record`, `${R.name(centre)} の取引記録`), R.lines([...new Set(mine.map(({event}) => event))]))}<p><a class="button quiet" href="#/company/${centre}">${t('公司资料', 'Company page', '企業ページ')}</a></p>`;
    $('#centre').onchange = event => location.hash = '#/links/' + event.target.value;
  };

  let side = ['unitree', 'agibot', 'figure'];
  R.pages.compare = id => {
    if (R.firm.has(id) && !side.includes(id)) side = [...side.slice(-3), id];
    const last = (key, kind) => R.data.events.find(event => event.cos[0] === key && event.kind === kind), cell = event => event ? `${esc(say(event.text))}<small>${R.day(event.d)} · ${R.source(event.url, event.src)}</small>` : '<span class="nil">—</span>';
    const row = (label, get) => `<tr><th scope="row">${label}</th>${side.map(key => `<td>${get(key)}</td>`).join('')}</tr>`;
    $('#page').innerHTML = `${R.heading(R.label('compare'), t('最多四家，数字都来自事件账本', 'Up to four companies, all figures from the ledger', '最大4社。数字はすべてイベント台帳から'), `<select id="add" aria-label="${t('加一家公司', 'Add a company', '企業を追加')}"><option value="">${t('加一家公司', 'Add a company', '企業を追加')}</option>${Object.entries(R.data.groups).map(([key, label]) => `<optgroup label="${esc(say(label))}">${R.data.companies.filter(firm => firm.group === key && !side.includes(firm.id) && R.eventsOf(firm.id).length).map(firm => `<option value="${firm.id}">${esc(say(firm.name))}</option>`).join('')}</optgroup>`).join('')}</select>`)}
      ${side.length ? `<div class="scroll"><table class="versus"><thead><tr><th></th>${side.map(key => `<th>${R.firmLink(key)}<button data-drop="${key}" aria-label="${t('移除', 'Remove', '削除')} ${esc(R.name(key))}">${icon('x')}</button></th>`).join('')}</tr></thead><tbody>
      ${row(t('所在地', 'Based in', '所在地'), key => { const firm = R.firm.get(key); return esc([say(firm.city), R.place(firm.cc)].filter(Boolean).join(R.lang === 'en' ? ', ' : ' · ')); })}${row(t('成立', 'Founded', '設立'), key => R.firm.get(key).founded || '—')}${row(t('估值 / 市值', 'Valuation', '評価額・時価総額'), key => { const top = R.worth(key); return top ? `<b>${R.money(top.value.usd)}</b><small>${R.day(top.d)}</small>` : '—'; })}${row(t('账本内融资', 'Raised (recorded)', '記録済みの調達額'), key => R.raised(key) ? `<b>${R.money(R.raised(key))}</b>` : '—')}
      ${[['volume', t('产量与出货', 'Output', '生産・出荷')], ['deploy', t('最新落地', 'Latest deployment', '直近の導入')], ['launch', t('最新发布', 'Latest launch', '直近の発表')], ['team', t('最新合作', 'Latest partnership', '直近の提携')], ['plan', t('最近说的计划', 'Latest stated plan', '直近の計画')], ['result', t('最新业绩', 'Latest results', '直近の業績')]].map(([kind, label]) => row(label, key => cell(last(key, kind)))).join('')}${row(t('关联新闻', 'Stories', '関連ニュース'), key => R.data.news.filter(story => story.cos?.includes(key) && !story.dup).length)}</tbody></table></div>` : R.none(t('先加一家公司', 'Add a company to begin', '企業を追加してください'))}`;
    $('#add').onchange = event => { side = [...side.slice(-3), event.target.value]; history.replaceState(null, '', '#/compare'); R.show({stay: true}); };
    R.all('[data-drop]').forEach(button => button.onclick = () => { side = side.filter(key => key !== button.dataset.drop); history.replaceState(null, '', '#/compare'); R.show({stay: true}); });
    if (!R.full) R.needAll(() => R.show({stay: true}));
  };

  let kind = 'all';
  R.pages.ledger = () => {
    const rows = R.data.events.filter(event => kind === 'all' || event.kind === kind), months = gather(rows, event => event.d.slice(0, 7));
    $('#page').innerHTML = `${R.heading(R.label('ledger'), t('每条一件事、一个日期、一个原文出处', 'One fact, one date and one original source per line', '1行に1つの事実、日付、原典'), R.pick('kind', t('类型', 'Kind', '種類'), [['all', t('所有类型', 'All kinds', '全種類')], ...Object.entries(R.data.kinds).map(([key, label]) => [key, `${say(label)} ${R.data.events.filter(event => event.kind === key).length}`])], kind))}${[...months].map(([month, list]) => block(R.day(month), R.lines(list))).join('') || R.none()}`;
    R.onPick((key, value) => { kind = value; R.show({stay: true}); });
  };

  R.pages.method = () => {
    const when = value => value ? new Date(value).toLocaleString({zh: 'zh-CN', en: 'en-US', ja: 'ja-JP'}[R.lang], {dateStyle: 'medium', timeStyle: 'short'}) : '—';
    const late = (feed, hours) => !feed?.checked_at || Date.now() - Date.parse(feed.checked_at) > hours * 36e5;
    const state = (feed, hours) => late(feed, hours) ? t('更新晚了', 'Late', '遅延') : feed.state === 'ok' ? t('正常', 'On time', '正常') : t('部分栏目不足', 'Some sections short', '一部の欄が不足');
    const point = (title, text) => `<section><h2>${title}</h2><p>${text}</p></section>`, auto = R.data.events.filter(event => event.auto).length;
    $('#page').innerHTML = `${R.heading(R.label('method'), t(`${R.data.companies.length} 家机构 · ${R.data.events.length} 条事件 · ${R.data.news.length + (R.full ? 0 : R.data.archive)} 篇新闻`, `${R.data.companies.length} organisations · ${R.data.events.length} events · ${R.data.news.length + (R.full ? 0 : R.data.archive)} stories`, `${R.data.companies.length}組織 · ${R.data.events.length}件のイベント · ${R.data.news.length + (R.full ? 0 : R.data.archive)}本のニュース`))}<div class="prose">
      ${point(t('新闻从哪里来', 'Where the news comes from', 'ニュースの出どころ'), t('程序每天读取公开报道的正文，写成摘要，并保留原文链接。摘要只概括原文，不给投资建议。', 'Each day software reads the text of public reports, writes a summary and keeps the link. Summaries restate the article and give no investment advice.', '公開記事の本文を毎日プログラムで読み取り、要約と原文リンクを残します。要約は記事の内容だけで、投資助言ではありません。'))}
      ${point(t('账本怎么记', 'How the ledger works', '台帳のつけ方'), t('账本里的每件事都来自我们收录的报道，配一个日期和一个出处。报道没说具体日期时，用报道日期。公司说的计划单独记，不当成已经做到。', 'Every event comes from a report we have read, with one date and one source. When no date is given we use the report date. Plans are kept apart from results.', 'すべてのイベントは収録した報道に基づき、日付と出典を付けています。日付の記載がない場合は報道日を使います。計画は実績と分けて記録します。'))}
      ${point(t('自动补充的事件', 'Automatic additions', '自動で追加されるイベント'), t(`每天的程序会从当天新闻里提取新事件。数字、日期或公司对不上原文的会被拒收，通过的标“自动”，表示还没有复核。目前有 ${auto} 条。`, `A daily run extracts new events. Any figure, date or company that does not match the article is rejected. Accepted ones are marked “Auto” until reviewed. There are ${auto} now.`, `毎日、当日のニュースから新しいイベントを抽出します。数字・日付・企業が原文と合わないものは除外し、残ったものには確認が済むまで「自動」と表示します。現在${auto}件です。`))}
      ${point(t('没有的就空着', 'Gaps stay empty', '不明な点は空欄'), t('账本从 2026 年 6 月以后的报道开始建，更早的历史不完整。没有出处的估值、供应关系和人数，我们不填也不估。', 'The ledger is built from reports since June 2026, so earlier history is incomplete. Valuations, suppliers and other facts without a source are left out.', '台帳は2026年6月以降の報道から作成しており、それ以前の履歴は不完全です。出典のない評価額や取引関係は記載も推定もしません。'))}
      ${point(t('基本资料与标志', 'Basic facts and logos', '基本情報とロゴ'), t('成立年份和总部部分取自 Wikidata（CC0），公司页附有链接。标志取自各公司官网，仅用于识别，权利归各公司。', 'Founding years and headquarters partly come from Wikidata (CC0), linked on each page. Logos come from the companies’ own sites, identify them only, and belong to them.', '設立年と本社の一部は Wikidata（CC0）に基づき、企業ページにリンクを付けています。ロゴは各社の公式サイトから取得した識別用のもので、権利は各社に帰属します。'))}
      <section><h2>${t('更新情况', 'Update status', '更新状況')}</h2><div class="scroll"><table><tbody>${[['robot', 'AI Robot News', 36, '../latest.html'], ['hand', 'Dexterous Hand News', 36, '../dexterous-hand-news/latest.html'], ['musk', t('马斯克产业', 'Musk companies', 'マスク氏の事業'), 36, '#/musk'], ['market', 'Stock Market Daily', 30, 'https://roboticy.github.io/stock-market-daily/latest.html']].map(([key, name, hours, url]) => `<tr><th scope="row"><a href="${url}">${name}</a></th><td>${state(R.data.feeds[key], hours)}</td><td>${t('检查于', 'checked', '確認')} ${when(R.data.feeds[key]?.checked_at)}</td></tr>`).join('')}</tbody></table></div></section>
      <section><h2>${t('发现错误', 'Found a mistake', '誤りを見つけたら')}</h2><p><a href="https://github.com/Roboticy/ai-robot-news/issues" target="_blank" rel="noopener noreferrer">${t('在 GitHub 上告诉我们', 'Tell us on GitHub', 'GitHub でお知らせください')}</a></p></section></div><p class="copyright">© ${new Date().getFullYear()} Roboticy</p>`;
  };
})();
