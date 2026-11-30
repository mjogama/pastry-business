# Costing `/costing`

Private owner page (also `/cms/costing`, last in the CMS sidebar). Four tabs (`?tab=notes|sheet|prices|products` opens one): **Notes**, **Sheet**, **Ingredient prices**, **Products & margins**. Spec: `docs/specs/2026-11-30-costing.md`.

## How it works

- **Notes:** `NotesPanel` lists notes (search over title and text) and edits one in `NoteEditor` (Tiptap: StarterKit with headings 1–3, links; TaskList/TaskItem; Placeholder). Notes save as Tiptap JSON through `PUT /costing/notes/:id` 0.8 s after the last change, before switching notes, and on leaving. The editor remounts per note (`key`). Text styles are `.note-content` in `client/app/globals.css`. Below 1024px the list and the editor take turns (back arrow).
- **Sheet:** `SheetPanel` embeds the owner's Google Sheet (`https://docs.google.com/spreadsheets/d/<id>/edit?rm=minimal` in an iframe) with **Open in Google Sheets** and **Change sheet**. The owner pastes the sheet's link once; the server keeps only its id (`CostingSettings.sheetId`, `GET`/`PUT /costing/sheet`, `{ link: null }` removes it). Editing in the frame needs the browser signed in to a Google account with access; browsers that block Google's sign-in in a frame (Safari) show a sign-in prompt instead, so the open button is always there. The sheet's numbers don't feed the costs.
- **Ingredient prices:** `PricesPanel` edits the whole list and saves it with `PUT /costing/ingredients`. Names match recipe ingredients ignoring case and outer spaces.
- **Products & margins:** `ProductsPanel` links a product to a recipe and pieces per batch (`PUT /costing/products/:id`, or `DELETE` to unlink). Cost per piece = recipe batch cost ÷ pieces.
- **Elsewhere:** Progress's Top products shows cost and profit (`GET /sales-entries/summary` adds `cost` from `CostingService.unitCosts()`), and the pre-orders bake list shows the day's scaled ingredients (`GET /costing/prep`).

## Rules that must stay true

- Notes are stored and rendered as editor JSON, never as HTML (`isNoteDoc` in `costing.schema.ts` checks the shape without recursion).
- Units only convert within mass (g), volume (ml: tsp 5, tbsp 15, cup 240) or pieces; anything else is "needs a price" and not counted. `UNITS` in `costing.service.ts` is the one table.
- Every `/costing` route needs the owner session.
- The sheet link must be `https://docs.google.com/spreadsheets/d/<id>…` (`sheetIdFromLink` in `costing.schema.ts`); the iframe URL is built from the id, never from what was pasted.

## Where to change what

| To change | Edit |
| --- | --- |
| Tabs, page header | `client/features/costing/components/costing-page.tsx` |
| Notes list, autosave, delete | `components/notes-panel.tsx` |
| Editor toolbar and extensions | `components/note-editor.tsx`; styles `.note-content` in `client/app/globals.css` |
| Sheet tab, embed URL | `components/sheet-panel.tsx`; link rules `sheetIdFromLink` in `costing.schema.ts` |
| Price list form, units offered | `components/prices-panel.tsx`, `PRICE_UNITS` in `lib/costing.ts` (server: `PRICE_UNITS` in `costing.schema.ts`) |
| Product links, margins, recipe costs | `components/products-panel.tsx` |
| Cost maths, unit conversion, prep scaling | `server/src/modules/costing/costing.service.ts` |
| Limits (notes, prices, note size) | `server/src/modules/costing/costing.schema.ts` |
| API calls | `client/features/costing/api.ts` |
