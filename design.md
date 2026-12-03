# Jellyfin library cover maker (now Jellyfin Branding Studio): design (approved 2026-12-02)

**Intent:** Four matching 16:9 covers (Movies, Series, Anime, Music) for Jellyfin libraries, each with the user's own image and a title overlay.

**Goals:** 1920x1080 PNG export per library; consistent look; easy crop control.
**Non-goals:** finding/downloading images; image editing beyond crop/zoom/fade.
**Anti-goals:** title text fighting the image; covers that look unrelated to each other.

**Constraints:** single local HTML file (published artifacts cannot download files); no installs.

**Approaches considered:** (1) local HTML canvas maker, chosen: no install, exports PNGs. (2) Published artifact: cannot download. (3) Photoshop/Figma template: needs the user's tools, slower to iterate.

**Decided by user:** Style A (bottom-left title over dark fade), Anton font, one set for all four libraries, user supplies images.

**Look:** Anton, uppercase, fixed size, small spaced "BROWSE" line above title, fade from bottom. Title position and size identical across covers.

**Controls per library:** drop image, drag to reposition, zoom slider, fade-strength slider, export PNG (plus export all).

**Left to builder (my calls):** exact sizes, spacing, fade curve, font loading so Anton is ready before export.
