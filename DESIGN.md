# Rollcall design system

**World: a stamp on a card.** A library circulation card, ruled in ink, that fills up with rubber date stamps. Every visual decision traces back to that object. No gradients, no glass, no purple.

## Color

| Token | Hex | Use |
|---|---|---|
| `paper` | #eef0ec | App background |
| `card` | #f8f9f6 | Panels, the card itself |
| `sunk` | #e4e7e1 | Wells, track backgrounds |
| `rule` / `rule-strong` | #d5d9d2 / #b6bcb3 | Hairlines / control borders |
| `ink` / `ink-2` / `ink-3` | #15171c / #464b53 / #636973 | Text, in three steps (all AA on `card`) |
| `stamp` / `stamp-deep` / `stamp-tint` | #1f7a4d / #165e3a / #dcebe1 | Present, primary action, success |
| `late` / `late-ink` / `late-tint` | #e3b04b / #7a4e08 / #f5e6c3 | Late arrivals, warnings |
| `alert` / `alert-tint` | #a3402e / #f4ddd7 | Destructive actions, errors |
| `cloth` / `cloth-2` / `cloth-ink` / `cloth-muted` | #163a2b / #1d4a37 / #e7eee9 / #a9c0b2 | Bookcloth: sidebar, kiosk, dark bands |
| `h0`–`h5` | green ramp | Rate heatmaps (share of people present) |

**Absence is never red.** An absent day is an empty box with an ink outline, the way a missing stamp looks on a real card. Red is reserved for destructive actions.

## Type

- **Archivo Variable** for everything set in prose. Display headings use `.display`: weight 800 and `font-stretch: 78%`, with tight tracking.
- **JetBrains Mono Variable** (`.num`) for times, dates, IDs and every figure that needs to line up.

## Shape and depth

- Radii are small (4–6 px; the kiosk frame uses 10 px). Cards look like stationery, not pills.
- Panels use a 1 px rule and an almost flat shadow. A 2 px ink rule under a header marks "the card".
- A stamp (`components/Stamp.tsx`) is the only expressive element. It has a noise-masked ink, a −4° rotation and lands with a short press (`.stamp-land`). Under reduced motion it appears without the animation.

## Components

`components/ui.tsx` holds Button (primary / secondary / ghost / danger), Field, Input, Select, StatusChip, Panel, PageHeader, Empty, Spinner, ErrorNote, Dialog (native `<dialog>`), Segmented, Avatar and Logo. Heatmaps live in `components/Heatmap.tsx`:

- `MemberHeatmap` shows one person, with a status per day.
- `RateHeatmap` shows a group, with share present per day.

Both heatmaps are keyboard-readable with the arrow keys and announce each day in a live region.

## Modes

- **Persuade (landing):** the first viewport shows the mechanism working (the "Try the stamp" button). All sample data is labelled "Sample".
- **Operate (app):** dense, calm and scannable. Sector-aware vocabulary comes from `terms()`: Employees/Departments for offices, Students/Classes for schools.
- **Kiosk:** bookcloth full screen, readable from 2 m. One instruction at a time, and the result is a stamp.
