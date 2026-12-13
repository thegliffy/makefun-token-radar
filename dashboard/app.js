// Token Launch Radar — the page. No framework, no network: window.RADAR (data.js) is the whole dataset,
// rendered into #app. Hash routes: #/board?cat=&q=&tier=&sort=, #/protocol/<slug>, #/live, #/model.
(() => {
  'use strict';
  const R = window.RADAR;
  const root = document.getElementById('app');
  const bySlug = new Map(R.rows.map((r) => [r.slug, r]));

  // ---------- category identity: every category owns one bright zone ----------
  // Hand-picked pairs: dark ink on its own light tint, plus a solid for accents. Contrast stays high everywhere.
  const PALETTE = [
    { ink: '#0a6f70', bg: '#e0f5f3', line: '#bfe7e3', solid: '#0d9d9d' }, // teal
    { ink: '#b32608', bg: '#ffe9e0', line: '#ffd0bd', solid: '#ff5a33' }, // coral
    { ink: '#5b3fb8', bg: '#ece7fb', line: '#d8cdf5', solid: '#7c5cd6' }, // violet
    { ink: '#8a5a00', bg: '#fdf0d8', line: '#f3dcaa', solid: '#f5a524' }, // gold
    { ink: '#15803d', bg: '#e2f5e9', line: '#bfe5cd', solid: '#16a34a' }, // green
    { ink: '#1d4ed8', bg: '#e3ecfd', line: '#c9d9f8', solid: '#2563eb' }, // blue
    { ink: '#a21caf', bg: '#fbe7fa', line: '#f2cdf0', solid: '#d627c4' }, // magenta
    { ink: '#0e7490', bg: '#dff4f9', line: '#bee7f2', solid: '#0891b2' }, // cyan
    { ink: '#4d7c0f', bg: '#eef7d9', line: '#d9edb9', solid: '#65a30d' }, // lime
    { ink: '#9a3412', bg: '#ffedd5', line: '#fbd7a6', solid: '#ea580c' }, // orange
    { ink: '#be123c', bg: '#fce7ec', line: '#f6ccd8', solid: '#e11d48' }, // rose
    { ink: '#4338ca', bg: '#e6e6fb', line: '#d0cff6', solid: '#4f46e5' }, // indigo
  ];
  // Small geometric glyphs for categories without a generated emblem; index follows the palette.
  const GLYPHS = [
    'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z', // circle
    'M8 2.5 14 13H2Z', // triangle
    'M3.5 3.5h9v9h-9Z', // square
    'M8 1.8 14.2 8 8 14.2 1.8 8Z', // diamond
    'M8 1.8 13.4 5v6L8 14.2 2.6 11V5Z', // hexagon
    'M8 1.5 9.9 6l4.6.4-3.5 3 1.1 4.5L8 11.6l-4.1 2.3 1.1-4.5-3.5-3L6.1 6Z', // star
    'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm0 2.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8Z', // ring
    'M6.7 2.5h2.6v4.2h4.2v2.6H9.3v4.2H6.7V9.3H2.5V6.7h4.2Z', // plus
    'M8 1.8c3 3.6 4.6 6 4.6 8a4.6 4.6 0 1 1-9.2 0c0-2 1.6-4.4 4.6-8Z', // drop
    'M2.5 8.5 8 3l5.5 5.5-1.6 1.6L8 6.2l-3.9 3.9Zm0 4L8 7l5.5 5.5-1.6 1.6L8 10.2l-3.9 3.9Z', // chevrons
  ];
  // Comfy-generated emblems (flat cream/coral/teal, hand-checked) for the three biggest zones.
  const EMBLEM_IMG = { 'Risk Curators': 'img/emblem-risk-curators.png', 'Dexs': 'img/emblem-dexs.png', 'RWA': 'img/emblem-rwa.png' };

  const catCount = new Map();
  for (const r of R.rows) catCount.set(r.category ?? '', (catCount.get(r.category ?? '') ?? 0) + 1);
  // Biggest zones first (no-category last) so the most-seen categories own the most distinct colors.
  const CAT_ORDER = [...catCount.keys()].sort((a, b) =>
    a === '' ? 1 : b === '' ? -1 : (catCount.get(b) - catCount.get(a)) || a.localeCompare(b));
  const CAT_STYLE = new Map(CAT_ORDER.map((c, i) => [c, { p: PALETTE[i % PALETTE.length], g: GLYPHS[i % GLYPHS.length] }]));

  /** SVG element helper (the el() factory only knows HTML). */
  function svg(name, attrs, kids) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    for (const kid of kids ?? []) node.append(kid);
    return node;
  }
  function glyphSvg(path, color, size) {
    return svg('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, [svg('path', { d: path, fill: color })]);
  }
  /** The CSS custom properties that carry one category's colors. */
  function catVars(c) {
    const s = CAT_STYLE.get(c ?? '');
    return s === undefined ? '' : `--ci:${s.p.ink};--cb:${s.p.bg};--cl:${s.p.line};--cc:${s.p.solid}`;
  }
  /** A category's emblem: generated art where we have it, a crisp inline glyph otherwise. */
  function catEmblem(c, px) {
    const src = EMBLEM_IMG[c ?? ''];
    if (src !== undefined) return el('img.emblem', { src, alt: '', width: px, height: px });
    const s = CAT_STYLE.get(c ?? '');
    return glyphSvg(s.g, s.p.solid, Math.max(12, px - 6));
  }

  // ---------- pin & compare: up to three protocols side by side (session memory) ----------
  const pinned = [];
  const isPinned = (slug) => pinned.includes(slug);
  function togglePin(slug) {
    const i = pinned.indexOf(slug);
    if (i >= 0) pinned.splice(i, 1);
    else { pinned.push(slug); if (pinned.length > 3) pinned.shift(); }
  }
  function pinButton(r) {
    const on = isPinned(r.slug);
    return el(`button.pinbtn${on ? '.on' : ''}`, {
      title: on ? `unpin ${r.name} from the compare tray` : `pin ${r.name} to compare (up to 3)`,
      'aria-pressed': String(on),
      onclick: (e) => { e.stopPropagation(); togglePin(r.slug); writeHash(); render(); },
    }, on ? 'pinned' : 'pin');
  }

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
    const t = Math.round(days / 30.44);
    return t < 12 ? `${t}m` : `${Math.floor(t / 12)}y ${t % 12}m`;
  }
  function changePill(v) {
    const cls = v === null || v === undefined ? 'flat' : v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'flat';
    return el(`span.pill.${cls}`, null, fmtPct(v));
  }
  function catChip(c) {
    if (c === null || c === undefined || c === '') return el('span.cat.none', { title: categoryNote(c) }, 'no category');
    return el('span.cat', { style: catVars(c), title: categoryNote(c) }, [catEmblem(c, 18), c]);
  }
  function chainsText(r) {
    if (r.chains.length === 0) return 'no chains listed';
    return r.chains.length > 2 ? `${r.chains.slice(0, 2).join(', ')} +${r.chains.length - 2}` : r.chains.join(', ');
  }
  const fmtMult = (v) => `×${v.toFixed(3)}`;
  const fmtAirdrop = (lo, hi) => `$${lo.toFixed(2)}–$${hi.toFixed(2)}`;
  const floatTxt = `${R.model.float_low * 100}–${R.model.float_high * 100}%`;
  /** What the floor is, in one sentence — the same text every floor mention points at. */
  const FLOOR_NOTE = `the floor is the snapshot's own watchlist line: ${fmtUsd(R.floor_usd)} of TVL. The watchlist sits above it; below it the radar keeps only records its launch-candidate rule still reads as a pre-token protocol — those are the early rows.`;
  /** Short label of the benchmark a row used — printed on the row itself. */
  const benchShort = (r) => (r.ratio_source === 'global' ? 'global median' : r.ratio_source === 'category' ? `${r.ratio_benchmark} benchmark` : r.ratio_source === 'family' ? `${r.ratio_benchmark} family` : `${r.ratio_benchmark} blended`);
  /** Full sentence of where a benchmark came from, for tooltips and the detail math card. */
  const benchDetail = (r) => {
    if (r.ratio_source === 'category') return `median mcap/TVL of ${r.ratio_samples} live tokens in ${r.ratio_benchmark} — the protocol's own category`;
    if (r.ratio_source === 'family') return `median mcap/TVL of ${r.ratio_samples} live tokens across kindred categories (${r.ratio_benchmark})`;
    if (r.ratio_source === 'blend') return `only ${r.ratio_samples} live kindred token${r.ratio_samples === 1 ? '' : 's'} in the family (${r.ratio_benchmark}): their median, log-blended toward the global median`;
    return `global median over all ${R.live_samples} live-token protocols — the snapshot holds no kindred live token for this category`;
  };
  /** One line on what each category on the board actually is, so its chip and plan read plainly. */
  const CATEGORY_NOTES = {
    'Risk Curators': 'Outside curators pick and run the strategies; you deposit into a vault they manage, and the curator takes a fee off the top.',
    'Dexs': 'Decentralized exchange: you trade or provide liquidity directly on-chain.',
    'RWA': 'Real-world assets: tokenized treasuries and credit; you mint or hold a yield-bearing claim.',
    'Yield': 'Yield vaults: the protocol deploys your deposit into strategies and passes the yield through.',
    'Onchain Capital Allocator': 'A fund on-chain: it spreads capital across other DeFi protocols on your behalf.',
    'Lending': 'Lending market: supply an asset, borrow against collateral; rates float with demand.',
    'Derivatives': 'On-chain derivatives: margin, perps and structured positions.',
    'CDP': "Collateralized debt: lock collateral, mint the protocol's stablecoin against it.",
    'Yield Aggregator': 'Automated vaults that hop between lending markets and pools chasing yield.',
    'Basis Trading': 'Harvests the spread between spot and futures prices; the strategy is the product.',
    'Chain': 'A chain itself: value accrues through bonding, delegation and gas.',
    'Liquidity Manager': 'Actively manages a liquidity position for you instead of a fixed vault strategy.',
    'Staking Pool': 'Pooled staking: the pool runs the validator and shares the rewards.',
    'CeDeFi': 'Centralised operator on on-chain rails: check who holds the keys.',
    'Anchor BTC': 'BTC-backed mint: you hold a yield-bearing claim on bitcoin.',
    'Leveraged Farming': 'Farming with borrowed size: gains and losses both arrive amplified.',
    'Decentralized BTC': 'A bitcoin variant run as its own decentralised network.',
    'Restaking': 'Stakes an already-staked asset again, selling extra security for extra yield.',
    'Dual-Token Stablecoin': 'A stablecoin held at peg by a pair of tokens rather than one.',
    'Collateral Markets': 'Tradeable collateral: positions and receipts that move between markets.',
    'Payments': 'Payment rails: value flows through as transfers, not positions.',
    'Stablecoin Wrapper': 'Wraps another stablecoin for yield or compatibility.',
    'Prediction Market': 'Bet on real-world outcomes; liquidity earns from the spread.',
    'Insurance': 'Sells cover against on-chain events: premium now, payout only on a claim.',
    'Governance Incentives': 'Rewards paid for taking part in governance.',
    'Crypto Card Issuer': 'Spends stablecoins through a card; volume is the business.',
    'Farm': "Yield-farming vaults: deposit, earn the pool's emissions.",
    'Interest Rate Derivatives': 'Trades the rate itself — fixed against floating — not the underlying asset.',
    'Indexes': 'A basket index: one deposit tracks a weighted set of assets.',
  };
  const categoryNote = (c) => (c === null || c === undefined || c === '' ? 'The record carries no category: the plan falls back to a plain deposit, the benchmark to the family or global median.' : CATEGORY_NOTES[c] ?? '');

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
    const urlPins = (p.get('pins') ?? '').split(',').filter((s) => bySlug.has(s)).slice(0, 3);
    if (urlPins.length > 0 || (p.get('pins') ?? '') === '') { pinned.length = 0; pinned.push(...urlPins); }
  }
  function writeHash(patchQuery) {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    if (state.cat) q.set('cat', state.cat);
    if (state.tier !== 'all') q.set('tier', state.tier);
    if (state.sort !== 'rank') q.set('sort', state.sort);
    if (state.dir === 1) q.set('dir', '1');
    if (pinned.length > 0) q.set('pins', pinned.join(','));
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
    const key = { rank: (r) => r.rank, implied: (r) => r.implied_value_usd, tvl: (r) => r.tvl_usd, chg: (r) => r.change_7d ?? -1e9, age: (r) => r.age_days ?? -1, mult: (r) => r.fdv_tvl, name: (r) => r.name }[state.sort] ?? ((r) => r.rank);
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
        el('h1', null, [el('span.radar-disc', { 'aria-hidden': 'true' }), 'Token Launch ', el('span.radar-word', null, 'Radar')]),
        el('p.tagline', null, `What would a pre-token protocol's token be worth today, if its record stayed as it is? Every row is priced from the snapshot's own numbers — TVL, seven-day growth, time on the radar, and the mcap/TVL the market already pays protocols of the same kind — and comes with a farm plan in dollars and minutes. The board also ranks by the implied FDV/TVL multiple, so a small strong protocol can out-rank a giant.`),
        el('div.chips', null, [
          el('span.chip', null, ['as of ', el('b', null, R.as_of)]),
          el('span.chip', null, [el('b', null, String(R.scanned)), 'protocols scanned']),
          el('span.chip.coral', null, [el('b', null, String(R.watchlist_size)), 'on the watchlist']),
          el('span.chip', null, [el('b', null, String(R.board_size)), 'ranked rows']),
          el('span.chip.teal', { title: FLOOR_NOTE }, [el('b', null, String(R.early_size)), 'early, below the floor']),
        ]),
      ]),
      el('img', { src: 'img/hero.png', alt: 'Illustration: a radar sweep over stacks of coins with a launch rising past the needle.', width: 250, height: 190 }),
    ]);
  }
  /** One HUD icon, drawn inline so the page stays offline. */
  function hudIcon(kind) {
    const s = { width: 20, height: 20, viewBox: '0 0 24 24', 'aria-hidden': 'true' };
    if (kind === 'radar') return svg('svg', s, [
      svg('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }),
      svg('path', { d: 'M12 12 12 3 A9 9 0 0 1 20.5 8.5 Z', fill: 'currentColor', opacity: 0.45 }),
      svg('circle', { cx: 12, cy: 12, r: 1.8, fill: 'currentColor' }),
    ]);
    if (kind === 'coins') return svg('svg', s, [
      svg('ellipse', { cx: 12, cy: 7, rx: 7, ry: 3, fill: 'currentColor', opacity: 0.45 }),
      svg('ellipse', { cx: 12, cy: 12, rx: 7, ry: 3, fill: 'currentColor', opacity: 0.72 }),
      svg('ellipse', { cx: 12, cy: 17, rx: 7, ry: 3, fill: 'currentColor' }),
    ]);
    if (kind === 'top') return svg('svg', s, [
      svg('path', { d: 'M3 17.5 9.5 10.5 13 13.5 21 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      svg('path', { d: 'M15.5 4.5H21V10', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    ]);
    return svg('svg', s, [
      svg('path', { d: 'M12 21v-7.2', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' }),
      svg('path', { d: 'M12 14C8.4 14 5.5 10.9 5.5 7c3.6 0 6.5 3.1 6.5 7Zm0-3.5c0-3.4 2.6-6.5 6.5-6.5C18.5 7.4 15.6 10.5 12 10.5Z', fill: 'currentColor', opacity: 0.85 }),
    ]);
  }
  /** The HUD: four headline numbers, always above the fold. */
  function hud() {
    const tvl = R.rows.reduce((a, r) => a + r.tvl_usd, 0);
    const top = R.rows.reduce((a, r) => (r.implied_value_usd > a.implied_value_usd ? r : a), R.rows[0]);
    const stat = (cls, ico, lbl, val, sub, tip) => el(`div.stat.${cls}`, tip === undefined ? null : { title: tip }, [
      el('span.ico', null, hudIcon(ico)),
      el('div', null, [el('div.lbl', null, lbl), el('div.val', null, val), el('div.sub', null, sub)]),
    ]);
    return el('div.hud', null, [
      stat('teal', 'radar', 'protocols tracked', String(R.scanned), `${R.board_size} ranked rows · as of ${R.as_of}`),
      stat('gold', 'coins', 'combined TVL', fmtUsd(tvl), 'summed across the ranked board'),
      stat('coral', 'top', 'top implied FDV', fmtUsd(top.implied_value_usd), `${top.name} · rank #${top.rank}`),
      stat('violet', 'sprout', 'below-floor candidates', String(R.early_size), `early rows under the ${fmtUsd(R.floor_usd)} floor`, FLOOR_NOTE),
    ]);
  }
  /** Zone legend: the biggest categories as colored, clickable chips. */
  function zones() {
    const top = CAT_ORDER.filter((c) => c !== '').slice(0, 6);
    return el('div.zones', null, [
      el('span.zl', null, 'zones on the board'),
      ...top.map((c) => el('button.zone', {
        style: catVars(c),
        title: state.cat === c ? `clear the ${c} filter` : `show only ${c} (${catCount.get(c)} rows)`,
        onclick: () => { state.cat = state.cat === c ? '' : c; writeHash(); render(); },
      }, [catEmblem(c, 22), c, el('span.n', null, String(catCount.get(c)))])),
    ]);
  }
  function formulaStrip() {
    const m = R.model;
    return el('div.formula', null, [
      el('span', null, ['implied FDV = ']),
      el('span.k-tvl', null, 'TVL'), el('span', null, ' × '),
      el('span.k-ratio', { title: 'Tiered per row, and each row prints which tier it used: the median mcap/TVL of live tokens in its own category; else of kindred categories (a family); a thin family is log-blended toward the global median; the global median alone only when the snapshot holds no kindred live token.' }, `mcap/TVL benchmark (per category, else kindred family, else blend toward the ${fmtMult(R.global_ratio)} global)`), el('span', null, ' × '),
      el('span.k-growth', { title: `the 7-day change is held inside ${m.growth_floor}%…+${m.growth_cap}% so one huge week cannot dominate, then only ${m.growth_weight * 100}% of it moves the value` }, `growth (±${m.growth_weight * 100}% weight, held between ${m.growth_floor}% and +${m.growth_cap}%)`), el('span', null, ' × '),
      el('span.k-tenure', { title: 'a record earns full tenure credit after three years on the radar; older records count the same as three years' }, `tenure (${m.tenure_floor.toFixed(2)}→${(m.tenure_floor + m.tenure_range).toFixed(2)}, full weight after ${Math.round(m.tenure_days / 365)} years)`),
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
      el('div', null, 'DefiLlama records are not proof: a row with no token means the record lists none — one may exist off it. The implied FDV is this radar\'s own claim, not make.fun\'s. The watchlist is a floor, never a ceiling: the early rows below it are the same species, priced by the same function. ' + FLOOR_NOTE + ' Every row prints the benchmark it used: its own category, a kindred family, a thin family blended toward the global median, or the global median alone.'),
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
    { id: 'trend', label: 'Trend', sortable: false },
    { id: 'age', label: 'On radar', sortable: true, num: true },
    { id: 'mult', label: 'FDV/TVL', sortable: true, num: true },
    { id: 'implied', label: 'Implied FDV', sortable: true, num: true },
  ];
  /** A 48×20 inline-SVG trail: a faint baseline, then a line whose end sits where the 7-day change put it; trail length = tenure. */
  function sparkline(r) {
    const g = r.change_7d;
    const age = r.age_days;
    const up = g === null || g === undefined ? 0 : g > 0.5 ? 1 : g < -0.5 ? -1 : 0;
    const color = up > 0 ? 'var(--up-ink)' : up < 0 ? 'var(--down-ink)' : 'var(--muted)';
    const gv = g === null || g === undefined ? 0 : Math.max(-15, Math.min(15, g));
    const y1 = (10 - (gv / 15) * 7.5).toFixed(1);
    const f = age === null || age === undefined ? 0 : Math.min(age, 1095) / 1095;
    const x0 = (34 - 28 * f).toFixed(1);
    const base = svg('path', { class: 'base', d: `M ${x0} 10 H 44` });
    const trail = svg('path', { class: 'trail', d: `M ${x0} 10 L 44 ${y1}`, style: `stroke:${color}${age === null || age === undefined ? ';stroke-dasharray:3 3' : ''}` });
    const dot = svg('circle', { cx: 44, cy: y1, r: 2.4, style: `fill:${color}` });
    return svg('svg', { class: 'spark', width: 48, height: 20, viewBox: '0 0 48 20', role: 'img', 'aria-label': `${fmtPct(g)} over 7 days, ${fmtAge(age)} on the radar` }, [base, trail, dot]);
  }
  /** The compare tray: up to three pinned protocols, side by side, same fields, same function. */
  function compareTray() {
    if (pinned.length === 0) return null;
    const cards = pinned.map((slug) => {
      const r = bySlug.get(slug);
      return el('div.cmp-card', { style: catVars(r.category) }, [
        el('div.hd', null, [
          catEmblem(r.category, 30),
          el('div', null, [el('div.nm', null, r.name), el('div.rk', null, `#${r.rank} · ${r.category ?? 'no category'}`)]),
          el('button.x', { title: `unpin ${r.name}`, onclick: () => { togglePin(r.slug); writeHash(); render(); } }, '×'),
        ]),
        el('dl.kv', null, [
          el('dt', null, 'TVL'), el('dd.num', null, fmtUsd(r.tvl_usd)),
          el('dt', null, '7-day change'), el('dd', null, changePill(r.change_7d)),
          el('dt', null, 'On the radar'), el('dd', null, fmtAge(r.age_days)),
          el('dt', null, 'benchmark'), el('dd.num', { title: benchDetail(r) }, `${fmtMult(r.ratio)} ${benchShort(r)}`),
          el('dt', null, 'growth tilt'), el('dd.num', null, fmtMult(r.growth_multiplier)),
          el('dt', null, 'tenure tilt'), el('dd.num', null, fmtMult(r.tenure_multiplier)),
          el('dt', null, 'FDV/TVL'), el('dd.num', null, fmtMult(r.fdv_tvl)),
        ]),
        el('div.big', null, [fmtUsd(r.implied_value_usd), el('small', null, 'implied FDV')]),
        el('button.btn.coral.open', { onclick: () => { state.view = 'protocol'; state.slug = r.slug; writeHash(); render(); } }, 'Open detail'),
      ]);
    });
    return el('div.compare', null, [
      el('div.chead', null, [
        el('h3', null, `compare — ${pinned.length} of 3 pinned`),
        el('span.hint', null, 'pin rows from the board or a detail view; a fourth pin replaces the oldest'),
        el('button.btn', { style: 'margin-left:auto', onclick: () => { pinned.length = 0; writeHash(); render(); } }, 'Clear pins'),
      ]),
      el('div.cmp-grid', null, cards),
    ]);
  }
  function sortArrow(c) {
    if (state.sort !== c.id) return null;
    const dir = state.sort === 'rank' ? 1 : state.dir;
    return el('span.arrow', null, dir === -1 ? ' ▼' : ' ▲');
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
    const body = rows.map((r) => el(`tr${isPinned(r.slug) ? '.is-pinned' : ''}`, { style: catVars(r.category), tabindex: 0, role: 'link', 'aria-label': `${r.name}, rank ${r.rank}, implied ${fmtUsd(r.implied_value_usd)}: open detail`,
      onclick: () => { state.view = 'protocol'; state.slug = r.slug; writeHash(); render(); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.view = 'protocol'; state.slug = r.slug; writeHash(); render(); } },
    }, [
      el('td.rank', null, r.rank <= 3 ? el(`span.medal.m${r.rank}`, null, String(r.rank)) : String(r.rank)),
      el('td.proto', null, [
        el('div.name', null, [r.name, r.watch ? el('span.star', { title: 'on the watchlist' }, '★') : null, pinButton(r)]),
        el('div.sub', { title: benchDetail(r) }, [benchShort(r), ' · ', r.slug]),
      ]),
      el('td', null, catChip(r.category)),
      el('td.chains', null, chainsText(r)),
      el('td.num', null, fmtUsd(r.tvl_usd)),
      el('td.num', null, changePill(r.change_7d)),
      el('td.num', null, sparkline(r)),
      el('td.num', null, fmtAge(r.age_days)),
      el('td.num', null, [
        el('div.mval', { title: 'implied FDV ÷ TVL — the size-independent read; sort by it to let small strong protocols out-rank giants' }, fmtMult(r.fdv_tvl)),
        el('div.air', { title: `heuristic: $100 deployed is your share of TVL at launch; a launch usually floats ${floatTxt} of its FDV to early users` }, `${fmtAirdrop(r.airdrop_lo, r.airdrop_hi)} / $100`),
      ]),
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
      EMBLEM_IMG[r.category ?? ''] !== undefined ? el('img.emblem.big', { src: EMBLEM_IMG[r.category ?? ''], alt: '', width: 56, height: 56 }) : null,
      el('span.badge.pretoken', { title: 'pre-token — the premise of this whole board: the record lists no market cap, no CoinGecko id and no symbol' }, 'PRE-TOKEN'),
      el('h2', null, r.name),
      el('span.slug', null, r.slug),
      catChip(r.category),
      r.watch ? el('span.chip.coral', null, '★ on the watchlist') : el('span.chip', { title: FLOOR_NOTE }, `early · below the ${fmtUsd(R.floor_usd)} floor`),
      el('span.chip', null, [`rank `, el('b', null, `#${r.rank}`)]),
      pinButton(r),
    ]);
    const record = el('div.card', null, [
      el('h3', null, 'The record (DefiLlama)'),
      el('dl.kv', null, [
        el('dt', null, 'TVL'), el('dd.num', null, fmtUsd(r.tvl_usd)),
        el('dt', null, '7-day TVL change'), el('dd', null, changePill(r.change_7d)),
        el('dt', null, 'Listed'), el('dd.num', null, r.listed_at ?? 'no listing day'),
        el('dt', null, 'On the radar'), el('dd', null, fmtAge(r.age_days)),
        el('dt', null, 'Chains'), el('dd', null, chainsText(r)),
        el('dt', null, 'Token in record'), el('dd', null, 'none — no symbol, no CoinGecko id, no market cap'),
        el('dt', null, 'Website'), el('dd', null, 'the snapshot carries no URL for protocols, so the radar links to none'),
      ]),
    ]);
    const pricing = el('div.card', null, [
      el('h3', null, 'How the radar prices a token it does not have'),
      el('div.big-implied', null, [fmtUsd(r.implied_value_usd), el('small', null, 'implied fully-diluted value, today, if the record held')]),
      el('div.math', null, [
        mathRow('TVL (the base)', 'the record\'s own figure', fmtUsd(r.tvl_usd)),
        mathRow(`mcap/TVL benchmark — ${benchShort(r)}`, benchDetail(r), fmtMult(r.ratio)),
        mathRow(`growth tilt (${fmtPct(r.change_7d)} over 7d)`, `held between ${R.model.growth_floor}% and +${R.model.growth_cap}%, then weighted ${R.model.growth_weight * 100}%`, fmtMult(r.growth_multiplier)),
        mathRow(`tenure tilt (${fmtAge(r.age_days)})`, 'a proven record counts more; full weight after 3 years', fmtMult(r.tenure_multiplier)),
        mathRow('implied FDV', 'product, rounded', fmtUsd(r.implied_value_usd), 'total'),
        mathRow('FDV/TVL multiple', 'implied ÷ TVL — the size-independent read', fmtMult(r.fdv_tvl)),
        mathRow('airdrop per $100', `heuristic: your TVL share at launch × a ${floatTxt} float`, fmtAirdrop(r.airdrop_lo, r.airdrop_hi)),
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
    const catnote = categoryNote(r.category);
    return el('section', null, [back, head, catnote === '' ? null : el('p.catnote', null, catnote), el('div.detail-grid', null, [record, pricing]), plan]);
  }

  // ---------- live ----------
  function liveView() {
    const rows = R.live.map((p) => el('tr', null, [
      el('td.proto', null, [el('div.name', null, p.name), el('div.sub', null, p.slug)]),
      el('td', null, catChip(p.category)),
      el('td.num', null, fmtUsd(p.tvl_usd)),
      el('td.num', null, fmtUsd(p.mcap_usd)),
      el('td.num', null, p.mcap_tvl === null ? '—' : `×${p.mcap_tvl.toFixed(2)}`),
      el('td.num', null, changePill(p.change_7d)),
    ]));
    const table = el('table', null, [
      el('thead', null, el('tr', null, [el('th', null, 'Protocol'), el('th', null, 'Category'), el('th.num', null, 'TVL'), el('th.num', null, 'Market cap'), el('th.num', null, 'mcap/TVL'), el('th.num', null, '7d')])),
      el('tbody', null, rows),
    ]);
    return el('section', null, [
      el('h2', { style: 'margin:20px 0 6px;font-size:22px' }, 'Live tokens — the market\'s own values'),
      el('p', { style: 'color:var(--muted);margin:0 0 12px;max-width:80ch' }, 'These protocols already have tokens trading, so the radar does not rank them — it learns from them: the benchmarks the board borrows are medians of these kind — per category, per kindred family, blended toward the global median when a family is thin. The top 30 by market cap, CEXes aside.'),
      el('div.board', null, table),
    ]);
  }

  // ---------- model ----------
  function modelView() {
    const m = R.model;
    const kindName = { category: 'own category', family: 'kindred family', blend: 'thin family, blended toward global', global: 'global fallback' };
    const items = R.benchmarks.map((b) => el('div.ratio-item', { title: b.members.length > 0 ? `categories: ${b.members.map((x) => (x === '' ? 'no category' : x)).join(', ')}` : `global median over all ${R.live_samples} live-token protocols` }, [
      el('span', null, b.label),
      el('b', null, fmtMult(b.ratio)),
      el('span.n', null, `${b.samples} live · ${b.serves} row${b.serves === 1 ? '' : 's'}`),
      el('span.btag', null, kindName[b.kind]),
    ]));
    const counts = { category: 0, family: 0, blend: 0, global: 0 };
    for (const b of R.benchmarks) counts[b.kind] += b.serves;
    return el('section', null, [
      el('h2', { style: 'margin:20px 0 6px;font-size:22px' }, `The model — ${R.model_version}`),
      el('p', { style: 'color:var(--muted);max-width:88ch' }, 'One function scores every row; no protocol name is special-cased. The benchmark is computed at run time from the snapshot itself: take the protocols whose token already trades, and read the median mcap/TVL per category. When a category is thin, the radar borrows a family — every category whose label shares a meaningful word with it, derived from the snapshot\'s own category strings — and uses the family median when that reaches the sample floor; a family of one to three live tokens is log-blended toward the global median (the peer median keeps n/(n+' + m.blend_pseudo_count + ') of the weight, so a single outlier cannot run away with a sector). The global median is the last resort, not the default. Each row prints the benchmark it used: ' + counts.category + ' rows price off their own category, ' + counts.family + ' off a kindred family, ' + counts.blend + ' off a thin family blended toward global, and ' + counts.global + ' fall back to the global median alone.'),
      el('p', { style: 'color:var(--muted);max-width:88ch' }, FLOOR_NOTE + ' Growth tilts a record that is filling out or leaking — the 7-day change is held inside −50%…+100% so one huge week cannot dominate, and only 35% of it moves the value. Tenure pays a protocol that has run for years with no token, reaching full weight after three years.'),
      el('p', { style: 'color:var(--muted);max-width:88ch' }, 'Implied FDV rewards size, so the board carries a second, size-independent column: the implied FDV/TVL multiple, and the airdrop value it implies per $100 deployed. Heuristic: a deposit is your share of TVL at launch, and a launch usually floats ' + floatTxt + ' of its FDV to the people who were there early, so $100 × (implied FDV ÷ TVL) × ' + floatTxt + '. A small protocol priced at ×0.4 can out-earn a giant at ×0.05 per dollar deployed. The farm plans carry the same arithmetic as a payoff check, and each step is read from the record: its chains name the gas and the coin, its category names what you deposit into, its flags and category write the risk line.'),
      formulaStrip(),
      el('div.card', { style: 'margin-top:14px' }, [
        el('h3', null, 'Constants'),
        el('dl.kv', null, [
          el('dt', null, 'growth weight'), el('dd.num', { title: 'only this share of the 7-day change moves the value' }, String(m.growth_weight)),
          el('dt', null, 'growth band'), el('dd.num', { title: 'the 7-day change is held inside this band first, so one huge week cannot dominate' }, `${m.growth_floor}% … +${m.growth_cap}%`),
          el('dt', null, 'tenure multiplier'), el('dd.num', { title: 'a record earns full tenure credit after three years on the radar; older records count the same as three years' }, `${m.tenure_floor} → ${(m.tenure_floor + m.tenure_range).toFixed(2)} over ${m.tenure_days} days`),
          el('dt', null, 'unknown age read as'), el('dd.num', null, `${m.unknown_age_days} days`),
          el('dt', null, 'category / family benchmark needs'), el('dd.num', null, `${m.ratio_min_samples} live tokens`),
          el('dt', null, 'thin-family blend weight'), el('dd.num', { title: 'a family with 1–3 live tokens keeps this fraction of its own median and leans the rest on the global median' }, `n / (n + ${m.blend_pseudo_count})`),
          el('dt', null, 'launch float heuristic'), el('dd.num', { title: 'the share of FDV a launch is assumed to airdrop to early users, used by the per-$100 column and the payoff step' }, floatTxt),
          el('dt', null, 'the floor'), el('dd.num', { title: FLOOR_NOTE }, fmtUsd(R.floor_usd)),
          el('dt', null, 'global fallback benchmark'), el('dd.num', null, `${fmtMult(R.global_ratio)} (n=${R.live_samples})`),
        ]),
      ]),
      el('h3', { style: 'margin:18px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted)' }, 'Benchmarks the board actually uses — tier, samples, rows served'),
      el('div.ratio-grid', null, items),
    ]);
  }

  // ---------- render ----------
  function render() {
    root.setAttribute('aria-busy', 'false');
    root.replaceChildren();
    const wrap = el('div.wrap', null);
    // fold=1 in the hash opens a view without the hero and HUD — the compact deep-link.
    if (!/[?&]fold=1/.test(location.hash)) wrap.append(hero(), hud());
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
      wrap.append(zones());
      const tray = compareTray();
      if (tray !== null) wrap.append(tray);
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
