# Pantry Planner — Specification

## Settled Decisions

1. **Audience & Packaging:** Personal two-person household Android web app (PWA), pinned to both Android home screens via Chrome ("Add to Home screen"). Zero Play Store or APK overhead.
2. **Hosting & Sync:** GitHub-only under `mrwuss`:
   - App host: public GitHub Pages repo `mrwuss/pantry-planner`
   - Data store: separate private repo `mrwuss/pantry-planner-data` storing `profile.json`, `pantry.json`, `meal-plan.json`, and `grocery-list.json`
   - Access: fine-grained GitHub PAT scoped solely to `mrwuss/pantry-planner-data` (`Contents: Read and write`), stored locally in each phone's browser `localStorage` (never committed to git).
3. **AI Vision & Planning:** Dedicated Gemini API key (`Pantry Planner (personal)`) minted in GCP project `platform-automation-514314` and restricted strictly to `generativelanguage.googleapis.com`, stored locally in browser `localStorage`.
4. **Photo-to-Pantry Scanner:** Multi-photo upload/camera capture per storage zone (`Freezer 1`, `Freezer 2`, `Freezer 3`, `Fridge`, `Pantry`, `Spice Cabinet`), with a confirmation review screen for quantities/weights, obscured items, and one-time seasoning-blend safety verdicts.
5. **Kitchen Knowledge Layer:** Stored in `profile.json` inside `mrwuss/pantry-planner-data` and editable on either phone:
   - **Never use:** onions (including onion powder and dehydrated onion), green peppers, scallions, chives, rosemary, cloves, potpourri-style spices.
   - **Cooked only (never raw):** garlic, tomatoes.
   - **Cooking style:** strictly slow-cooker dinners (`4` servings default).
   - **Freezer meat rotation:** draw proteins from the three deep freezers (ground beef, ground pork — not sausage, roasts, ribs, pork ribs, briskets, etc.) and vary cuts/flavors across the week.
6. **Friday Grocery Pickup List:** Categorized by aisle with per-category store routing (`Walmart` by default, toggleable per aisle to `Aldi` / separate store such as `Produce`), a **Copy for Walmart Sparky** button formatted for Walmart's Sparky assistant (excluding non-Walmart aisles), a separate list export for non-Walmart aisles, and per-item Walmart search links.
