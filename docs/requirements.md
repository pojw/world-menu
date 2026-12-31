# World Menu product requirements

A traveller opens a passport-style culinary journal, learns what a dish means locally, and estimates a mixed-country meal in their home currency. The experience ends with a saved combination they can share. All amounts are estimates. There is no checkout.

## Acceptance journeys

1. **Read the journal.** Home introduces the project, links to the engineering guide and provides direct country links. Follow the [design system](design-system.md) for typography, colour and interaction states. Start with Mexico, United States, Russia, China, Japan, South Korea and Brazil in that order. Each has eight dishes over two pages of four. Navigate a continuous 14-page book through country tabs, next and previous country, page controls, keyboard and swipe. Stop at either end. Deep links preserve country and relative page. Show two leaves around a spine on desktop and one on mobile. Respect reduced motion.
2. **Choose a dish.** Each leaf initially features its first entry. Expanding another replaces only that leaf's selection and preserves order. Adding a dish leaves expansion unchanged. Include imagery, local price, description, cultural context and multiple places to try it. Give countries distinct visual accents within one aged-paper design. Price estimates are independent of venue listings.
3. **Build one private cart.** Guests can add, change quantity, remove, switch currency and return after reload. On sign-in, combine guest quantities with the saved account selection in a private draft. Adding, adjusting and removing dishes updates the draft immediately. Keep it across navigation. Only **Save cart** on the cart page replaces the saved selection, including when the draft is empty. Reloading restores the last saved account cart. A failed save leaves the draft available to retry. Keep accounts isolated and retain the profile currency across sessions.
4. **Compare costs.** Group lines by country and show both local and converted subtotals plus the home total. Recompute from current catalogue prices and shared USD reference rates. Refresh on the first pricing request of each UTC week, including guest requests. Indicate stale rates on failure and recover on a later request.
5. **Save a menu.** An account can create several named collections from the cart. Each holds independent dish IDs and quantities. Editing a menu changes what its viewers see. Changes to the cart have no effect on a previously saved menu. Reprice from current data. The collection is the only publishable unit.
6. **Share deliberately.** Private by default. Unlisted menus require a link. Public menus appear in Explore. Attribution is optional. Anonymous responses omit the creator's identity. A viewer may copy items but only the owner can change visibility, edit or delete. Returning to private invalidates shared access. Support sign-in, sign-out and account deletion.

## Content quality

Use original artwork and clearly described price estimates. Keep research links and gaps in [sources](sources.md). Confirm venue availability and prices before relying on them for travel. A currency conversion alone cannot establish local affordability.
