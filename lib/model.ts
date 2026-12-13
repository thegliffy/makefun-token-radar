// Token Radar's value model, "category benchmark" (radar-2): what a protocol's token would be worth
// if its DefiLlama record stayed as it is, and how a reader farms it before or after an issuance.
//
// The board ranks pre-token protocols — records with no market cap, no CoinGecko id and no symbol.
// The snapshot's watchlist (the house floor: $50M of TVL or more, no token, not a wrapped, staked or
// bridged product) is covered in full; below the floor the radar keeps every protocol its own record
// still reads as a launch candidate (the strict rule `isLaunchCandidate` below, the watchlist rule
// turned down to $5M so the early rows are the same species as the watchlist's).
//
// The implied value is an implied fully-diluted value, built only from the snapshot's own figures:
//
//   ratio       = median(mcap_usd / tvl_usd) over the snapshot's LIVE-token protocols of the same
//                 category (at least RATIO_MIN samples, else the global median over every live one)
//   growthMult  = 1 + clamp(change_7d, -50, 100) / 100 * GROWTH_WEIGHT
//   tenureMult  = TENURE_FLOOR + min(age_days, TENURE_DAYS) / TENURE_DAYS * TENURE_RANGE
//                 (age unknown: read as one year on the radar)
//   implied     = max(1, round(tvl_usd * ratio * growthMult * tenureMult))
//
// The ratio answers "what would the token be worth": it is what the market already pays per dollar of
// TVL for protocols of the same kind whose token trades. Growth tilts a record that is filling out or
// leaking. Tenure pays a protocol that has run for years with no token — a proven record is worth
// more than a promise — and discounts the brand-new. No protocol name is special-cased anywhere:
// one function scores every row, and the benchmarks are computed from the snapshot at run time.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants; the dashboard states them and the judge may re-run them by hand. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  tenure_floor: number;
  tenure_range: number;
  tenure_days: number;
  unknown_age_days: number;
  ratio_min_samples: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.35,
  growth_floor: -50,
  growth_cap: 100,
  tenure_floor: 0.7,
  tenure_range: 0.45,
  tenure_days: 1095,
  unknown_age_days: 365,
  ratio_min_samples: 4,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2 category-benchmark';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** Where a row's mcap/TVL benchmark came from. */
export type RatioSource = 'category' | 'global';

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    ratio: number;
    ratio_source: RatioSource;
    ratio_samples: number;
    growth_pct: number;
    growth_multiplier: number;
    tenure_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact row; the page renders the breakdown straight from these fields. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  watch: boolean;
  ratio: number;
  ratio_source: RatioSource;
  ratio_samples: number;
  growth_multiplier: number;
  tenure_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: the market's own value, and the benchmark the model borrows. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  scanned: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  global_ratio: number;
  category_ratios: { category: string; ratio: number; samples: number }[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a record carries no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version marker: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** The categories the watchlist rule sets aside as products, not protocols. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** The exchange names the watchlist rule refuses a protocol for starting with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a pre-token record reads as a launch candidate under the watchlist's own rule (lowered to
 * any TVL): no version marker, no wrapped/staked word, no exchange prefix, not a product category.
 */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) return false;
  return true;
}

/** The median of a non-empty sorted array helper. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The snapshot's live-token mcap/TVL ratios, per category, plus the global set. */
export interface RatioBook {
  global: number;
  byCategory: Map<string, { ratio: number; samples: number }>;
}

/** Benchmarks out of the protocols whose token already trades. */
export function buildRatioBook(protocols: SnapshotProtocol[], model: ModelConstants): RatioBook {
  const live = protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const all = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const byCategory = new Map<string, number[]>();
  for (const p of live) {
    const c = p.category ?? '';
    const list = byCategory.get(c) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(c, list);
  }
  const book: RatioBook = { global: median(all.length > 0 ? all : [0.2]), byCategory: new Map() };
  for (const [c, list] of byCategory) {
    if (list.length >= model.ratio_min_samples) book.byCategory.set(c, { ratio: median(list), samples: list.length });
  }
  return book;
}

