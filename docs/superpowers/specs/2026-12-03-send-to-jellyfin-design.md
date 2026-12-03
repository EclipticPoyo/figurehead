# Send to Jellyfin: design

## Intent

Send covers made in the editor straight to the matching library on the user's own Jellyfin server. The owner knows of no cover tool that does this the way they want. Manual uploading is not painful, so safety comes before convenience.

## Goals

- Send one cover, or a whole set, from the editor to library covers.
- No API key or password ever enters Figurehead, and nothing secret is stored.

## Not included

- Posters, banners, branding images, or art for individual films and shows.
- `http://` servers.
- A plugin, a server component, or backing up the old covers.

## What was tested

Against the owner's server (Jellyfin 12.4.0 behind Caddy, `https://`), 2026-12-03:

- The server allows requests from the Pages origin and from `file://` (`Access-Control-Allow-Origin: *`), including the upload preflight.
- From the Pages site, Chrome asks for local network access, then the request succeeds.
- A Quick Connect sign-in, approved by an admin, uploaded a library cover from a page opened as a file.

- After sign-out, the old session got `401`.

Not yet confirmed: an upload from the Pages site itself.

The working calls are in `.superpowers/quickconnect-test.html` (gitignored): `QuickConnect/Initiate`, `QuickConnect/Connect`, `Users/AuthenticateWithQuickConnect`, `Library/VirtualFolders`, `POST Items/{id}/Images/Primary` (base64 body, image `Content-Type`), `Sessions/Logout`.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Paste an API key | Simple and common, but the key is permanent full access that the user must handle | Rejected |
| A Jellyfin plugin with limited pairing | Cover-only access, but a second project in C# running inside the server | Rejected for now |
| A self-hosted server part | Keeps secrets out of the browser, but Figurehead becomes something to install | Rejected |
| **Quick Connect** | Nothing to copy or store; the session is full admin while it lasts | **Chosen by the owner** |

## Behaviour

A **Send to Jellyfin** button sits beside Export, for a single artwork and for a set. It is available only for 16:9 artwork (the cover and thumbnail sizes, or a custom 16:9 size).

1. The user types the server address. It must be `https://`. The address alone is remembered.
2. Figurehead shows a Quick Connect code and says where to enter it. It also warns that Chrome may ask for local network access and to allow it.
3. After approval it lists the libraries. A non-admin sign-in is signed out with an explanation.
4. Each cover is matched to a library. Matching names (ignoring case) are pre-selected; the rest default to "Don't send". Two covers cannot go to the same library.
5. The screen states that sending replaces the covers on the server. **Send** uploads them and reports success or failure for each.
6. Figurehead signs out.

```
Send to Jellyfin                       your server

  [Movies cover]  ->  [ Movies      v ]
  [Series cover]  ->  [ Shows       v ]
  [Anime cover]   ->  [ Don't send  v ]

  This replaces the covers on your server.   [ Send 2 ]
```

## Security requirements

- Sign out straight after sending, including when some uploads fail.
- Sign out when the screen is closed or the page is left.
- **Sign out when unattended:** 5 minutes with no input while signed in. Waiting for code approval also stops after 3 minutes. The user is told why.
- If sign-out fails, say so and tell the user to remove the "Figurehead" device in the Jellyfin dashboard.
- The token and the Quick Connect secret live in memory only: never in storage, backups, logs or on-screen messages.
- Sign-in requests are not cached (`cache: 'no-store'`). The token goes only in the `Authorization` header, only to the typed server.
- Server-supplied text (library names, errors) is inserted as text, never as HTML.
- A content security policy on `editor.html` limits scripts to the app's own files. `connect-src` has to allow any `https:` server, so it is only a loose limit. It must not break running from `file://`, fonts, or existing features.

Known and accepted: Jellyfin's approval check puts the temporary secret in the web address, so it may appear in server or proxy logs. If the browser crashes, the session stays on the server until removed there.

## Builder's calls

- Images are sent as PNG at the artwork's size, whatever the export format is set to.
- The new code goes in its own files: the server calls apart from the screen, so tests can stub the server.
- A set cover with no picture is warned about, as Export does.

## Before release

A security review of the finished feature by a strong reviewer (owner requirement). Nothing is merged to `main` without the owner's go-ahead.

## Removed

The owner removed this feature on 2026-12-03 as unsafe: while signed in, the page held full administrator access to the server. Kept for the record.
