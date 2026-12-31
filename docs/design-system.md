# World Menu design system

The field journal puts a traveller’s open notebook on the home page. Country tabs sit on the open book. Matching landmark stamps appear on the book and bill so a reader can follow a choice from dish to estimate. Use handwriting only inside the illustration. All names, instructions and prices stay selectable or accessible through native controls.

![Open travel notebook with ramen and tacos](../frontend/public/journal-small.webp)

## Colour

Edit [tokens.css](../frontend/src/tokens.css) first. Tailwind v4 exposes the same variables through `@theme inline`. A text utility such as `text-ink` and a component rule using `var(--text)` share a single value.

| Role | CSS property | Value | Typical use |
| --- | --- | --- | --- |
| Desk | `--desk` | `#FCF8EE` | Page background |
| Paper | `--paper` | `#FFFDF6` | Book leaves, bills, forms and dialogs |
| Ink | `--text` | `#172F45` | Body, titles, icons, binding |
| Secondary ink | `--muted` | `#49535A` | Notes, page ranges, rate date |
| Stamp | `--accent` | `#B73824` | Primary actions, selected navigation, destructive links |
| Hover colour | `--accent-hover` | `#942916` | Primary button hover |
| Rule | `--line` | `#CFC8B8` | Decorative separators |
| Control edge | `--control` | `#74776F` | Field and quantity button boundaries |
| Keyboard focus | `--focus` | `#0063BD` | Focus ring |

### Country accents

![Country and globe stamp sheet](../frontend/public/stamps.webp)

A country code on `data-country` supplies the local `--ink`, stamp position and angle. The same ink marks the current tab, chapter heading, expanded dish, field note and add button. Keep the full country name visible alongside the stamp. The illustration alone cannot identify a tab.

| Country | Code | Ink | Landmark |
| --- | --- | --- | --- |
| Mexico | MX | `#075D50` | Chichén Itzá |
| United States | US | `#244D78` | Statue of Liberty |
| Russia | RU | `#85263A` | Saint Basil’s Cathedral |
| China | CN | `#983815` | Great Wall |
| Japan | JP | `#A22828` | Mount Fuji |
| South Korea | KR | `#503181` | Palace gate |
| Brazil | BR | `#235C38` | Rio de Janeiro |

The final cell is a globe for project and account pages. The four-column, two-row sprite uses `400% 200%` background sizing. If the sheet grows, update the sizing and every affected position. The generated notebook and stamps are decorative. Dish images remain keyed by catalogue slug. The two notebook files are 768 and 1536 pixels wide and share a 3:2 aspect ratio.

## Type and rhythm

Fraunces and DM Sans load from local Fontsource packages. Sizes below assume a 16px browser default. Use relative sizes for reading text and let long names wrap.

| Element | Family and weight | Size |
| --- | --- | --- |
| Home title | Fraunces 500, optical size 48 | 32–68px at standard widths |
| Page title | Fraunces 500 | 38–62px |
| Chapter | Fraunces 520 | 32–48px |
| Section or total | Fraunces 500 | 26–34px |
| Dish | Fraunces 510 | 19–21px collapsed, 25–32px expanded |
| Reading text | DM Sans 400 | 17–18px, line height 1.48–1.55 |
| Dish description | DM Sans 400 | 17–19px, 16px in short windows, line height 1.4 |
| Cultural note | Fraunces italic 410 | 1.0625 times the description, line height 1.38 |
| Navigation and inputs | DM Sans 440–620 | 16–18px |

Use tabular numerals for prices. Show each dish price with a symbol that names its currency, such as MX$ or CN¥, and show both currencies on a converted bill. Label estimates and stale prices in words.

Use 4–8px between tightly related elements, 12–16px between controls, 24–32px between related groups and 40–80px for major sections. Keep long reading passages in a 48rem column. The shell caps at 82rem, the book and its controls at 80rem and a bill at 58rem. Use a single outlined link under the home introduction.

## Surfaces and controls

[Shared CSS](../frontend/src/styles.css) defines the paper grain, navigation, fields, dialogs and actions. Keep the 1px rules quiet. Reserve layered shadows and directional shading for the book edges and spine. Place account and menu records on one sheet, removing the sheet frame when the page is narrow.

- Use a filled primary action with white text, a 6px radius and a darker hover state. Name the outcome, for example “Save menu”. Reserve secondary text links for navigation and less frequent actions. The cart ends with two equal buttons, the primary one first, and a quiet Clear cart below them. Label destructive actions explicitly and confirm removal of an entire cart, menu or account.
- Keep add buttons separate from the dish expansion button. The expanded dish uses a filled circle. Other dishes use outlines. Reuse [Servings](../frontend/src/components/Servings.tsx) for the cart and menu editor. When repricing the same dishes, preserve focus, show the new count and hide old amounts until the quote returns.
- Use persistent labels above text fields. Show the sharing scope next to the visibility selector. Keep validation and retry controls beside the failed operation. Empty states provide one next action.
- Default feedback takes 160ms. Dish details expand and collapse together over 460ms. A desktop page turn uses two 270ms phases pivoting around the spine. One-page turns animate one face for 400ms. Reduced motion skips the transition. Browsers without view transitions still navigate.

## Responsive behaviour and access

At 960 CSS pixels the book switches from one leaf to two. Keep this value aligned in [Book.tsx](../frontend/src/features/book/Book.tsx) and [book.css](../frontend/src/features/book/book.css). Page arrows sit midway along the book edges, and on phones they stay at mid-screen while the page scrolls. Country tabs run down the right edge and move above the book below 760px. Forward turns lift the outgoing page from the right. Backward turns reverse that motion. Allow natural scrolling when content needs more height. On phones the open dish image is 10–13rem tall and the page scrolls to fit it. The tab of the open country is inert, so it cannot replay the turn.

The [home layout](../frontend/src/home.css) stays vertical. On wide screens Home and Menu sit left of the centred brand, Explore and My menus sit right of it, and the cart and account controls stay at the far right. Those controls show icons only below 76em. The links move below the brand at 60em. Below 375px the brand moves left to leave space for the account controls. About and the creator credit sit in the centred footer outside the full-height book. [Record rows](../frontend/src/features/records.css) use the available bill width to stack totals and quantities.

Aim for at least 4.5:1 contrast for reading text and 3:1 for controls. On the desk the base ink measures 12.95:1, secondary ink 7.42:1 and accent 5.49:1. White on the primary action measures 5.83:1. These calculations use solid token values before the grain overlay. Underline active navigation and expose selection with `aria-pressed` or `aria-expanded`.

Give icon controls accessible names and at least 44px targets. Preserve a visible focus ring, skip link, native dialog dismissal, directional keys and button alternatives to swipe. Follow the [verification instructions](../README.md#verify), then inspect 320px, 390px, tablet and desktop layouts with normal and enlarged text. Test a reversal during a turn, a long dish name and a delayed price update.
