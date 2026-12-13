# Sabha — Bold Playful Design System

## 1. Product Context & Scope
- **Product**: Sabha, an event ticket booking web application priced in whole Indian Rupees (`INR` / `₹`).
- **Target Stack**: Next.js (App Router) and Tailwind CSS.
- **Strict Content Constraints**:
  - **No emojis** anywhere in UI copy, icons, badges, or metadata.
  - **No "Curated"** anywhere in headings, labels, or body copy.
  - **No fake statistics, ratings, or testimonials**: Do not invent attendance numbers, counts, star ratings, seat maps, wishlists, or live event previews on the public landing page.
  - **Future dates only**: Use upcoming 2027 dates for all sample events.
  - **Photography budget (max 6 photos, landing & footer only)**: Up to six licensed editorial photographs across the landing page (category photo tiles) and full-width footer wordmark fill. Never place photographs inside event cards.
  - **Categories** (exact backend enum): `Concert`, `Conference`, `Sports`, `Theatre`, `Other`.
  - **Event Card Data** (exact API fields): `category`, `name`, `eventCode`, `venue`, `startsAt`, `ticketPrice` (whole INR, labeled `per ticket`), `seatsAvailable` (seats left or `Sold out` when `0`), and `Book` action.
  - **Search & Filter Controls** (exact API parameters): `name` search, `venue` search, `category`, date range (`from`, `to`), INR price range (`minPrice`, `maxPrice`), and pagination (`page`, `limit`, `total`, `totalPages`).

## 2. Colour Palette & Semantic Roles
- **Forest (`#015D47`)**: Brand signature dark surface and primary ink on Cream/Lime. Full-screen landing hero background, dark bands/footer ink contrast, borders, and body ink.
- **Deep Forest (`#013B2D`)**: Elevated dark contrast band and dark poster card gradient stop paired with `#015D47` (`linear-gradient(155deg, #015D47 0%, #013B2D 55%, #01251C 100%)`), dark footer background, and crisp contrast on dark surfaces.
- **Cream (`#FDFDF8`)**: Primary light canvas (`Events` page, landing category & how-it-works bands), card backgrounds, input surfaces, and hero headline/foreground text on Forest.
- **Warm Cream Tint (`#F4F5EC`)**: Subtle secondary surface tint for hover states and inactive filter chips on `#FDFDF8`.
- **Soft Sage Hairline (`rgba(1, 93, 71, 0.16)`)**: Structural dividers and borders on `#FDFDF8`.
- **Lime (`#E0F354`)**: The **odd accent** — reserved strictly for hand-drawn strokes/loops/arrows, the circular stamp CTA button (`Browse events`), and the category marquee strip. **All text and icons on Lime MUST be Forest (`#015D47`).**
- **Status Tones**:
  - Available / live capacity dot: `#015D47` or `#E0F354` (on dark surfaces)
  - Sold-out state: muted neutral pill (`rgba(1, 93, 71, 0.10)` background, `rgba(1, 93, 71, 0.55)` ink) with disabled button state.

## 3. Typography
- **Landing & Display Headings**: `Bricolage Grotesque`, weight `800` (Google Fonts: `Bricolage+Grotesque:wght@600;700;800`). Tight display tracking (`-0.03em` to `-0.04em`), bold expressive letterforms, large scale (`clamp(3.25rem, 8vw, 7.5rem)` in hero; huge numerals in How It Works).
- **UI & Body Font**: `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) for navigation, descriptions, filter labels, card metadata, and buttons.
- **Technical / Metadata Font**: `JetBrains Mono` (`400`, `500`, `600`) for `eventCode` (uppercase tabular), `INR` rupee prices, seat counts, and timestamps.
- **Readability Rule**: Prevent single-word orphan lines in display headlines.

## 4. Shape, Radius, Controls & Motion
- **Buttons**:
  - Standard primary, secondary, nav, pagination, and `Book` buttons: fully rounded pills (`border-radius: 9999px`).
  - Hero CTA: circular Lime (`#E0F354`) stamp button (`border-radius: 50%`) with Forest (`#015D47`) bold uppercase label / circular text or crisp centered mark.