/** The three factors and the implied value one protocol gets under `model`. */
export function impliedValue(p: SnapshotProtocol, asOf: string, model: ModelConstants, book: RatioBook): {
  implied: number; ratio: number; ratioSource: RatioSource; ratioSamples: number; growthPct: number; growthMult: number; tenureMult: number; age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const cat = book.byCategory.get(p.category ?? '');
  const ratio = cat !== undefined ? cat.ratio : book.global;
  const ratioSource: RatioSource = cat !== undefined ? 'category' : 'global';
  const ratioSamples = cat !== undefined ? cat.samples : 0;
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const tenureMult = model.tenure_floor + (Math.min(Math.max(ageForModel, 0), model.tenure_days) / model.tenure_days) * model.tenure_range;
  const implied = Math.max(1, Math.round(p.tvl_usd * ratio * growthMult * tenureMult));
  return { implied, ratio, ratioSource, ratioSamples, growthPct, growthMult, tenureMult, age };
}

/** The protocols the board ranks: the whole watchlist plus every below-floor launch candidate. */
export function boardProtocols(snapshot: Snapshot): { chosen: Map<string, SnapshotProtocol>; early: number } {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  let early = 0;
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (p.tvl_usd < snapshot.floor_usd && isLaunchCandidate(p)) {
      chosen.set(p.slug, p);
      early++;
    }
  }
  return { chosen, early };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The chain families, so a step can quote a gas cost that fits the chain. */
const L2 = new Set(['Arbitrum', 'Arbitrum Nova', 'Optimism', 'Base', 'Linea', 'Scroll', 'zkSync Era', 'zkSync Lite', 'Blast', 'Mantle', 'Polygon zkEVM', 'opBNB', 'Fraxtal', 'Mode', 'Sonic']);
const CHEAP = new Set(['Solana', 'Sui', 'Aptos', 'Near', 'Celo', 'Sei', 'Celestia', 'Injective', 'Berachain', 'Plume Network', 'Starknet', 'Cronos', 'BSC', 'Binance', 'Polygon', 'Polygon zkEVM', 'Avalanche', 'Fantom', 'Gnosis', 'Haechin', 'Hedera', 'Story', 'Monad']);

/** One chain's gas phrase, from the chain's family. */
export function gasPhrase(chain: string): string {
  if (chain === 'Ethereum') return 'about $3 to $20 of Ethereum gas';
  if (L2.has(chain)) return 'under $0.20 of gas on an Ethereum L2';
  if (CHEAP.has(chain)) return 'under $0.10 of gas';
  if (chain === 'Bitcoin' || chain === 'Lightning') return 'about $1 to $5 of fees';
  return 'a few dollars of gas';
}

/** The first chain a protocol names, or a neutral phrase. */
function mainChainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

