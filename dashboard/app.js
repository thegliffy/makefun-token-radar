// Token Launch Radar — the page. No framework, no network: window.RADAR (data.js) is the whole dataset,
// rendered into #app. Hash routes: #/board?cat=&q=&tier=&sort=, #/protocol/<slug>, #/live, #/model.
(() => {
  'use strict';
  const R = window.RADAR;
  const root = document.getElementById('app');
  const bySlug = new Map(R.rows.map((r) => [r.slug, r]));

  /** Create an element: el('td.cls#id', {attr}, child|children|text). */
  function el(spec, props, kids) {
    const m = /^([a-z0-9]+)((?:[.#][\w-]+)*)$/i.exec(spec);
    const node = document.createElement(m ? m[1] : 'div');
    if (m) for (const part of m[2].matchAll(/([.#])([\w-]+)/g)) {
      if (part[1] === '.') node.classList.add(part[2]);
      else node.id = part[2];
    }
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'onclick') node.addEventListener('click', v);
      else if (k === 'oninput') node.addEventListener('input', v);
      else if (k === 'onchange') node.addEventListener('change', v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids === undefined ? [] : Array.isArray(kids) ? kids : [kids]) {
      if (kid === null || kid === undefined) continue;
      node.append(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return node;
  }

  /** $1.23b / $456m / $78.4k / $12 — compact dollars, always safe integers in. */
  function fmtUsd(v) {
    if (v === null || v === undefined) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}b`;
    if (a >= 1e6) return `$${(v / 1e6).toFixed(a >= 1e8 ? 0 : 1)}m`;
    if (a >= 1e3) return `$${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}k`;
    return `$${Math.round(v)}`;
  }
  function fmtPct(v) {
    if (v === null || v === undefined) return '—';
    return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'no listing day';
    if (days < 90) return `${days} days`;
    if (days < 730) return `${(days / 365.25).toFixed(1)} yr`;
    return `${(days / 365.25).toFixed(1)} yr`;
  }
  function changePill(v) {
    const cls = v === null || v === undefined ? 'flat' : v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'flat';
    return el(`span.pill.${cls}`, null, fmtPct(v));
  }
  function catChip(c) {
    return c === null ? el('span.cat.none', null, 'no category') : el('span.cat', null, c);
  }
  function chainsText(r) {
    if (r.chains.length === 0) return 'no chains listed';
    return r.chains.length > 3 ? `${r.chains.slice(0, 3).join(', ')} +${r.chains.length - 3}` : r.chains.join(', ');
  }

  // ---------- hash routing ----------
  const state = { view: 'board', slug: '', q: '', cat: '', tier: 'all', sort: 'rank', dir: -1 };
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'protocol' && parts[1] !== undefined && bySlug.has(decodeURIComponent(parts[1]))) {
      state.view = 'protocol';
      state.slug = decodeURIComponent(parts[1]);
    } else if (parts[0] === 'live') {
      state.view = 'live';
    } else if (parts[0] === 'model') {
      state.view = 'model';
    } else {
      state.view = 'board';
    }
    const p = new URLSearchParams(query ?? '');
    state.q = p.get('q') ?? '';
    state.cat = p.get('cat') ?? '';
    state.tier = p.get('tier') ?? 'all';
    state.sort = p.get('sort') ?? 'rank';
    state.dir = p.get('dir') === '1' ? 1 : -1;
  }
  function writeHash(patchQuery) {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    if (state.cat) q.set('cat', state.cat);
    if (state.tier !== 'all') q.set('tier', state.tier);
    if (state.sort !== 'rank') q.set('sort', state.sort);
    if (state.dir === 1) q.set('dir', '1');
    const qs = q.toString();
    const base = state.view === 'protocol' ? `#/protocol/${encodeURIComponent(state.slug)}` : state.view === 'board' ? '#/board' : `#/${state.view}`;
    const next = base + (qs ? `?${qs}` : '');
    if (location.hash !== next) {
      suppressHash = true;
      location.hash = next;
      suppressHash = false;
    }
    if (patchQuery) { /* filters live in the hash; nothing else to patch */ }
  }
  let suppressHash = false;
  addEventListener('hashchange', () => { if (!suppressHash) { parseHash(); render(); } });

  // ---------- derived rows ----------
  function filteredRows() {
    let rows = R.rows;
    if (state.tier === 'watch') rows = rows.filter((r) => r.watch);
    if (state.tier === 'early') rows = rows.filter((r) => !r.watch);
    if (state.cat) rows = rows.filter((r) => (r.category ?? '') === state.cat);
    if (state.q) {
      const q = state.q.toLowerCase();
      rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.slug.includes(q) || r.chains.some((c) => c.toLowerCase().includes(q)));
    }
    const key = { rank: (r) => r.rank, implied: (r) => r.implied_value_usd, tvl: (r) => r.tvl_usd, chg: (r) => r.change_7d ?? -1e9, age: (r) => r.age_days ?? -1, name: (r) => r.name }[state.sort] ?? ((r) => r.rank);
    const dir = state.sort === 'rank' ? 1 : state.dir;
    const sorted = [...rows];
    sorted.sort((a, b) => {
      const ka = key(a), kb = key(b);
      if (typeof ka === 'string') return dir * (ka < kb ? -1 : ka > kb ? 1 : 0);
      return dir * (ka - kb);
    });
    return sorted;
  }

  // ---------- header ----------
  function hero() {
    return el('header.hero', null, [
      el('div', null, [
        el('h1', null, ['Token Launch ', el('span.radar-word', null, 'Radar')]),
        el('p.tagline', null, `What would a pre-token protocol's token be worth today, if its record stayed as it is? Every row is priced from the snapshot's own numbers — TVL, seven-day growth, time on the radar, and the mcap/TVL the market already pays protocols of the same kind — and comes with a farm plan in dollars and minutes.`),
        el('div.chips', null, [
          el('span.chip', null, ['as of ', el('b', null, R.as_of)]),
          el('span.chip', null, [el('b', null, String(R.scanned)), 'protocols scanned']),
          el('span.chip.coral', null, [el('b', null, String(R.watchlist_size)), 'on the watchlist']),
          el('span.chip', null, [el('b', null, String(R.board_size)), 'ranked rows']),
          el('span.chip.teal', null, [el('b', null, String(R.early_size)), 'early, below the floor']),
        ]),
      ]),
      el('img', { src: 'img/hero.png', alt: 'Illustration: a radar sweep over stacks of coins with a launch rising past the needle.', width: 250, height: 190 }),
    ]);
  }
  function formulaStrip() {
    const m = R.model;
    return el('div.formula', null, [
      el('span', null, ['implied FDV = ']),
      el('span.k-tvl', null, 'TVL'), el('span', null, ' × '),
      el('span.k-ratio', null, `mcap/TVL benchmark (${R.global_ratio.toFixed(3)}× global, per-category where ≥${m.ratio_min_samples} live tokens)`), el('span', null, ' × '),
      el('span.k-growth', null, `growth (±${m.growth_weight * 100}% weight, clamped ${m.growth_floor}%…${m.growth_cap}%)`), el('span', null, ' × '),
      el('span.k-tenure', null, `tenure (${m.tenure_floor.toFixed(2)}…${(m.tenure_floor + m.tenure_range).toFixed(2)}, over ${m.tenure_days} days)`),
      el('span.note', null, `  —  model ${R.model_version}`),
    ]);
  }
  function tabs() {
    const mk = (id, label) => el(`button.tab`, { 'aria-selected': state.view === id || (id === 'board' && state.view === 'protocol') ? 'true' : 'false', onclick: () => { state.view = id; writeHash(); render(); } }, label);
    return el('nav.tabs', { role: 'tablist' }, [
      mk('board', 'Board'),
      mk('live', 'Live tokens'),
      mk('model', 'The model'),
    ]);
  }
  function footer() {
    return el('footer', null, [
      el('div', null, 'DefiLlama records are not proof: a row with no token means the record lists none — one may exist off it. The implied FDV is this radar\'s own claim, not make.fun\'s. The watchlist is a floor, never a ceiling: the early rows below it are the same species, priced by the same function.'),
      el('div.src', null, R.source),
    ]);
  }

  // ---------- board ----------
  function toolbar(rowsShown) {
    const cats = [...new Set(R.rows.map((r) => r.category ?? ''))].sort((a, b) => a === '' ? 1 : b === '' ? -1 : a.localeCompare(b));
    const search = el('input', { type: 'search', placeholder: 'Search name, slug or chain…', value: state.q, 'aria-label': 'Search the board', oninput: (e) => { state.q = e.target.value; writeHash(); renderKeepFocus(); } });
    const catSel = el('select', { 'aria-label': 'Filter by category', onchange: (e) => { state.cat = e.target.value; writeHash(); render(); } },
      [el('option', { value: '', selected: state.cat === '' }, 'All categories'),
        ...cats.map((c) => el('option', { value: c, selected: state.cat === c }, c === '' ? 'no category' : c))]);
    const tierSel = el('select', { 'aria-label': 'Filter by tier', onchange: (e) => { state.tier = e.target.value; writeHash(); render(); } }, [
      el('option', { value: 'all', selected: state.tier === 'all' }, 'Watchlist + early'),
      el('option', { value: 'watch', selected: state.tier === 'watch' }, '★ Watchlist only'),
      el('option', { value: 'early', selected: state.tier === 'early' }, 'Early (below floor) only'),
    ]);
    const clear = el('button.btn', { onclick: () => { state.q = ''; state.cat = ''; state.tier = 'all'; writeHash(); render(); } }, 'Clear filters');
    return el('div.toolbar', null, [search, catSel, tierSel, clear, el('span.count', null, `${rowsShown.length} of ${R.rows.length} rows`)]);
  }

  const COLS = [
    { id: 'rank', label: 'Rank', sortable: true },
    { id: 'name', label: 'Protocol', sortable: true },
    { id: 'cat', label: 'Category', sortable: false },
    { id: 'chains', label: 'Chains', sortable: false },
    { id: 'tvl', label: 'TVL', sortable: true, num: true },
    { id: 'chg', label: '7d', sortable: true, num: true },
    { id: 'age', label: 'On radar', sortable: true, num: true },
    { id: 'implied', label: 'Implied FDV', sortable: true, num: true },
  ];
  function sortArrow(c) {
    return state.sort === c ? el('span.arrow', null, state.dir === -1 ? ' ▼' : ' ▲') : null;
  }
  function boardTable(rows) {
    const maxImplied = Math.max(1, ...rows.map((r) => r.implied_value_usd));
    const head = el('tr', null, COLS.map((c) => el(`th${c.num ? '.num' : ''}${c.sortable ? '.sortable' : ''}`, c.sortable ? {
      onclick: () => {
        if (state.sort === c.id) state.dir = -state.dir;
        else { state.sort = c.id; state.dir = c.id === 'name' ? 1 : -1; }
        writeHash(); render();
      },
    } : null, [c.label, sortArrow(c)])));
    const body = rows.map((r) => el('tr', { tabindex: 0, role: 'link', 'aria-label': `${r.name}, rank ${r.rank}, implied ${fmtUsd(r.implied_value_usd)}: open detail`,
      onclick: () => { state.view = 'protocol'; state.slug = r.slug; writeHash(); render(); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.view = 'protocol'; state.slug = r.slug; writeHash(); render(); } },
    }, [
      el('td.rank', null, r.rank <= 3 ? el(`span.medal.m${r.rank}`, null, String(r.rank)) : String(r.rank)),
      el('td.proto', null, [
        el('div.name', null, [r.name, r.watch ? el('span.star', { title: 'on the watchlist' }, '★') : null]),
        el('div.sub', null, r.slug),
      ]),
      el('td', null, catChip(r.category)),
      el('td.chains', null, chainsText(r)),
      el('td.num', null, fmtUsd(r.tvl_usd)),
      el('td.num', null, changePill(r.change_7d)),
      el('td.num', null, fmtAge(r.age_days)),
      el('td.num', null, [
        el('span.implied', null, fmtUsd(r.implied_value_usd)),
        el('div.bar', null, el('i', { style: `width:${Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100))}%` })),
      ]),
    ]));
    const table = el('table', null, [el('thead', null, head), el('tbody', null, body)]);
    if (rows.length === 0) return el('div.board', null, el('div.empty', null, ['No row matches those filters. ', el('button.btn.coral', { onclick: () => { state.q = ''; state.cat = ''; state.tier = 'all'; writeHash(); render(); } }, 'Clear filters')]));
    return el('div.board', null, table);
  }

  // ---------- detail ----------
  function mathRow(label, expr, val, cls) {
    return el(`div.row${cls ? `.${cls}` : ''}`, null, [el('span.lbl', null, label), el('span', null, expr), el('span.val', null, val)]);
  }
  function detailView(r) {
    const back = el('button.btn.back', { onclick: () => { state.view = 'board'; writeHash(); render(); } }, '← Back to the board');
    const head = el('div.detail-head', null, [
      el('h2', null, r.name),
      el('span.slug', null, r.slug),
      catChip(r.category),
      r.watch ? el('span.chip.coral', null, '★ on the watchlist') : el('span.chip', null, `early · below the ${fmtUsd(R.floor_usd)} floor`),
      el('span.chip', null, [`rank `, el('b', null, `#${r.rank}`)]),
    ]);
    const record = el('div.card', null, [
      el('h3', null, 'The record (DefiLlama)'),
      el('dl.kv', null, [
        el('dt', null, 'TVL'), el('dd.num', null, `$${r.tvl_usd.toLocaleString('en-US')}`),
        el('dt', null, '7-day TVL change'), el('dd', null, changePill(r.change_7d)),
        el('dt', null, 'Listed'), el('dd.num', null, r.listed_at ?? 'no listing day'),
        el('dt', null, 'On the radar'), el('dd', null, fmtAge(r.age_days)),
        el('dt', null, 'Chains'), el('dd', null, chainsText(r)),
        el('dt', null, 'Token in record'), el('dd', null, 'none — no symbol, no CoinGecko id, no market cap'),
      ]),
    ]);
    const benchLabel = r.ratio_source === 'category'
      ? `mcap/TVL of live tokens in ${r.category ?? 'its category'} (n=${r.ratio_samples})`
      : 'global median over live tokens (no category benchmark)';
    const pricing = el('div.card', null, [
      el('h3', null, 'How the radar prices a token it does not have'),
      el('div.big-implied', null, [fmtUsd(r.implied_value_usd), el('small', null, 'implied fully-diluted value, today, if the record held')]),
      el('div.math', null, [
        mathRow('TVL (the base)', `$${(r.tvl_usd / 1e6).toFixed(1)}m`, fmtUsd(r.tvl_usd)),
        mathRow(benchLabel, `${r.ratio.toFixed(3)}×`, `×${r.ratio.toFixed(3)}`),
        mathRow(`growth tilt (${fmtPct(r.change_7d)} over 7d)`, 'clamped, weighted', `×${r.growth_multiplier.toFixed(3)}`),
        mathRow(`tenure tilt (${fmtAge(r.age_days)})`, 'proven record, capped at 3 yr', `×${r.tenure_multiplier.toFixed(3)}`),
        mathRow('implied FDV', 'product, rounded', fmtUsd(r.implied_value_usd), 'total'),
      ]),
    ]);
    const plan = el('div.card.plan', null, [
      el('h3', null, 'Farm plan — before and after an issuance'),
      el('ol', null, r.farm_steps.map((s, i) => {
        const m = /^(.*) Cost: (.*)\. Time: (.*)\.$/.exec(s);
        return el('li', null, [
          el('span.n', null, String(i + 1)),
          el('div', null, [
            el('div.step', null, m ? m[1] : s),
            el('div.meta', null, m ? [el('span.tag.cost', null, `cost · ${m[2]}`), el('span.tag.time', null, `time · ${m[3]}`)] : null),
          ]),
        ]);
      })),
    ]);
    return el('section', null, [back, head, el('div.detail-grid', null, [record, pricing]), plan]);
  }

  // ---------- live ----------
  function liveView() {
    const rows = R.live.map((p) => el('tr', null, [
      el('td.proto', null, [el('div.name', null, p.name), el('div.sub', null, p.slug)]),
      el('td', null, catChip(p.category)),
      el('td.num', null, fmtUsd(p.tvl_usd)),
      el('td.num', null, fmtUsd(p.mcap_usd)),
      el('td.num', null, p.mcap_tvl === null ? '—' : `${p.mcap_tvl.toFixed(2)}×`),
      el('td.num', null, changePill(p.change_7d)),
    ]));
    const table = el('table', null, [
      el('thead', null, el('tr', null, [el('th', null, 'Protocol'), el('th', null, 'Category'), el('th.num', null, 'TVL'), el('th.num', null, 'Market cap'), el('th.num', null, 'mcap/TVL'), el('th.num', null, '7d')])),
      el('tbody', null, rows),
    ]);
    return el('section', null, [
      el('h2', { style: 'margin:20px 0 6px;font-size:22px' }, 'Live tokens — the market\'s own values'),
      el('p', { style: 'color:var(--muted);margin:0 0 12px;max-width:80ch' }, 'These protocols already have tokens trading, so the radar does not rank them — it learns from them: each category benchmark below is the median mcap/TVL of this table\'s kind. The top 30 by market cap, CEXes aside.'),
      el('div.board', null, table),
    ]);
  }

  // ---------- model ----------
  function modelView() {
    const m = R.model;
    const items = R.category_ratios.map((c) => el('div.ratio-item', null, [
      el('span', null, c.category === '' ? 'no category' : c.category),
      el('b', null, `${c.ratio.toFixed(3)}×`),
      el('span.n', null, `n=${c.samples}`),
    ]));
    return el('section', null, [
      el('h2', { style: 'margin:20px 0 6px;font-size:22px' }, `The model — ${R.model_version}`),
      el('p', { style: 'color:var(--muted);max-width:88ch' }, 'One function scores every row; no protocol name is special-cased. The benchmark is computed at run time from the snapshot itself: take the protocols whose token already trades, keep the ones with both a market cap and a TVL, and read the median mcap/TVL per category (global median as fallback). Growth tilts a record that is filling out or leaking; tenure pays a protocol that has run for years with no token. Every constant is below; change one and the whole board re-scores.'),
      formulaStrip(),
      el('div.card', { style: 'margin-top:14px' }, [
        el('h3', null, 'Constants'),
        el('dl.kv', null, [
          el('dt', null, 'growth_weight'), el('dd.num', null, String(m.growth_weight)),
          el('dt', null, 'growth clamp'), el('dd.num', null, `${m.growth_floor}% … ${m.growth_cap}%`),
          el('dt', null, 'tenure multiplier'), el('dd.num', null, `${m.tenure_floor} → ${(m.tenure_floor + m.tenure_range).toFixed(2)} over ${m.tenure_days} days`),
          el('dt', null, 'unknown age read as'), el('dd.num', null, `${m.unknown_age_days} days`),
          el('dt', null, 'category benchmark needs'), el('dd.num', null, `${m.ratio_min_samples} live tokens`),
          el('dt', null, 'global fallback benchmark'), el('dd.num', null, `${R.global_ratio}×`),
        ]),
      ]),
      el('h3', { style: 'margin:18px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted)' }, `Category benchmarks (median mcap/TVL of live tokens, ≥${m.ratio_min_samples} samples)`),
      el('div.ratio-grid', null, items),
    ]);
  }

  // ---------- render ----------
  function render() {
    root.setAttribute('aria-busy', 'false');
    root.replaceChildren();
    const wrap = el('div.wrap', null);
    wrap.append(hero());
    if (state.view !== 'protocol') wrap.append(formulaStrip());
    wrap.append(tabs());
    if (state.view === 'protocol') {
      const r = bySlug.get(state.slug);
      if (r === undefined) { state.view = 'board'; }
      else { wrap.append(detailView(r)); }
    }
    if (state.view === 'live') {
      wrap.append(liveView());
    } else if (state.view === 'model') {
      wrap.append(modelView());
    } else if (state.view === 'board') {
      const rows = filteredRows();
      wrap.append(toolbar(rows), boardTable(rows));
    }
    wrap.append(footer());
    root.append(wrap);
  }
  function renderKeepFocus() {
    render();
    const s = root.querySelector('input[type="search"]');
    if (s !== null) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  }

  parseHash();
  render();
})();