- **Cards**: `20px` outer radius (`border-radius: 20px`); inner poster block inside event cards `14px` radius.
- **Inputs & Select Controls**: `12px` radius (`border-radius: 12px`), clear `1.5px solid rgba(1, 93, 71, 0.24)` borders (focus `#015D47`), and **generous inner padding**:
  - Text/search/number/date inputs: `padding: 12px 16px` minimum (`min-height: 46px`).
  - `<select>` dropdowns: `padding: 12px 40px 12px 16px` with a crisp custom downward chevron SVG positioned cleanly at `right: 14px` so text never crowds borders or the arrow.
- **Category Photo Tiles**: Alternating arch (`border-radius: 9999px 9999px 20px 20px`) and rounded (`border-radius: 24px`) frames on the landing page.
- **Reduced Motion**: Wrap marquee keyframes and decorative hover transitions with `@media (prefers-reduced-motion: reduce)` to pause or disable animation (`animation: none;`, static fallback layout) when users prefer reduced motion.

## 5. Page Architecture Rules
- **Landing Page (Bold & Playful)**:
  1. **Full-screen Forest (`#015D47`) Hero**: Navigation bar (`sabha.`, `Events`, `Sign in`), oversized `Bricolage Grotesque 800` Cream (`#FDFDF8`) headline `"Evenings worth keeping a seat for"`, hand-drawn Lime (`#E0F354`) loop SVG around `"seat"`, 2-3 tilted typographic ticket posters overlapping the display type, and a curly hand-drawn Lime arrow pointing to a circular Lime stamp button `"Browse events"` (`#015D47` text on `#E0F354`).
  2. **Lime Marquee Strip**: `#E0F354` full-bleed band with `#015D47` bold uppercase marquee cycling the 5 real categories (`CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `OTHER`) separated by crisp geometric dots/marks. Respects `prefers-reduced-motion: reduce`.
  3. **Category Photo Tiles**: `#FDFDF8` band displaying the 5 categories (`Concert`, `Conference`, `Sports`, `Theatre`, `Other`) in alternating arch and rounded photographic frames.
  4. **How It Works**: 3-step sequence (`01` Find an event, `02` Choose tickets, `03` Manage your bookings) set with oversized `Bricolage Grotesque 800` numerals (`72px`-`120px`).
  5. **Dark Statement Band & Closing CTA**: Deep Forest contrast band with two-line display statement, 4 numbered capabilities (search and filters, live seat counts, price fixed at booking, cancel any time before the event starts), followed by closing CTA.
  6. **Footer**: Deep Forest (`#01251C` / `#013B2D`) footer with brand description, links (`All events`, `Live music` / `Browse`, `My Bookings`, `Sign in`), copyright, and giant full-width `sabha.` wordmark filled with licensed auditorium photography and slightly cropped along the bottom edge. Never overlap footer columns on mobile.
- **Events Page (Signed In)**:
  - Keep the established filter-sidebar + 3-column grid layout (single-column stacked filters on mobile).
  - Apply `#FDFDF8` cream canvas, `#015D47` forest ink/borders/CTAs, `#E0F354` subtle accent highlight only if strictly following the odd-accent rule (primary interactive controls use `#015D47` forest + `#FDFDF8` cream, matching no fake clutter), and generous inner padding on every `<input>` and `<select>`.
  - Event cards retain the dark Forest/Deep-Forest gradient poster block (`14px` inner radius, concentric subtle rings, category pill, large event name and `eventCode`), below it: name, venue, `₹` price `per ticket`, hairline divider, 2027 date/time, seats left (`Sold out` state on one card), pill `Book` button, and pagination controls.