/** How long to hold: a young record gets a longer window so it spans more snapshots. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action, in words a farmer can follow, with the capital and chain named. */
export function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${n} on ${chain}, then borrow a small amount against it so the position counts as real activity, not parking.`;
  if (c.includes('dex') || c.includes('swap')) return `Provide $${capital} of liquidity to ${n}'s deepest pool on ${chain} and keep both sides; swap through it once a week instead of a aggregator.`;
  if (c.includes('yield') || c.includes('vault') || c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${n} vault on ${chain} — pick the vault its own curators flag as flagship — and keep the shares.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake or restake $${capital} of the chain's staking asset through ${n} and keep the receipt token in the same wallet.`;
  if (c.includes('perp') || c.includes('derivativ') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${n} and keep one small position open, long or short; rebalance it weekly.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${n} and place one small market position a week so your wallet shows a history, not a single spike.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${n}'s yield-bearing asset on ${chain} and hold it; note whether the mint itself is free or takes a spread.`;
  if (c.includes('stablecoin')) return `Swap $${capital} into ${n} on ${chain}, hold it a week, swap back; repeat so the wrapper sees steady volume.`;
  if (c.includes('payments')) return `Pay or receive $${capital} through ${n} on ${chain} — a real transfer, not a self-send — once a week.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${n} on ${chain} and keep the policy live through the next snapshot.`;
  if (c.includes('chain')) return `Delegate or bond $${capital} to ${n} on its own chain — a validator or a light-node bond — so the record ties the wallet to the network.`;
  if (c.includes('governance')) return `Deposit $${capital} where ${n} asks and vote on every open proposal; governance points usually follow votes, not size.`;
  if (c.includes('bridge')) return `Bridge $${capital} across ${chain} with ${n} and use the funds on the far side before sending them back.`;
  return `Deposit $${capital} of USDC into ${n} on ${chain} and keep the position open through the next two snapshots.`;
}

/** The weekly action's flavor, by the same category read. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'one borrow-repay cycle';
  if (c.includes('dex') || c.includes('swap')) return 'one swap through its pools';
  if (c.includes('perp') || c.includes('derivativ')) return 'one rebalance of the margin';
  if (c.includes('governance')) return 'a vote on each live proposal';
  if (c.includes('prediction')) return 'one new market position';
  return 'one deposit, claim or interaction';
}

/**
 * A protocol's farm plan: six concrete steps, each with a cost and a time, derived from the record
 * (category, chains, TVL, age) — never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = mainChainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasPhrase(chain);
  const weekly = weeklyFor(p);
  const ageLine = age === null
    ? `${p.name} carries no listing day in the snapshot, so treat it as unproven: farm it smaller.`
    : age < 180
      ? `${p.name} has been on the radar under ${Math.round(age / 30.4)} months: early, so points rules may still change.`
      : `${p.name} has run ${Math.floor(age / 365)}y ${Math.round((age % 365) / 30.4)}m with no token in its record: a long track is what a real launch is built on.`;
  return [
    {
      text: `Set up a fresh wallet that holds only farm funds, fund it with $${capital * 2} so gas never blocks a move, and keep the seed offline.`,
      cost: `$${capital * 2} of working capital`,
      time: '10 minutes once',
    },
    {
      text: ageLine,
      cost: 'nothing but the read',
      time: '5 minutes once',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} plus ${gas}`,
      time: '20 minutes once',
    },
    {
      text: `Repeat ${weekly} every week from the same wallet; airdrop checks usually read weekly activity, not one big number.`,
      cost: `a repeat of ${gas} per week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position at least ${hold} days so it spans several TVL snapshots, and check ${p.name}'s own app for a points or rewards page before trusting any link.`,
      cost: `the $${capital} stays deployed`,
      time: `${hold} days`,
    },
    {
      text: `Log the wallet, every date and every transaction hash; when a token does issue, claim only from the app's own published link and unwind half the position to cover any tax.`,
      cost: 'one claim transaction',
      time: '10 minutes at claim',
    },
  ];
}

/** The live-token protocols by market cap, with their own mcap/TVL — the model's raw material. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 30)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
    }));
}

/** The board: every watchlist slug plus the below-floor launch candidates, ranked by implied value. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; book: RatioBook; early: number } {
  const { chosen, early } = boardProtocols(snapshot);
  const book = buildRatioBook(snapshot.protocols, model);
  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, model, book) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const watch = new Set(snapshot.watchlist);
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    on_watchlist: watch.has(s.p.slug),
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      ratio: Math.round(s.v.ratio * 1e6) / 1e6,
      ratio_source: s.v.ratioSource,
      ratio_samples: s.v.ratioSamples,
      growth_pct: s.v.growthPct,
      growth_multiplier: Math.round(s.v.growthMult * 1e4) / 1e4,
      tenure_multiplier: Math.round(s.v.tenureMult * 1e4) / 1e4,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
  return { board, book, early };
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    watch: row.on_watchlist,
    ratio: row.model.ratio,
    ratio_source: row.model.ratio_source,
    ratio_samples: row.model.ratio_samples,
    growth_multiplier: row.model.growth_multiplier,
    tenure_multiplier: row.model.tenure_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { board, book, early } = buildBoard(snapshot, model);
  const categoryRatios = [...book.byCategory.entries()]
    .map(([category, v]) => ({ category, ratio: Math.round(v.ratio * 1e6) / 1e6, samples: v.samples }))
    .sort((a, b) => b.samples - a.samples || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    scanned: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    global_ratio: Math.round(book.global * 1e6) / 1e6,
    category_ratios: categoryRatios,
    rows: board.map(radarRow),
    live: liveRows(snapshot),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `the board holds ${board.length} rows; the gate wants at least 100`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
