# DesignDen design

The look is a tailor's atelier: pattern paper, chalk marks, stitch lines, fabric swatches, a measuring tape.
Think of the shop's order book and cutting table, not a software product page.

## Five decisions

- **Genre:** a tailor's order book. Orders are written up, measured, marked and stitched off stage by stage.
- **Type:** Fraunces for headings, because its soft, slightly irregular serifs look cut by hand. Instrument Sans for everything a person reads, fills in or presses.
- **Colour:** pattern paper, ink, and one accent. Chalk blue means "you can act on this" or "this is where the work is now". It is never decoration.
- **Layout:** a 12-column grid, up to 1240 px wide, everything aligned left. Pages sit directly on the paper. A sheet (white, thin line) is only for something you can act on by itself: a form, an order, a tool.
- **Voice:** plain and specific, as a tailor talks to a customer. "Your design is ready to check", not "Status updated".

## Tokens

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F4F1EA` | page |
| `--sheet` | `#FBFAF6` | forms, orders, inputs |
| `--ink` | `#1C1B19` | text, main buttons on hover |
| `--chalk` | `#2F5D8C` | the only accent: actions, links, focus, current stage |
| `--chalk-wash` | `#E3E9EE` | selected rows and options |
| `--muted` | `#6E695F` | secondary text (4.8:1 on paper) |
| `--line` | `#D8D2C4` | rules and borders |
| `--field-line` | `#8A8476` | input borders (3:1 or better) |
| `--ok` | `#2F6B45` | done, in stock |
| `--warn` | `#875410` | needs attention |
| `--bad` | `#A3352B` | failed, destructive |

Spacing steps: 4, 8, 12, 16, 24, 32, 48, 72, 112 px. Corners are 2 px, like cut card. No shadows, except under things that really float (dialogs, menus) and the garment on its stand.

Headings: 56/36/25/19 px on desktop, 38/29/22/18 px on phones. Body 16 px, 1.55 line height, at most 68 characters. Numbers in tables use tabular figures.

## Signature: the stitched line

Order progress is a line of stitches. Finished stages are sewn in chalk blue, the current stage is part-sewn, and the rest is only pricked out as holes. Stage marks are cross-stitches. It appears on the order page (large), in order lists (small) and nowhere else, so it always means "how far along is this order".

Supporting details, each tied to a job:

- **Pattern pieces:** drafted outlines with notches and grain lines, behind the garment on the home page and on empty screens.
- **Swatches:** fabric and colour are chosen from cut cloth with a pinked edge.
- **Measuring tape:** any 0 to 100 value (design and production progress) is set on a tape with marks.

## 3D studio

The garment is the largest thing on the screen. Soft key, fill and rim light, a contact shadow, no visible stage. Front, side and back buttons as well as dragging. Colour, fabric, pattern, artwork and text change the garment at once without loading it again. While loading: the pattern outline and a percentage. If it fails: what happened and "Try again", and the form still works. On a phone the garment stays in view while the options scroll.

The same view shows the customer’s design on the order page, so designers, managers and couriers see the piece itself. It draws only when something changes, never while idle.

## The first fitting (tour for new customers)

It starts by itself after a customer signs up, once. Afterwards it is called “Tutorial” in the account menu and Help, and “Show me how it works” on an empty orders page. A customer who is cut off carries on from the same stop; one who closed it is left alone. It teaches by doing: the page stays usable, and the notes ask for a real choice in the studio. A chalk mark is drawn round the thing in question, the rest of the page goes into half shade, and the note is pinned beside it with a thread. The garment always stays in the light, so that a choice can be seen on it. Leaving is one press at every stop, and going to another page ends it.

## States

Every screen that loads data has four states: loading (placeholder lines in the shape of the content), empty (what will appear here and what to do next), error (what failed and "Try again") and success (a short message that uses the same verb as the button).

## Motion

120 to 240 ms, only to answer an action or show a change: a stage being sewn, a dialog opening, a swatch lifting. Nothing moves on scroll. With reduced motion everything is instant.

The tour is the one exception, because it is there to be watched: a shirt is drafted, sewn and coloured once (3 seconds), and an example order is sewn through its stages (4 seconds). Neither makes anybody wait.

## Accessibility

Everything works by keyboard. Focus is a 2 px chalk outline with a 2 px gap. Text is at least 4.5:1, controls 3:1. Every input has a visible label; errors are next to the field and linked to it. Status is always written, never only a colour. Touch targets are at least 44 px on phones.

## Not used

Gradient heroes, rows of identical shadowed cards, all-caps labels above headings, emoji, arrows on buttons, a custom cursor, reveal-on-scroll, the default Bootstrap look.
