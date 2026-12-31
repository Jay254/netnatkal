# Design

How the app should look. The shapes, spacing and type sizes follow the Starbucks file in [awesome-design-md](https://github.com/voltagent/awesome-design-md) (MIT licence). The colours, fonts, hen and logo are the farm's own.

The first page (`/`) is the exception: it follows a layout the owner chose, described at the end.

The customer side follows this. The staff side still uses `src/styles` and moves over in later slices.

## Rules

- Write styles as Tailwind classes. Do not add to `src/styles`. Shared customer pieces are in `src/views/shop/ui.tsx`.
- Colours come from `tailwind.config.js`. Flat fills only, never gradients.
- One filled button on each screen where possible. Red only for a real problem.

## Colours

| Class | Hex | For |
|---|---|---|
| `brand` | #1F5A3A | Page titles, filled buttons, links |
| `brand-deep` | #103524 | The band at the bottom, with white text |
| `brand-yolk` | #F5B82E | Small accents on dark green |
| `cream` | #FFF6DF | The page behind the cards |
| `white` | #FFFFFF | Cards and the top bar |
| `shop-ink` | #2A1F0A | Text. Never pure black |
| `shop-brown` | #6B4300 | Quieter text |
| `shop-line` | #EBD9A6 | Lines between things |
| `shop-field` | #9A8557 | Edges of fields and outlined buttons |

## Type

Schibsted Grotesk (`font-display`) for headings and money, Inter Tight for the rest. Letters sit slightly tight, `-.01em`. Weight and colour set headings apart more than size does.

| For | Size | Weight |
|---|---|---|
| Page title on a card | 26px | 600, green |
| Second heading | 19 to 20px | 600 |
| Text | 16px, never under 14px | 400 |

## Shapes

- **Buttons:** full pills that shrink to 95% when pressed. Filled green for the main one, outlined for the others, white outline on dark green.
- **+ and - buttons:** circles.
- **Cards:** white, 12px corners, `shadow-card`. 20px padding on phones, 28px above.
- **Top bar:** white with `shadow-nav`, 64px on phones and 80px on computers.
- **Touch:** fields and form buttons are 56px on phones, everything else you tap is at least 44px.
- **Focus:** a 3px outline, dark on light and white on dark green.

## The first page

Measured from the owner's design, 1440px wide. Its pieces are in `src/views/shop/landing.tsx`.

- **Colours:** white and `snow` #FAFAFA, near-black bands (`coal`, `coal-panel`, `coal-deep`), `brand-comb` for the small red labels, `blush` for pale red. Buttons are black or white pills.
- **Type:** headline 38 to 64px at weight 500, section headings 34px and 48px at weight 600, text 16 to 17px on 27px lines.
- **Order of the bands:** photo with the headline, three photo cards with the middle one raised 36px, photo and steps side by side, table of facts around a photo, questions over a dotted map of Kenya, a full tray beside the order form on `snow`, black footer.
- **Photos:** `public/photos`, from Pexels (free for commercial use, no credit needed). They are stand-ins until we have pictures of our own farm.
- Never add made-up customers, quotes or numbers.
