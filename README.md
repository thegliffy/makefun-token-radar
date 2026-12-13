[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/thegliffy/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/thegliffy/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar — a make.fun token-radar-01 entry

What would a pre-token protocol's token be worth **today**, if its DefiLlama record stayed exactly as
it is? This radar answers that for every protocol the sealed snapshot lists without a token, ranks the
answers, and hands the reader a farm plan in dollars and minutes for each one.

## The model (`radar-3 tiered-benchmark`)

One function scores every row; no protocol name is special-cased. For a pre-token protocol:

```
implied FDV = TVL
            × mcap/TVL benchmark   (tiered, per row: median over the snapshot's live-token
                                    protocols of the same category, ≥4 samples; else of a kindred
                                    category family, ≥4; a family of 1–3 is log-blended toward the
                                    global median; the global median is the last resort, not default)
            × growth tilt          (1 + 0.35 × clamp(7d TVL change, −50%, +100%) / 100%)
            × tenure tilt          (0.70 → 1.15 over 3 years since listing; unknown age = 1 year)
```

The benchmark is the market's own price per dollar of TVL, computed at run time from the snapshot:
take the protocols whose token already trades, and read what the market pays per dollar of their TVL,
per category. A family is every category whose label shares a meaningful word with the protocol's
own — derived from the snapshot's category strings, no hardcoded name lists — so thin sectors borrow
from their neighbours instead of falling back to one global number. A thin family is blended toward
the global median on a log scale (the peer median keeps n/(n+2) of the weight, so a single outlier
cannot run away with a sector). Every row prints which benchmark it used. On the current snapshot's
178 rows: 79 price off their own category, 6 off a kindred family, 84 off a thin family blended
toward global, and only 9 fall back to the global median alone (was: everything but the four seeded
categories). Growth tilts a record that is filling out or leaking; tenure pays a protocol that has
run for years with no token — a proven record is worth more than a promise.

Implied FDV rewards size, so the board carries a second, size-independent opportunity column: the
implied FDV/TVL multiple and the airdrop value it implies per $100 deployed. Heuristic, stated in
full: a deposit is your share of TVL at launch, and a launch usually floats 0.5–2% of its FDV to
early users, so $100 × (implied FDV ÷ TVL) × 0.5–2%. Sorted by it, a small protocol priced at ×0.4
out-ranks a giant at ×0.05. The $50.0m floor is the snapshot's own watchlist line: the watchlist sits
above it; below it the radar keeps only records its launch-candidate rule still reads as pre-token.

DefiLlama records are not proof: a row with no token means the record lists none, never that none
exists. The implied FDV is this radar's claim, not make.fun's.

## The board

The watchlist's 40 slugs (the house floor: ≥$50M TVL, no token, not a wrapped/staked/bridged product)
in full, plus every below-floor protocol that passes the same launch-candidate rule — 178 rows ranked
by implied FDV, or by the FDV/TVL multiple with one click. Every row carries its chains, TVL, 7-day
change, time on the radar, the benchmark it priced off (category name, or the global fallback), the
implied FDV/TVL multiple with its airdrop-per-$100 band, and eight farm steps with a cost and a time
each — read from the record: its chains name the gas and the coin, its category names what you
deposit into, its flags and category write a one-line risk callout, and a payoff step runs the
per-$100 arithmetic before you commit.

## Running it

Node 22+, no dependencies, TypeScript run directly (erasable syntax only):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/token-radar-01-kit/input/snapshot.json
```

It writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and finally `dossier.json`
(vendored `vendor/makefun-board.ts`, the scorer's own builder) into the output directory.
Open `out/dashboard/index.html` in a browser — the page is static, reads `../data.js`, no framework,
no network. Routes: `#/board?cat=&q=&tier=&sort=`, `#/protocol/<slug>`, `#/live`, `#/model`;
`fold=1` on any route opens it without the hero, as a compact deep link.

## The dashboard

A bright, high-contrast board (warm cream, coral/teal/amber): medals for the top three, growth pills,
value bars, ★ for watchlist rows; search + category + tier filters; sortable columns (red is reserved
for warnings — value headlines are teal, benchmarks gold); a detail view per protocol led by a gold
PRE-TOKEN badge, the category chip (with a plain-language note on what that category is), the record,
the pricing math term by term including which benchmark tier was used, and the farm plan as a numbered
timeline; a live-token table (the market's own values the benchmarks are drawn from); and a model page
listing every constant and every benchmark the board uses, tiered, with sample and row counts. The
snapshot carries no protocol URLs, so the radar links to none. The hero illustration was generated on
a local ComfyUI lane and hand-checked (no text artifacts, no personal information).

## Layout

- `main.ts` — the program: reads the snapshot, scores, gates, copies, writes the dossier last.
- `lib/model.ts` — the model: parsing, the launch-candidate rule, benchmarks, pricing, farm plans, gate.
- `vendor/makefun-board.ts` — the vendored dossier builder (byte-identical to the starter's).
- `dashboard/` — static page: `index.html`, `app.css`, `app.js`, `img/hero.png`.
- `screenshots/` — board, detail, filtered views, captured from the running page in headless Chromium.
