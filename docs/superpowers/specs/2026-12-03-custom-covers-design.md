# Custom covers: design

**Intent:** Make covers for libraries beyond Movies, Series, Anime and Music (for example Documentaries or Kids) that match the four.

**Approaches:** (A) an "+ Add cover" button giving any number of custom panels: handles several libraries at once. (B) one custom panel: simpler, but each extra library means export, retype, repeat. **User picked A.**

## Behaviour

- A "Custom covers" area below the four on the covers tab, with "+ Add cover".
- Each click adds a panel with a title box and a remove button. Otherwise it has the same controls as the four.
- Export all (.zip) includes every cover with a photo and leaves out those without, fixed and custom alike. The four already behave this way.

## Builder's calls (check these)

- Same Style A, font, "BROWSE" line, position, and shared size and brightness.
- A title too wide for the cover shrinks to fit; other covers are unaffected.
- File name is the title plus `.png`, with characters Windows forbids removed. A name that repeats another (ignoring case) gets " (2)", " (3)" and so on.
- A custom cover with a photo but no usable title cannot be exported, is left out of the zip, and shows "Add a title to export". Export all is disabled if nothing is exportable.
- Remove acts immediately, with no confirmation.
- Nothing is saved across reloads, as now.

**Non-goals:** changing or removing the four fixed covers; per-cover text style; changes to branding.

**Constraints:** single local HTML file; preview and export stay on `drawCover`. Update `CLAUDE.md` and `README.md`, which describe four covers and fixed output names.

**Verify:** very long title; empty title; duplicate and fixed-name titles ("Movies"); forbidden characters; remove a panel then Export all; the four existing covers render unchanged.
