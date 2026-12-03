# Better built-in templates

Short design. A change to the editor on `design-tool`.

## Why

The owner finds the nine built-in templates ugly and wants a good set of minimalistic and more stylised ones. Posters and banners are custom artwork for a film, not library tiles.

## The set (18, picked by the owner from mockups)

| Type | Templates (mockup id) |
|---|---|
| Library covers (11) | Style A, Accent bar (A1), Centred (A2), Side fade (A3), Colour fade (A4), Giant type (D1), Porthole (D3), Spine (D6), Quiet centre (M1), Small corner (M2), Clean split (M4) |
| Film posters (4) | Classic one-sheet (P1), Quiet minimal (P2), Gilded epic (P5), Slant split (P6) |
| Film banners (3) | Left title (B1), Quiet minimal (B2), Neon (B6) |

The mockups are the reference for layout and colour. They are local, gitignored files under `.superpowers/brainstorm/`:

- A and D covers: `3926-1796318503/content/directions-v3.html`
- M covers: `1700-1796311012/content/directions.html`
- Posters and banners: `3926-1796318503/content/film.html` (made by `../state/make-film.js`)

## Goals

- The 18 above replace the nine built-ins in `src/templates.js`. Each looks like its mockup in the real editor.
- Covers use library wording (title such as "MOVIES", with "BROWSE" where the mockup has it).
- Posters and banners use placeholder film wording ("FILM TITLE", a tagline, credits) to type over, never library wording or the mockups' made-up names. Wording appears only where the mockup has it.
- A picture can be a rectangle or a circle/ellipse, chosen in its settings. Porthole uses it, and users can too.

## Not changing

- Style A stays exactly as it is.
- Saved artwork and saved templates. Old scenes and backup files still load, with rectangle pictures.
- The demo (`cover-maker.html`), `main` and Pages.

## Approaches

- **Hand-write the templates as data in `src/templates.js` (picked).** Precise, reviewable, uses existing layer types.
- Design each in the editor and copy the saved data into the code. Same result, slower and less exact. Rejected as the only sensible alternative is worse on both counts.
- For Porthole, a hidden template-only flag instead of a setting. Slightly less work, but not editable or reusable. Rejected.

## Constraints

- No build step or installs; only the fonts already in `FH.FONTS`.
- One renderer (`src/render.js`) for screen, thumbnails and PNG, including the round crop and its empty slot.
- Built-ins contain no pictures or third-party artwork.

## Done when

- Tests pass, with coverage for the round crop (render, export, old-scene upgrade).
- Every template is screenshotted in the real editor with a picture in it and compared with its mockup.

## Left to the builder

Exact sizes, spacing and positions; layer names; the setting's wording; how long placeholder text is kept inside the artwork.
