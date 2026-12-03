# Splash screen output (short design)

Status: approved by user 2026-12-03.

## Intent
The user needs a 4K (3840x2160) splash screen for their Jellyfin server, matching the rest of the Branding set. It is made from the same logo and server name.

## Goals
- New Branding output `splash.png`, 3840x2160 (4K; Jellyfin's minimum is 1920x1080), with its own preview card and per-output colour override.
- Included in Export all on the Branding tab.

## Non-goals / anti-goals
- No gradients, background images or light variant.
- No separate renderer that duplicates banner colour/font logic.

## Constraints
- Stay a single local HTML file; keep the shared `drawBranding` path for preview and export.
- Don't reopen decisions in the Branding Studio spec.

## Approaches
1. Extend `BRAND_OUT` and `drawBranding` with a `splash` kind (picked, my recommendation): reuses colour resolution, fonts and fit-to-width logic.
2. Separate splash renderer: more code, duplicates banner logic. Rejected.

## Design (calls made by Claude, accepted by user)
- Solid background in the same dark page colour as Banner Light; colour auto-picked to be readable on it (same as banner-light), with per-output override.
- Layout (revised after first build, user asked for it): logo on the left with the server name to its right, centred as a group; this is the banner layout scaled up to 3840x2160, reusing the banner code path.
- Empty name: logo alone, centred. Very long name shrinks to fit with margins.
- Update "four outputs" wording and file names in CLAUDE.md and README.

## Left to the builder
Exact spacing between logo and name, name font size, and where the card sits in the tab.
