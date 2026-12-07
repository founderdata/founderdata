# Dashboard design

How the React dashboard (`src/dashboard`) looks and moves. Read this before you build or restyle a screen. The tokens
live in `src/dashboard/styles.css` and `tailwind.config.js`; the components in `src/dashboard/components/ui/`
(import them from `components/ui`).

The look is the one of founderdata.app, kept dense: a white page, gray panels without resting shadows, pill controls
and pill tracks, large light titles and numbers in their data color, and one accent. The dark theme is the site's dark
product panel. Light and dark are equally finished. A screen earns attention
with its numbers. Brand mint appears only where FounderData itself speaks (the logo, sign-in, live moments, the primary
button in dark).

## Color

Use the Tailwind names below. Each reads a CSS variable, so one class works in both themes; never write a hex value or
a `dark:` color variant for anything these cover.

| Role | Class | Notes |
|---|---|---|
| Page | `bg-paper` | The bottom layer: white in light (#ffffff), #07080b in dark. No wash. |
| Panel | `bg-white` | A card. The site's card gray in light (#f5f5f2), #101116 in dark. `.card` sets it. A filled card is for something you act on (a queue item, a setup step). |
| Data panel | `.panel` | Numbers and charts you read: a hairline on the page color, no fill. Wells inside it keep `bg-stone-50`. Prefer it to `.card` for read-only data. |
| Surface | `bg-surface` | Between the page and a panel (#fafaf8 / #0c0d11): a quiet band, the Pro paywall stage. |
| Well, hover | `bg-stone-50` | A well inside a panel (#ecece8 / #17181e), a row hover. `.card-well` is the site's name for `.card-inset`. |
| Fill on the page | `bg-stone-100` | A fill that sits on the page, a skeleton. |
| Raised | `bg-raised` | White in light, #16171d in dark: menus (`.pop`), inputs, the raised tab of a track, the evidence drawer. |
| Tint | `bg-ink/[0.055]` | The translucent ink of `.btn`, `.seg`, `.chip`; `bg-ink/[0.06]` marks the current tab or nav entry. It reads on the page and on a panel alike. |
| Accent | `--btn-bg`, `--btn-fg` | The primary button: ink on light, mint on dark, as on the site. `.btn-dark` uses it. |
| Hairline | `border-stone-200` or plain `border` (#e5e5e7 / #202127) | Where two same-colored surfaces meet: table rows, tiles in a strip, the scrolled header, the sidebar's edge, and the edge of a data panel (`.panel`). |
| Text | `text-ink` | Headings, numbers, labels that matter. #1a1a1c / #f2f2f0. |
| Secondary text | `text-stone-500` | Descriptions, column headers, stat labels. #606065 / #a0a1a6. The text ramp is the site's cool gray, not warm. |
| Muted text | `text-stone-400` | The lightest shade that may carry text (#6a6a6f / #84858b: AA 4.5:1 on the page, a panel and a well in both themes). |
| Set-back title | `.title-mute`, `text-titleMute` | The second half of a two-part title, same size (#88888e / #6b6d74). Large text only: 3:1 or more on the page and a panel. |
| Decoration | `text-stone-300`, `bg-stone-300` | Dashes for "not measured", off dots. Never text a person must read. |
| On a fill | `text-onFill` | Text on a solid teal, blue or mint fill (live pills). Dark in both themes: white on these fills is 3:1 or less. Heatmap cells keep `text-ink` on a fill capped at 70 %. |
| Visitors | `visitors`, `visitorsSoft` | Blue. Every visitor, session or traffic series. |
| Money | `revenue`, `revenueSoft`, `revenueText` | Deep teal: #0f766e in light, #2dbebe in dark. Every money number and series: revenue, MRR, worth, its tile dot, bars and legend. `text-revenue` and `revenueText` are the text shades (#0d6861 and #60d6d4), 5.6:1 or more on the page, a panel and the `revenueSoft` tint. Dark teal sits about 20 degrees of hue bluer and darker than brand mint (#2ee6a6), so money never reads as the logo. |
| Agent | `agent`, `agentSoft`, `agentText` (`text-agent`), the `violet-*` ramp | Violet: #6d4bd8 in light, #a98bff in dark. Only what the coding agent wrote or did: its last session, a handed task, an "Ask agent" action. `agentText` is 6.4:1 or more on the page, a panel and `agentSoft`. Never a data series. `Badge` and `StatusChip` take `tone="agent"`. |
| Brand | `brand`, `brand-text`, `brand-soft`, `brand-navy` | Mint and navy from the logo. `brand-text` for mint text (AA), `brand` for dots and glows. |
| Status | `emerald-*`, `amber-*`, `red-*`, `sky-*` | Good, warning, bad, info. `-50` chip background, `-700` chip text. Red means broken, at risk or worse, and nothing milder. |
| Count | `CountBadge` | A count beside a nav entry or tab is ink on a quiet tint, always. `broken` adds a small red dot on its corner when some of what it counts is broken. Its `label` is also its tooltip and says what it counts ("8 unread threads"). |
| Focus | `focus` | The ring color: ink in light, mint in dark, as on the site. Global `:focus-visible` already draws it. |

Blue and teal are data colors and mean the same thing on every screen. A third series takes `stone-400` or a chart
note color (`--note-*`), never brand mint. No chart note color is teal or blue: a release note is orange (#ea580c,
#fb923c in dark), so a note line never reads as money or traffic. Brand mint never draws data.

**Where the globe lives.** On the Brief, in the Live card (`components/home/LiveCard.tsx`), and full screen at
`/live`. From lg up the card heads the right column, beside Needs you: the money, agent and reach rows above keep the
first screen, and the globe shows on the first scroll at 1440x900. In core, with no reach row, the card's top is on
the first screen.
On a phone it comes after Needs you and the four numbers, full width, with a 264 px globe. The card shows the last 24
hours and the people online now, the count line ("3 online now · 1,204 visitors and 9 purchases in 24 hours"), the 4
newest purchases, 3 on a phone, and the top 3 places. Its header is one link to `/live`. The sidebar's Live entry,
the phone's Products sheet and the top bar's online count open `/live` too. `/live` opens on 24 h, with Now, 30 min and 1 h beside it, a back link to the
Brief, Where they came from (the top 4 places) and Where they bought (the window's money and its purchases, trials
and sign-ups).

**Cost of the card.** The globe's chunk loads when the card comes within 320 px of the viewport. The card polls
`GET /api/live?places=0` every 30 s and asks for the day's places every 5 minutes, only while it is on screen and the
tab is visible (`useLive` `paused`, `pollMs`). The online count in the sidebar and the top bar comes from
`/api/sites`, which the shell reads anyway. Every globe stops drawing while it is off screen or the tab is hidden.

**The live globe draws in the data colors.** `components/live/GlobeView.tsx` and its flat map fallback draw people in
blue: a bright glow with a slow pulse for each person online now, and a dimmer dot sized by visitors for each city of
the window (24 hours on the card; 30 min, 1 h or 24 h on `/live`). Purchases are teal, with a solid core and a slow
pulse, so a city where someone bought stays findable under the blue. Trials, sign-ups and the primary goal are small
gray dots. The land grid is gray and draws no data. Brand mint is the halo around the sphere only, a live moment. With
reduced motion the globe stands still: no spin, no pulse, no turn toward a new purchase. Hovering or tapping a marker
shows its city, the window's visitors there, who is online there and what was bought from there (`spotOf` in
`components/live/summary.ts`). A list row lights its marker on hover or focus. The legend under each globe
(`GlobeLegend`) has the same words on the card and on `/live`: Online now, Visitors in 24 hours (or the window
picked), Purchases, Trials and sign-ups. In light the sphere is white on the page color; in dark it is the landing's
dark product panel. A screen reader hears a summary instead of the globe: the counts, the top places and the newest
purchase (`globeSummary`).

## Type

Inter Variable, self-hosted (latin subset, `font-display: swap`, a metric-matched Arial fallback so the swap moves
nothing), with `cv11` and `ss03` on and body tracking at -0.011em, as on the site. Weights run from 450 to 540:
`font-semibold` is 540 and `font-bold` 600, never heavier. Prose uses proportional figures, as the site does, because Inter's tabular set also widens the hyphen. Numbers that must line up are tabular: every table, `.stat-num`, and the `tabular-nums` utility on a column of values.

| Use | Class |
|---|---|
| Page title | `text-display` (34/40, 480, -0.04em) |
| The Brief's headline | `text-brief` (28 to 36 px, 450, -0.04em), its status half in `.title-mute` |
| A lens view's story line | `StoryLine` (22, 28 from sm, 450, -0.03em): the first sentence ink, the rest `.title-mute` |
| Get started headline | `text-headline` (40 to 60 px, 460), one serif accent word |
| Heading inside a page | `text-h2` (22/28, 500, -0.03em): a Settings group, a notice before sign-in |
| Section title | `text-title` (17/24, 520, -0.02em); the Brief's panel titles are 17 px at 500 |
| Card title | `CardHeader`, site `Card` (15/24, 520, -0.015em) |
| The one large number of a card | `text-hero` (48/52, 480, -0.045em): Home's revenue (40 px below sm), Live's online count |
| Headline number | `text-stat` (30/36, 500, -0.04em); the Brief's vitals 34 px. In its data color: `.stat-num-revenue`, `.stat-num-visitors`, else ink |
| Stat label | `.stat-label` (13, 500, `stone-500`), a 7 px round swatch before it |
| Eyebrow | `.eyebrow` with `.eyebrow-dot`: 13 px, 500, muted, sentence case, a 7 px mint dot. The Brief's date line, the evidence drawer, Get started. |
| A strong line | `text-[15px]`: a site name, a card's own heading, a field on a phone |
| Body | `text-sm` (14) |
| Controls, table cells | `text-[13px]` |
| Fine print, axis labels | `text-xs` (12), `text-[11px]` |
| Group labels | `text-[12px] font-medium text-stone-400`, sentence case (`.menu-label`, the sidebar's Products and Views). No uppercase eyebrows. |

These are the only sizes: 11, 12, 13, 14, 15, 17, 22, 26 (a product's name), 28, 30, 34, 48, and the fluid headline sizes above. Nothing is smaller than 11 except the 9 px Pro mark in
the section row. The word marks keep their own sizes (16 in the bar, 17 on the logo link).

Sentence case everywhere. Titles and headline numbers are lighter and tighter than body text; labels stay small and
quiet; body (14) and table (13) sizes keep the density. A two-part title sets its second half in `.title-mute` at the same size, never smaller and bolder.
Instrument Serif sets one accent word in the Get started headline, as the site's hero does, and nothing else.

## Icons and avatars

No emoji anywhere in the dashboard. They render differently on each OS and ignore the theme. Channels, devices,
browsers and platforms without a favicon use `Glyph` from `components/Icons.tsx`: 24-unit paths, a 1.75 stroke, in the
text color. A domain's icon (`Favicon`) comes from `GET /api/favicon/:domain`, which answers `204 No Content` for a
domain without one, so the console shows no failed request. The component reads the 204 as "no icon", draws the glyph
and does not ask for that domain again for a day. A visitor's avatar (`Avatar`, or `AvatarMark` inside an SVG chart) shows the person's initials when the
site named them, or a 5 by 5 pattern from the visitor id, in a stone tone. Country flags are the one exception: a flag
names a country, so it stays, and an unknown country shows the globe glyph. `test/dashboard-ia.test.ts` fails on an
emoji in `src/dashboard`.

## Space, radius, elevation

- Spacing follows Tailwind's 4 px scale. Cards pad `p-5` (20) or `p-3` for a breakdown list; gaps between cards are `gap-4`.
- Radii, the only ones: panel `rounded-card` (28, the site's `--radius-card`; dialogs, the palette and the evidence drawer too), menu `rounded-menu` (16), well
  `rounded-inset` (14), field and 36 px icon tile `rounded-field` (12), a row inside a menu `rounded-[10px]` (concentric
  with the menu's padding), a list row's hover or a bar `rounded-lg` (8), inline code and kbd `rounded-md` (6), a legend
  swatch or a favicon `rounded-[3px]`, and `rounded-full` for every button, tab, segmented control, chip, badge and nav
  entry. No `rounded-xl` or `rounded-2xl`.
- Elevation, the site's values: panels rest flat (`shadow-card` is `none`). `shadow-raised` (a lifted item, a raised
  tab: `0 1px 2px / 5%, 0 12px 32px -14px / 16%`), `shadow-pop` (menus, tooltips, `.pop`), `shadow-float` (dialogs, the
  palette, the evidence drawer; `shadow-overlay` is its older name and the same value), `shadow-btn` (the primary
  button's lift). In dark each adds a lit top edge, `inset 0 1px 0 rgb(255 255 255 / 0.06)`.
- Atmosphere: at most one per page. `.fd-atmos` puts a soft mint and blue glow over a faint dotted grid behind the
  Brief's headline, masked out at every edge, never behind numbers. `.divider-glow` is a 1 px rule that fades at both
  ends, for a break between two bands (the Brief's More detail).
- Surfaces nest one step at a time: page, panel (`bg-white`), well (`bg-stone-50`). A `.card` inside a `.card` drops to
  the well by itself, and `.card-inset` is the well for a table frame, a setup row or a note block. A panel's border is
  transparent, so it keeps its size; it separates from the page by fill alone.
- `.card-hover` (a panel that is a link) deepens its fill one step on hover. Nothing moves.
- **Cards whose lists differ in length** (the breakdown cards, a pair of tables) do not stretch to the taller one: a
  stretched card leaves a gap inside itself. They sit in two columns that each stack their own cards, so every card
  ends where its content ends and the columns finish within one row of each other (`Dashboard.tsx`). Below lg the
  columns become one stack in the same order. Cards that are meant to match (two tiles with the same number of
  figures) stay in a plain grid row.

## Motion

Fast, and only where it explains a change. Animate `transform` and `opacity` only, so the browser composites them.

| Token | Value | For |
|---|---|---|
| `duration-fast`, `--dur-fast` | 120 ms | Hover, press, color changes |
| `duration-base`, `--dur-base` | 180 ms | Menus, fades, tooltips |
| `duration-slow`, `--dur-slow` | 240 ms | Entrances, sliding thumbs, theme crossfade |
| `duration-slower`, `--dur-slower` | 320 ms | Dialogs, number ticks, bar growth |
| `ease-out`, `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Default for everything that arrives |
| `ease-spring`, `--ease-spring` | `cubic-bezier(0.34, 1.36, 0.64, 1)` | Dialogs and toasts, a slight overshoot |
| `ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Loops (shimmer, the sign-in glow) |

Rules:

- Entrances play once, on first mount. Data refreshes do not replay them; numbers tick and bars glide instead.
- Exits are instant. A closing menu or dialog disappears; nobody waits for it.
- Nothing blocks input while it animates.
- `prefers-reduced-motion` collapses every animation and transition to its end state (a rule in `styles.css`). In
  JavaScript, check `prefersReducedMotion()` before you start one.
- Two sanctioned exceptions to transform-only: the sliding thumb of `Tabs` and `Segmented` animates its width (one
  small absolutely placed element), and the chart draw-in animates the chart svg's `clip-path`.
- Recharts' own animation stays off (`chartAnim()`): under load or in a background tab it stuck on an empty plot. A
  chart draws in with `ChartReveal` instead, a CSS wipe that always ends with the data on screen.

| Motion | Use | What it does |
|---|---|---|
| Enter | `Reveal`, `Stagger`, `.fd-reveal`, `.fd-stagger` | A 6 px rise and fade, once, on first mount. `Stagger` spaces direct children 35 ms apart. Use it for a page's blocks and a list's first rows, never for rows that refresh. |
| Count up | `NumberTicker countUp`, `StatTile` (on by default) | Counts from zero once per page visit, the first time the number scrolls into view (520 ms, an exponential ease that is at 88 % after a third of it, so no in-between amount reads as real). A refetch, a period or filter change and a return to the tab tick between values (320 ms) instead. `countUp={false}` on a tile that should not. |
| Slide | `Tabs`, `TabRow`, `Segmented`, `SegTrack` | The active chip or thumb slides to the new choice (240 ms). |
| Scale in | `.pop-in` with `origin-top-left` or `origin-top-right`; `Modal` | Menus and popovers fade and scale from 96 % out of the corner they open from (180 ms). Dialogs spring in (320 ms). |
| Draw in | `ChartReveal`, `.fd-draw`; `.fd-grow` on inline SVG bars | A chart wipes in from the left once (640 ms); bars grow from their base, 18 ms apart. A refresh does not replay it. |
| Skeleton | `Skeleton*` | The block fades in after 120 ms, so a fast answer never flashes grey; a soft band sweeps it every 1.6 s. |

Ready-made animations: `animate-rise`, `animate-fade`, `animate-pop-in`, `animate-dialog-in`, `animate-spin`,
`animate-shake`, and the classes `.fd-reveal`, `.fd-stagger`, `.pop-in`, `.fd-draw`, `.fd-grow`.

## Charts

Every Recharts chart uses the helpers in `components/ui/chart.tsx`, so all charts share one look:

```tsx
import { chartDefs, chartGrid, chartXAxis, chartYAxis, chartTooltip, chartAnim, chartLine, ChartTooltip, SERIES } from '../components/ui';

<ComposedChart data={rows}>
  {chartDefs()}
  <CartesianGrid {...chartGrid} />
  <XAxis dataKey="day" {...chartXAxis} />
  <YAxis {...chartYAxis} />
  <Tooltip {...chartTooltip} content={({ active, payload, label }) => active && payload?.length ? (
    <ChartTooltip title={label} rows={[{ label: 'Visitors', value: fmtNumber(payload[0].payload.v), color: SERIES.visitors }]} />
  ) : null} />
  <Area dataKey="v" type="monotone" fill="url(#fd-visitors)" {...chartLine(SERIES.visitors)} {...chartAnim()} />
  <Bar dataKey="r" fill="url(#fd-revenue-bar)" radius={[4, 4, 0, 0]} {...chartAnim()} />
</ComposedChart>
```

- Horizontal hairline grid only, no axis lines, 11 px muted ticks.
- Lines 2 px with a soft gradient area under them (`fd-visitors`, `fd-revenue`). Bars round their top corners 4 px.
- One tooltip style (`ChartTooltip`): a muted title, rows with a square swatch and right-aligned tabular values.
- Call `chartDefs()` as a function inside the chart; Recharts drops unknown components.
- **Many series.** A chart that draws one line or column per site, source or other category names at most 5 of them,
  the 5 largest, each in its own categorical color. From the sixth series on, the rest fold into one grey "Other"
  line (`foldSeries`, `MAX_NAMED_SERIES`), in both themes; its legend entry and its tooltip row read "Other" in
  `--stone-400`. A metric that does not add up (a rate, an average) cannot fold: the chart shows the 5 largest and
  says how many lines it draws. Blue stays visitors, teal revenue and mint FounderData's own color, so the
  categorical slots never use mint and never use teal for a name.
- **Markers on the x axis** (notes, avatars on bars) never print over each other. The chart measures its plot width;
  note markers closer than a 16 px disc and a 2 px gap share the first one's place and show the count of their notes
  (the hover card lists them), and avatars on the bars keep 22 px apart, the days with the most new customers first
  (`lib/chartMarks.ts`).
- Inline SVG charts take the same CSS variables: `--chart-grid`, `--chart-axis`, `--chart-cursor`, `--chart-dot-ring`.

### Today so far

A period that ends now has a running last bucket, and drawn like the others it reads as a crash to zero. `/api/home`
answers `partial` for it. `splitPartial(rows, keys, partial)` adds `<key>Full` (the finished buckets) and `<key>SoFar`
(the last finished bucket and the running one); draw the first as usual and the second with `chartSoFar(color)`,
dashed and lighter, and add `SO_FAR` to the running bucket's tooltip title. A bar chart gives the running bar
`SO_FAR_BAR_OPACITY`. `Sparkline partial` and the Brief's `AreaSpark partial` draw the last segment dashed with a
hollow dot. A "busiest day" or peak counts finished buckets only.

## Loading, empty, error

Every block that loads data has these three states, and each has one look across the app.

- **Loading.** Show the shape of what is coming: `SkeletonTile`, `SkeletonChart`, `SkeletonRows`, `SkeletonText`, sized
  like the real content so nothing jumps. Skeletons use the `--skeleton` token, which reads on the page and on a panel
  in both themes; never draw a grey block of your own (`bg-stone-100` on a panel is invisible in light). When old data
  is on screen and new data loads, keep the old data and dim it to `opacity-60`. No spinners for page content;
  `Spinner` is for a button that is working.
- **Empty.** `EmptyState`: say what is missing, then the one next step. "No visits in this period", "Connect Search
  Console to see queries". Never a bare 0 standing in for "not measured"; show a `–` in `text-stone-300` with a title.
- **Holding the height.** Loading and a failed load keep the loaded block's height (a breakdown card holds ten rows
  and its footer, the Overview card 627 px from lg), so an answer or a Try again that works moves nothing below it. An
  empty answer is the one state that may be shorter. When the request says how big the answer will be (a row limit, a
  number of sites), size the skeleton from that, not from a fixed guess.
- **A part that fails alone.** A part of a page whose answer has the wrong shape shows `ErrorState` with Try again
  where that part goes, and the rest of the page stays. Wrap each independent part (a widget, a tab, a grid of cards)
  in its own error boundary that resets when a fresh answer arrives, so one bad answer never takes the page down.
- **A whole section that failed** shows one card with `ErrorState` ("The numbers did not load", the server's message,
  Try again) where the section's content goes, not one error per card. A tile whose own request failed shows the muted
  dash with "This number did not load" in its title, never a skeleton that waits forever.
- **Error.** `ErrorState` where the content would be (`compact` inside a card): a title, the server's message and a
  "Try again" button. `ErrorLine` (site/primitives) when older data stays on screen under it. `Note tone="error"` for a
  problem inside a form or a setup row. All three use `.err-box` or the same red glyph. A failed request never shows
  an empty state: "No payments in this period" after a 500 is a false claim. Forms use `FormError` (from
  `ui/AuthShell`) and mark the field `aria-invalid` with `aria-describedby` pointing at the message, which sits under the field it is about; a failed submit moves focus to that field (or to the message when it names none). A toast is for the result of an action, never for a lasting problem: deleting a site, adding or removing a channel each end with one.
  A signed-out address that is not a page (`/join/short`, `/share/`) ends on the same "does not work" card as a dead token, never on a skeleton; a signed-in address no page has opens Home and the address bar follows.

## Detail pages inside a section

A page for one thing inside a section (an experiment, an error issue, a form to start one) opens with a header outside
its cards: a back link (`btn-ghost btn-sm -ml-3` with a left chevron, named after the list it returns to), then the
thing's name as the page title (`text-display` for a short name, 22 px at weight 540 for a long one such as an error
message), its chips, one muted line of facts, and its actions on the right (below on a phone).

## States every control has

Hover, active (press scales to 0.97 on buttons), `focus-visible` (the global ring), disabled (`opacity-50`, no pointer
events), and where it applies loading (`Spinner` plus a verb: "Saving") and error. The base classes carry all of them;
add only what is specific to your control.

| Family | Classes | Look |
|---|---|---|
| Button | `.btn` (secondary), `.btn-dark` (primary), `.btn-ghost`, `.btn-danger` (Delete, Remove), `.btn-danger-fill` (the confirming button of a destructive dialog); sizes `.btn-sm` (32 px), default (36 px), `.btn-lg` (40 px); `.btn-icon` for an icon-only round button; `.btn-xs` for a 24 px text button at a card's foot ("Show all 31", "Export CSV", a Last touch / First touch pair with `aria-pressed`) | Pills. Secondary is translucent ink, primary is ink on light and mint on dark, ghost is text until hovered, danger is red text on the ink tint, danger fill is white on a red that is the same in both themes (5.6:1). Owner decision: the confirming button of every delete or remove dialog stays `.btn-danger-fill`, not a ink or ghost button. 40 px hit area at every size. A disabled primary sits on the ink tint with muted text. A repeated Delete in a list is `.btn-ghost .btn-sm` that turns red on hover, so a column of rows is not a column of red. |
| Tab | `.tabs`, `.tab`, `.tab-active` (`Tabs`, `TabRow`) | Pills of quiet text; the current one on an ink tint that slides. |
| Segmented | `.seg` (`Segmented`, `SegTrack`) | A pill tray of translucent ink; the pressed option on a white thumb (a lit one in dark). |
| Chip | `.chip` (28 px), `.chip-sm` (22 px), `.chip-dashed` (pending); `Badge` (20 px label), `StatusChip` (22 px state, `variant="dashed"`), `ChangeBadge`, `BasisChip` | Pills on the ink tint or a tone tint. A filter on the Overview is a `.chip` with a remove button. Never draw a chip from raw classes: what a thing is ("App", "New", "Customer") is a `Badge`, a state that changes ("Connected", "Paid") is a `StatusChip`. |
| Select | `.select` (36 px pill on the ink tint, house chevron), `.select-sm` (32 px); `<select className="input">` inside a form | A filter among pill controls is a `.select`, never a bare native select. |
| Input | `.input`; `.input-pill` (36 px pill for a toolbar search or filter), `.input-sm` (32 px); `.input-icon` on a leading icon | 12 px radius on the raised surface with a hairline. A `<select className="input">` gets the house chevron by itself; do not add your own arrow. |
| Menu | `.menu` on the panel with `.pop-in`, `.menu-item` per row, `.menu-item-danger`, `.menu-sep`, `.menu-label`; `useMenu` from `ui/menu` for its keys, or `Dropdown` (Toolbar) which has it | A 16 px panel with a pop shadow; rows are 36 px (44 px below lg), the current one (`aria-current="page"`, `aria-checked`) on the ink tint. Opening moves focus onto the chosen row (`aria-checked`, `aria-current`) or the first. ArrowDown and ArrowUp move between rows (wrapping), Home and End jump, Tab walks the rows in page order and the menu closes when focus leaves it, Escape closes and focuses the trigger, an item's action runs after focus is back on the trigger, so a dialog it opens returns focus there. Every menu that says `aria-haspopup="menu"` has `role="menu"` on the panel and `menuitem` or `menuitemradio` on the rows; `Dropdown` does it for its panel, its rows carry the role. A popup that holds a form (the custom period range) passes `popup="dialog"` and is not a menu. |
| Dialog | `Modal`, `confirmDialog` | A panel over a blurred page; it springs in, keeps focus inside and gives it back to the control that opened it however it closes: Escape, the x, a press on the backdrop (which must not take focus itself, so `preventDefault` on that mousedown), or an answer. The command palette is the same: Tab cycles between its field and Close, Escape closes it wherever focus is, and focus returns to what opened it. The close button is `.btn-ghost .btn-icon .btn-sm` with a 14 px x. A form dialog sits near the top (4 % of the screen down), so it does not jump while fields appear; a question (`confirmDialog`) is centered. A destructive question confirms with `.btn-danger-fill`. |
| Table | `Table`, `Row`, `Num` (site/primitives), `.fd-table` in `ScrollX` | See Tables below. |
| Tooltip, toast | `Tooltip`, `InfoTip`, `toast()` | See Components. |

## Do and don't

- Do reuse `.card`, `.btn`, `.btn-dark`, `.btn-ghost`, `.btn-sm`, `.chip`, `.input`, `.label`, `.tabs`, `.tab`, `.seg`,
  `.pop`, `.kbd`, `.code` and the `ui/` components before writing a new style. No page carries its own button, tab or
  card styling.
- Do keep blue for visitors and teal for money on every screen, including tooltips and legends.
- Do give every signed-in page the shared header (`Header`, see Header below). Never draw a top bar of your own.
- Do show a row of headline numbers as one `StatStrip`, a card header as `CardHeader`, a thin share as `MeterBar`.
- Do use `NumberTicker` for a headline number that changes with the period, and plain text for numbers in tables.
- Keep glow for brand moments (sign-in, live). Data cards stay flat.
- Write copy in sentence case, one idea per sentence, numbers over adjectives, no em dashes.

## Density and words

The dashboard is calm because it says less. Five rules, in the order they bite:

1. **No walls of text.** A card never opens with a paragraph. One short line (about 70 characters, `text-stone-500`) is
   the most a card shows by itself. Longer explanations go in an `InfoTip` on the card header or behind `Note`'s
   "More". A footnote under a table becomes an InfoTip.
2. **Quiet absence.** A comparison shows only when one exists. Missing is a muted dash with a title in a tile and
   nothing in a table cell; "no change" is a muted `0%`. Zero in a table cell is `text-stone-400`, an empty cell is a
   stone dash. "none", "no data before" and "no linked visit" do not repeat down a column.
3. **A number never touches its delta or unit.** A value, its `unit`, its badge and its sub line share one
   `flex items-baseline gap-2` row. `StatTile` does this; hand-rolled tiles do not.
4. **Empty states are small.** A missing integration inside a card is one `SetupRow` (about 64 px: icon, title, one
   muted line, one button). A whole empty section is a small centered `EmptyState`. Setup detail lives in Settings; the
   button links there.

5. **One compact rule for numbers.** Tiles, lists and chips show full numbers under 100,000 ("13,512", "$21,075");
   from 100,000 a compact one with a capital K or M ("128.4K", "$1.2M"), from `fmtNumber` and `fmtMoney(..., true)`
   in `lib/format.ts`. A column never mixes "$21K" with "$4,216".

Copy follows `unslop`: sentence case, one idea per sentence, numbers over adjectives, no em dashes. Shortening a
visible label moves the full definition into the InfoTip; it never drops it.

## Components

All in `src/dashboard/components/ui/`, exported from `components/ui/index.ts`.

**Controls, the site's pills.** `.btn` (secondary, a 5 % ink tint), `.btn-dark` (primary: ink in light, mint with ink
text in dark, with `shadow-btn`), `.btn-ghost`, `.btn-danger`: 38 px pills, `.btn-sm` 32, `.btn-lg` 44, `:active` scales
to 0.97. `.select`, `.input-pill`, `.seg` and the ask bar are 38 px too, so a row of controls lines up. `.chip` is a
24 px pill on a 6 % tint; `.chip-sm` 22. A tab row (`Tabs`, `TabRow`, `.tabs`) is a pill track on a 4.5 % tint with the
active tab raised on `raised` (lit in dark); a product's lens tabs are the same track (`.fd-raised-tab` marks the open
lens without the sliding thumb), the sub-view pills a quiet row under it. Sidebar rows are pills too.

**Skeleton** `Skeleton`, `SkeletonText`, `SkeletonTile`, `SkeletonChart`, `SkeletonRows`. Each group announces
"Loading" once.

```tsx
{data ? <Chart data={data} /> : <SkeletonChart height={240} />}
```

**NumberTicker** counts to each new value in 320 ms and holds the wider of the old and new widths. `countUp` counts from zero once per page visit (a new path starts a visit; a changed query or 2.5 s after the page's first number ends its count-ups); without it the first paint shows the value. Reduced motion and a background tab skip both.

```tsx
<NumberTicker value={overview.visitors} format={fmtNumber} className="text-stat" />
```

**Reveal, Stagger** first-mount entrance. `Stagger` (or the class `fd-stagger`) staggers direct children 35 ms apart without wrapping them.

```tsx
<Stagger className="grid gap-4 lg:grid-cols-3">{cards}</Stagger>
<Reveal delay={60} className="card p-5">...</Reveal>
```

**Sparkline** a small line with a soft fill and a dot on the last value; nulls are gaps.

```tsx
<Sparkline values={weeks} tone="revenue" height={28} label="Revenue, last 8 weeks" />
```

**StatTile, StatStrip** `StatTile` is the one headline tile: a label, a ticking value with an optional `unit`, a meta
line (change badge, `sub`, `footer`) and an optional sparkline pinned to the bottom of the tile. `value={null}` shows a
muted dash. `change` is a fraction: `undefined` means no comparison here and shows nothing, `null` means the period
before had no data and shows a muted dash with a title. `StatStrip` lays tiles out in one card: one row from lg up with
hairlines between tiles, in a hairline `.panel` (read-only numbers), two columns on phones (an odd last tile spans both), every tile as tall as the tallest, so
sparklines and meta lines align. Use it for every row of headline numbers; do not draw your own tile.

```tsx
<StatStrip label="Search totals">
  <StatTile label="Clicks" tone="visitors" value={s.clicks} format={fmtNumber} change={s.change} sub="28 days" spark={series} />
  <StatTile label="Average position" value={s.position} format={(n) => n.toFixed(1)} change={s.positionChange} invertChange />
</StatStrip>
```

`columns` sets the tiles per row from lg up; `flat` drops the card for a strip on top of a chart inside a card (it keeps a
hairline under itself). `display` shows a node instead of the number; `onClick` and `active` make the tiles series pickers.

**ChangeBadge, NoComparison** arrow and percent against the period before. `change` is a fraction; `invert` where lower is
better. A change under 0.5 % is a muted `0%`. `NoComparison` is the dash for a missing one.

```tsx
<ChangeBadge change={0.32} />  <ChangeBadge change={-0.04} invert />
```

**MeterBar** the 4 px share bar (stone track, fill by tone `visitors`, `revenue` or `muted`) that grows by transform.
`share` is 0 to 1. `Bar` in `site/primitives` is the same bar.

```tsx
<MeterBar share={row.visitors / total} tone="visitors" />
```

**Note** a one-line hint inside a card with a leading icon, 13 px, muted. `more` opens the rest in place under a "More"
button. Tones: `neutral`, `warn` (amber text), `error` (the one tone with a red box). Never a full-width banner otherwise.

```tsx
<Note more={<p>Search Console reports a position average, so it moves less than a rank check.</p>}>Positions are a 28-day average.</Note>
<Note tone="warn">Impressions fell 98 % since Oct 19.</Note>
```

**SetupRow** a "not connected yet" state inside a card in one row about 64 px tall: icon, one title line, one muted
line, one action. The row sits on the inset surface and wraps its button under the text on a phone.

```tsx
<SetupRow icon={EmptyIcons.plug} title="Connect Search Console" action={<a className="btn" href={settingsHref}>Open settings</a>}>Queries and pages appear after the first sync.</SetupRow>
```

**CardHeader** the header of a card: a 13 px semibold title, an optional `info` (an InfoTip), an optional one-line `sub`,
and `right` for controls. It has the paddings of `GCard` (`px-5 pb-3 pt-4`) and of `Card` in `site/primitives`, so every
card's title starts 20 px from the left and sits on the same line. Follow it with a body of `px-5 pb-5`.

```tsx
<section className="card"><CardHeader title="Top queries" info="Search Console, last 28 days." right={<Segmented ... />} /><div className="px-5 pb-5">...</div></section>
```

**Tables** (`site/primitives`: `Table`, `Row`, `Num`, `NoValue`, `Card`). The header is `text-xs font-medium text-stone-400`
at 36 px, rows are 40 px with a `border-stone-200/60` hairline and a `bg-stone-50` hover, numbers are right-aligned and
tabular. `Row` mutes a cell that is `0` or `'0'` and shows a stone dash for `null`, `undefined` or `''`; `false` renders
nothing. `Table align={['left', 'right', 'left']}` overrides a column. `Delta` takes `variant="tile"` inside a stat tile.

On a phone (under 640 px) a table keeps the label and its answer columns, the money or the count the card is about.
List the other columns in `stack`: each row shows them as "Header value" pairs under its label, and the label wraps
instead of truncating. `sorted={{ col, dir }}` puts `aria-sort` on the sorted header; a sort arrow is `aria-hidden`
and shows only on that column.

```tsx
<Table head={['Page', 'Visitors', 'Bounce', 'Revenue']} stack={[2]}><Row cells={[path, <Num value={v} />, pct(b), money(r)]} /></Table>
```

**ScrollX** wraps anything that can be wider than its box. When it overflows, the hidden edge fades over 40 px, the box
takes focus so arrow keys scroll it, and screen readers hear it as a region named by `label`. `sticky` pins the first
column of a `.fd-table` inside it. `Table` and `Card` use it already; a hand-written table wraps itself in
`<ScrollX sticky label="...">` and adds `fd-table` to the `<table>`.

**StatusChip** a state in a word or two: `ok`, `warn`, `error`, `info`, `neutral`, `live` (pulses in mint), `revenue`
(teal, a paying person or a payment state only), `agent` (violet, the agent's state only). `variant="dashed"` for a state still measuring.

```tsx
<StatusChip tone="ok">Connected</StatusChip>
```

**Segmented, SegTrack** a choice that switches a whole view, with a sliding thumb. `SegTrack` wraps your own buttons (any child with `aria-pressed`).

```tsx
<Segmented label="Platform" options={[{ value: 'web', label: 'Web' }, { value: 'app', label: 'App' }]} value={p} onChange={setP} />
```

**Tabs, TabRow** tabs inside a card with a sliding chip and arrow-key movement. `TabRow` wraps your own `.tab` buttons.

```tsx
<Tabs label="Breakdown" items={[{ value: 'channel', label: 'Channel' }, { value: 'referrer', label: 'Referrer' }]} value={t} onChange={setT} />
```

**Tooltip** a word or a line on hover (350 ms) or focus. One child element that takes a ref. Fine print goes in `InfoTip`.

```tsx
<Tooltip content="Visitors in the last 5 minutes"><button className="btn-ghost">...</button></Tooltip>
```

**Badge** a 20 px label inside a row: what a thing is. Tones `neutral`, `ok`, `warn`, `error`, `info`, `revenue`
(money or a paying person), `visitors`, `agent` (something the agent wrote); `icon` adds a 12 px glyph.

```tsx
<Badge>App</Badge>  <Badge tone="info">New</Badge>  <Badge tone="revenue">Customer</Badge>
```

**ErrorState** a failed load where the content would be: a red glyph in a soft circle, a title ("This did not load" by
default), the server's message, and "Try again" (`retry`, which may return a promise; the button shows "Trying again"
while it runs). `compact` inside a card. `children` adds a second action.

```tsx
{error && !data ? <ErrorState compact message={error} retry={reload} /> : ...}
```

**ChartReveal** wraps a chart so it draws in from the left once when it mounts with data.

```tsx
{data ? <ChartReveal><ResponsiveContainer ...>...</ResponsiveContainer></ChartReveal> : <SkeletonChart height={240} />}
```

**EmptyState** what is missing and the next step; `compact` inside a card (for a missing integration prefer `SetupRow`). Icons in `EmptyIcons`.

```tsx
<EmptyState compact icon={EmptyIcons.chart} title="No visits in this period" />
```

**toast** a 4 second confirmation at the bottom. It mounts itself; call it from anywhere.

```tsx
toast('Copied the summary', 'ok');
```

**LiveDot** a pulsing dot for something live; `on={false}` is a still gray dot.

```tsx
<LiveDot on={online > 0} />
```

**Spinner** for a busy button. **StickyBar** the earlier page header container, kept for pages outside this repository: it stays on top with an opaque backing and a hairline after scrolling. New pages use `Header`. **CardTitle** a card's title: an h2 under the page's h1, or an h3 inside `<CardLevel value={3}>` where the cards sit under h2 sections (Settings). `CardHeader` uses it.

```tsx
<button className="btn-dark" disabled={busy}>{busy ? <><Spinner /> Saving</> : 'Save'}</button>
<Header controls={<PeriodControl period={p} onChange={setP} />} />
```

**AuthShell, FormError, PasswordField, AuthSubmit, AuthNotice** the screens before sign-in (`pages/Login.tsx`,
`pages/Join.tsx`, a share link that no longer works). `AuthFrame` draws the backdrop (one drifting mint glow and the
logo's trail) and the loading fallback paints the same one, so nothing jumps. The brand line (mark drawn in once, word
mark) sits over one raised card. Fields are 44 px; `PasswordField` has Show and Hide and says when Caps Lock is on.
`AuthSubmit` walks idle, busy ("Signing in") and done (a check, "Signed in") and keeps the primary fill while it works;
only an empty form looks disabled. `authErrorMessage` keeps the server's words for a wrong password or a lockout and
says "The server did not answer" for a 5xx or a lost connection. `AuthNotice` is a link that cannot go on: an icon, the
title as the h1, why, one way on.

**Charts** `chartDefs`, `chartGrid`, `chartXAxis`, `chartYAxis`, `chartTooltip`, `chartLineCursor`, `chartAnim`, `chartLine`, `ChartTooltip`, `SERIES`: see Charts above.

**Motion helpers** `prefersReducedMotion`, `useReducedMotion`, `useIndicator`, `DUR`, `EASE_OUT`, `EASE_SPRING`.

Shared components outside `ui/` follow the same rules: `Modal` (springs in, traps focus, returns it), `InfoTip`
(fine print), `CommandPalette` (⌘K), `ThemeToggle` (crossfades the theme through a view transition), `LogoMark`
(`animated` draws the trail in), `Panel` (breakdown rows whose bars grow by transform).

## Shell

The frame around every signed-in page, Get started included (`components/shell/`). It stays mounted across pages, so
nothing in it reloads or moves on a page change. `index.html` paints its frame before any script runs, and the session
check's skeleton (`Shell skeleton`) draws the same frame.

- **Sidebar, from 768 px.** The site's header calm: a 28 px logo and the word mark at 15 px, 540; rows are 32 to 36 px
  pills, group titles 12 px muted in sentence case. 232 px from 1024 px, a 64 px rail of icons and dots below. The toggle at the top switches
  between them at any width, and `localStorage` `fd-sidebar` keeps the choice (`index.html` reads it before first
  paint, `data-side` on `<html>`). `.fd-shell` sets `--fd-side` to the width; the content's left padding and the top
  bar's full-bleed backing (`.fd-bleed`) read it.
- **Order, top to bottom.** The logo (to the Brief) and the toggle. Brief with its one `CountBadge`: every item in
  Needs you, the count the Brief's headline says, with a red dot when some are broken and the tooltip "Needs you: 11
  things wait on you, 2 of them broken" (`needsBadge`). Pro's Plan, and Inbox with its unread threads ("8 unread
  threads"). Live, with the visitors' blue pulse and the online count while someone is online (in the rail the dot
  alone; the row's name says "Live, 3 online now"). Products: one row per product
  in the one product order (`rankProducts`: broken first, then by the period's revenue, then by the main count), with
  a health dot, the name and one short number, then "Add product" (the Add site flow). In the rail each product is a
  tile with its favicon or type icon over two letters ("IN", "IW"), the dot on its corner. A rail badge sits on the
  icon's top right edge with a ring of the page color, inside the rail. `SidebarLink hideInRail` drops a row from the
  rail (Pro's "New view"). Pro's Views. At the foot Settings (the open product's, else the last one
  opened, else the first), the account menu and the theme, both opening upward.
- **Needs you count.** One number in three places: the Brief's headline ("One thing is broken and two things wait on
  you"), the sidebar's Brief badge and the phone's Brief tab. The Brief writes the count it shows to
  `setShownNeeds` in `components/shell/state.ts`; the badge reads it. Before the Brief has drawn in this tab, the
  shell counts core's list itself from the cached Brief answer, with the same function
  (`needsCounts(coreNeedsYou(...))` in `components/home/brief.ts`). Pro's queue reports its count through the
  `briefNeedsYou` slot's `onCount`, and the Brief passes it on; Pro's `sidebarPro` slot writes it on every other page.
  In a Pro build the shell never counts core's shorter list: until Pro writes, there is no badge, never a different
  number.
- **Product health.** Two signals from one rule, `productHealth` in `components/shell/health.ts`, for the sidebar,
  the Brief's Products panel, the product header and Settings:
  - The dot is performance against the period before (`PERFORMANCE_DOT`): green growing, neutral gray steady, amber
    falling, red broken, a hollow ring when nothing is measured yet. Red means broken and nothing milder: an
    integration that fails now (payments stopped, a refused webhook, a failing integration or setup step, the write
    cap), or data that stopped arriving past the product's normal gap.
  - The normal gap (`lateAfterHours`) is eight of the product's usual gaps between visits, from 12 to 72 hours: a
    product with 1,000 visits a day is late after 12 hours, one with 3 a day after 64. An extension or a newsletter
    sends events, so the server's quiet verdict decides for them.
  - Freshness is its own signal, shown only once data is late, always in the words of `freshnessText()`: "No data
    since Dec 3, 14:00". The sidebar puts it in the row's tooltip and accessible name, the Products panel on the
    row's verdict line, the product header and Settings' tracker card in their chip.
  - The Products panel's info button holds the legend (`PERFORMANCE_LEGEND`).
- **The number.** The period's revenue when the product takes payments, else the product type's main count
  (subscribers, weekly active), else visitors. It comes from the Brief's answer (`/api/home`) in the tab's cache; a tab
  that opened on a product page asks for it once, after the page's own requests. Until then the rows show visitors in
  the last 24 hours from `/api/sites`, which every page loads. The tooltip names what the number counts.
- **Switching keeps your place.** On the portfolio Plan (`/plan`) a product link opens that product's plan. On a product page, every link to another product opens the same place there
  (`samePlaceFor` and `productHref` in `components/shell/place.ts`): the sidebar rows, the rail tiles, the phone's
  Products sheet, the product header's switcher and the ask bar's product results. A section keeps its sub-view
  (`/seo/keywords`, `/people/retention`, `/content/paths`, the Settings group in the hash). One record's page (a person,
  a recording, an error, an experiment, a Content page) falls back to its list. A section the product lacks
  (`viewFit` says `elsewhere`) falls back to the nearest view of the same lens, in Search and AI the nearest pill, then
  the Overview. The query keeps `period`, `from`, `to` and `granularity`, plus `tab` and `view` when the section stays
  the same; filters and record ids stay behind. The open product's own row still opens its Overview. Off a product
  page (the Brief, `/plan`, Live) a product link opens the Overview with the period, and Pro's Plan page links each
  product to `/site/<id>/plan`. `test/product-switcher.test.ts` checks every route family.
- **Phone, under 768 px.** No sidebar. A bottom bar of 56 px tabs that clears the home indicator: Brief, Products and
  Pro's Plan and Inbox. Products opens a sheet with Live (and its online count), every product (48 px rows), Add product and Settings. The account
  menu sits in the top bar and carries the theme choice.
- **Pro.** The slot `sidebarPro` (`components/shell/nav.tsx`) renders three times with `part` `nav` (rows under
  Brief), `views` (the Views group) and `tabs` (phone tabs), each with `siteId` (the open product or null),
  `collapsed` (the rail) and `path`. Pro draws its rows with the exported `SidebarLink`, `SidebarSection`, `PhoneTab`,
  the shell icons and `CountBadge`, so they match core's. Core renders nothing there.
- Every icon-only row has its label in `aria-label` and `title`; the current page carries `aria-current="page"`. The
  skip link is the first Tab stop and jumps past the sidebar and the top bar.

## Header

The top bar of the content area, on every signed-in page. `components/Header.tsx` renders `components/ui/AppBar.tsx`
with the real controls; the loading skeleton (`RouteFallback`) renders the same `AppBar` with stand-ins of the same size.
`HomeHeader`, `PageBar` and `Toolbar` keep their names and props and render `Header`.

- **Bar row.** 56 px below lg, 60 px from lg. Left to right: the logo on a phone only (`data-header="logo"`), the
  ask-or-jump bar (`data-header="ask"`, a 38 px pill on the same tint as the period track; opens the command palette, ⌘K), the period, and the right cluster
  (`data-header="right"`): Live and, on a phone, the account menu. No nav: the sidebar holds it. Sticky at every width;
  scrolling turns on a translucent backing and a hairline and changes nothing else.
- **Period.** One control for the whole app, `PeriodControl` in `components/shell/period.tsx`, held in the URL as
  `?period=` (none means 30 days), or `from` and `to` for a custom range. Pages read it with `usePeriod()`, and the
  Brief answers every option: the ten presets and a custom range (`homeUrl`). A track of Today, 7D, 30D, 90D and 12M
  with a More panel from sm up, one compact button on a phone. It shows on the Brief, product pages and All apps by
  default; `<Header period={false}>` hides it, and a page that passes its own `controls` replaces it.
  `<Header periodExtra>` adds rows under the list at every width: a product page adds its custom range and Group by,
  so a phone and a tablet get them too. With extra rows the panel holds a form, so it opens as a dialog named
  "Period" with `aria-pressed` buttons; without them it is a menu of `menuitemradio` rows.
- **Arrows.** `PeriodWithArrows` puts a back and a forward arrow around the control from lg up, on every page that
  shows the period, with the same step as a product page's toolbar (`periodStep`: the same span before or after, or
  the calendar quarter). All time has none.
- **Live.** With someone on any product in the last 5 minutes (from `/api/sites`), a pulsing dot and "3 online". With
  nobody, muted "Nobody online" from lg up and nothing on a phone, so no gray dot reads as a status light. It opens
  `/live`.
- **Links keep the period.** `withPeriod(href)` in `components/shell/period.tsx` carries `period` (or `from` and `to`)
  into an in-app link and nothing else. The sidebar, the phone tabs, the Products sheet, every Brief row and product
  links use it.
- **Page row.** Under the bar, 48 px: `context`, `tabs` (a product's lens row) and `aside`. From lg it is one row and,
  with tabs, pins under the bar on screens 800 px tall or more; below lg it stacks context, tabs, controls.
- **Exception.** A share link (`/share/<token>`) is for people without a session: the bar with the logo and the word
  mark at every width, no ask bar, and the theme button as its right cluster.
- Layout checks read the `data-header` boxes; keep the attributes.

## Brief

`pages/Home.tsx` and `components/home/`. The answer first: the headline, four vitals, then what needs the owner.

- **First screen.** At 1440x900 and 1100x800 the headline, Last night (`briefLastNight`), the four vitals and the reach
  row (`briefReach`) all sit above the fold. The vitals are low: from 240 px of tile content the sparkline sits beside
  the number (`.fd-vital` container query); a narrower tile sets it beside the change. The late-data caveat and the
  setup line share one row. `BriefLastNightProps` in `brief.ts` holds the card's height budget. On a phone the order is
  the headline, Last night, reach, Needs you, the vitals.
- **Reach row.** `ReachStrip` (`components/home/ReachStrip.tsx`) draws the cells Pro sends in the vitals' hairline
  grid, one size down. One row from xl; below it (1100 with the sidebar) three over two for five cells, three by two for
  six and two by two for four; two across on a phone with an odd last cell spanning the row. Never one tile alone on a
  row, and labels wrap rather than cut.

- **Severity.** Three tones for Needs you, in this order (`sortNeeds` in `components/home/brief.ts`, which Pro's queue
  uses too): `broken` (red: data late past the product's normal gap, payments or webhooks failing, an error hitting
  paying customers, the write cap), `money` (teal: revenue at risk, a declined card, a refund ask, a decision that
  spends money), `waits` (neutral: replies and other decisions). Products whose data stopped in the same hour share
  one row: "No data from 4 products since Dec 3, 14:00".
- **Headline.** Money first, then reach when a product has it (`reachSentence`, or the `briefReach` slot's
  `onSentence`): "Google sent 21% more clicks, and 9 of 19 AI answers on Dec 1 named you." Without reach the second
  sentence names the product that brought the most. Then the status, broken first: "One thing is broken and three
  things wait on you." When data is late, a muted line with a red dot sits under it: "Data is 28 hours old for 4
  products." (`staleCaveat`).
- **Rows.** The title wraps to two lines and never cuts its money; the worth chip sits beside it. The actions have
  their own line under the evidence, visible at rest, and wrap on a phone. Hand to agent shows only on items with
  something to do (`agentCanHelp`): never on good news or the agent's own log.
- **Products panel.** The sidebar's order, a one-line verdict per product ("+$1,799, up 44%", "Down 12%", or what
  broke), the 8-week line from xl up, and the dot legend behind the heading's info button.
- **Revenue vital.** One basis per number: a total that adds net payments and App Store gross shows its two parts
  under the change ("$21,764 net · $4,307 App Store gross") instead of a chip.
- **Surfaces.** Needs you, What changed and Grow are filled cards, because you act on them. Products, sources, the
  agent, the charts, the ranking and the payments are hairline panels.
- **More detail.** Desktop: the revenue and visitors charts beside the latest payments, then the ranking. A phone gets
  one link per product into its page and the five latest payments, so the Brief ends after about three screens.

## Product page

One page per product (`pages/Dashboard.tsx`). `Toolbar.tsx` draws its top: the `Header` with the period, then the
product header and the lens row (`components/product/ProductHeader.tsx`).

- **Product header.** The favicon, or the type glyph for an extension or a newsletter, the name, the kind (Website,
  iOS app, Browser extension, Newsletter) and two chips from the sidebar's rule (`components/shell/health.ts`): how the
  product performs, and, only once data is late, `freshnessText()` ("No data since Dec 3, 14:00"). The late or broken
  chip opens the install check. On the right, Plan and Settings: icon buttons on a phone, labelled from sm. Both keep
  the period (`withPeriod`).
- **Switcher.** The name is a button (`aria-haspopup="listbox"`) with an up-down chevron, in the name's own type, that
  opens `components/product/ProductSwitcher.tsx`: a 340 px popover with a filter field that takes focus, then every
  product in the sidebar's order with its favicon or type icon, the health dot on the icon's corner, the sidebar's
  number and a check on the open one. The field is a combobox over a listbox; arrow keys, Home, End and Enter work
  in it, Escape closes and returns focus to the name, Tab or a press outside closes. Typing filters by name and
  domain, word starts first (`filterProducts` in `switcher.ts`). **P** opens it on any product page, except in a
  field, with a modifier, or under a dialog (`isSwitcherShortcut`); the footer says so. Picking a product keeps your
  place (see "Shell"). Under 768 px it opens as a bottom sheet with 48 px rows and focus on the sheet, so the
  keyboard does not cover the list.
- **Lenses.** Six tabs in one order (`LENSES` in `lib/sections.ts`): Overview, Traffic, Search and AI, Product, Money,
  Spend. Every section is a sub-view of exactly one lens; the Plan is not a lens. A lens shows as a tab when one of its
  sections has data or setup behind it (`viewFit`, the same answer in core and Pro). The others are dashed ghost tabs
  ("+ Spend") at the row's end; an open ghost lens shows one line that says what it needs, with Set up and Ask your
  agent. Below sm the row scrolls sideways and keeps the open lens in view.
- **Sub-views.** A lens with more than one section shows them as pills under the tabs. A section that needs the other
  kind of product (App on a website) leaves the pills unless it is open. Old addresses keep working: `lensOfPath` in
  `lib/routes.ts` says which lens and pill each one opens, and `test/product-lenses.test.ts` checks every route.
- **Search and AI pills.** Two rows at most: the lens tabs, then one pill row across its three sections
  (`SEARCH_PILLS` in `lib/sections.ts`): Search `/seo`, Keywords `/seo/keywords`, Ranks `/seo/ranks`, Pages
  `/seo/pages`, Links `/seo/links` (Pro builds, products with a website), AI answers `/ai`, App Store `/aso`. A pill
  shows when its section fits the product. `/seo/cannibalization`
  lights Keywords, `/seo/audit` Pages, `/seo/search` Search, and `/seo/plan` moves to the product's Plan. The SEO view
  draws no view row of its own.
- **Story line.** Every lens view opens with one or two sentences built in code (`components/product/StoryLine.tsx`),
  never a model call. The Overview's line gives revenue and its change, then what moved it: the entry page or channel
  with the largest change in that direction ("/pricing added the most, $10,704 more", `components/product/movers.ts`). An
  extension leads with weekly active and installs, a newsletter with subscribers and the net change. When one source
  holds over 90% of the number, the source clause goes. Other lenses pass `metrics` (and a `driver`) or `text`; all
  props are optional.
- **Headline tiles.** At most four per view, the primary goal fourth when there is one. Every other number sits in one
  quiet row under them (label, value, change), each opening its evidence, so a grid never ends in a lone tile. The
  tile's number opens the evidence drawer as well as its (i).
- **Extension and newsletter.** The chart draws what the product counts: active browsers over installs and uninstalls,
  or subscribers over who joined and who left, each from the Overview series with a goal filter. Channel, Page and
  Browser cards step aside when they hold one row or one row holds over 90%.
- **Period.** The one period control stays on every lens. From lg the bar holds the shared control with what only a
  product page adds: the arrows that step a period, a custom range and Group by in its More menu. Below lg the shared
  control alone. A source that cannot follow it says its own window beside its numbers ("Search Console shows Nov 5 to
  Dec 1"). Only the Plan hides it.
- **Change badges.** Up and good is green. Down, or up where lower is better, is neutral ink with its arrow; amber only
  when the change crosses a rule (`warn`); never red, which means broken. A rate changes in points ("1.2 pts").
- **Surfaces.** The KPI card, breakdowns, tables and charts are hairline `.panel`s on the page color. Filled `.card`s
  are for what you act on: a setup step, an error with a retry.

## Evidence drawer

`components/evidence/EvidenceDrawer.tsx`. Every Overview KPI tile has an (i) that opens it: the number for the period
and the one before, what was counted (numerator and denominator for a rate), the counting rule in one or two sentences
(`components/evidence/sources.ts`, in the words of `get_definitions`), the sources and a "Through" chip, then links to
the rows, a CSV of them and Pro's `askAgentWhy` button (props `siteId`, `metric`, `period`). A side drawer of 420 px
from sm that floats 8 px in from the window's edge, on `raised` with `shadow-float` and the 28 px radius, under an
eyebrow and a 24 px title; a bottom sheet with a grabber below. It keeps Tab inside, closes on Escape or a press outside, and gives focus
back to the (i). Fine print that used to sit over a card (why the Channel rows add up to more than the total) moves
behind an (i) or into the drawer.

For revenue and visitors the drawer opens with **What moved it**: the top three entry pages or channels by change in
the direction of the change, each with its before and now and a link that filters the page to it, then "Open
Traffic". A tooltip inside a product page holds two lines; longer fine print ends in "How it's counted", which opens
the same drawer with all of it. A link with `?evidence=revenue` opens the Overview with that drawer open; the ask bar
uses it for "Revenue, ShipKit".

## Ask bar

`components/CommandPalette.tsx`, opened from the top bar or ⌘K. It finds products (from a product page a product
opens the same place on it, as the sidebar does), the lenses and Search and AI pills
of the product in view, each product's numbers ("Revenue, ShipKit" opens that drawer), lenses of other products,
every Settings section, the period and the theme. When nothing matches, its last row is "Ask your agent: <text>":
Pro's `askAgentWhy` slot with props `siteId` (the product in view or ''), `period` and `question`; core copies a
prompt for any coding agent. Enter on that row runs its button. Arrow keys, Home, End, Enter and Escape work as in
every list.
