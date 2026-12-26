# Sakina — landing page

The public marketing site for [Sakina](https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820),
served by GitHub Pages at **https://sakina.page/**.

This repo is public only so GitHub Pages can serve it. The app itself lives in
the private `SamieBelal/Sakina` repo; nothing here is imported by the app at
runtime.

## The link to put in a bio

```
https://sakina.page/get/?src=instagram
```

**Mind the `/get/`.** That segment is the whole point — it is the page that
escapes Instagram's in-app browser and opens the App Store. The homepage with
the same query string looks almost identical and never redirects anywhere, so
pasting it by mistake costs every install and looks fine while doing it. The
homepage now forwards iPhone visitors who arrive with a `?src=` to `/get/` as a
safety net, but publish the `/get/` URL.

Change `src` per channel — `?src=tiktok`, `?src=youtube` — so each account
reports separately in Mixpanel. Any value works; it is recorded, not validated.

Since 2026-10-29 the `src` is also the App Store campaign (`ct`) for that link,
so App Analytics → Campaigns lists each channel's first-time downloads on its
own (Apple shows a campaign only once it has 5). A DM link's `r=<media id>`
wins over its `src`, so reels keep their own campaign. Pick `src` values you
are happy to see as campaign names: letters, digits, `_` and `-`, up to 40.

**TikTok:** use `https://sakina.page/get/?src=tiktok`,
never a direct App Store link. Inside TikTok, `/get/` auto-redirects to the
**plain listing URL** (`apps.apple.com/us/app/…/id…`), never a Campaign Link:
Yawm's identical page (getyawm.com/get/) opens the App Store from TikTok that
way, while this page was blocked ("Action can't be completed") redirecting to
`/app/apple-store/id…?pt=&ct=&mt=8`. So TikTok installs do not show under
`ct=tiktok` in App Analytics; Mixpanel still has the channel. If TikTok keeps
the page, it shows the ••• → Open in browser steps, an App Store button, Copy
link, and "search Sakina Islamic Wellness". An `x-safari-` escape failed 131 of
133 taps there (2026-11-10..19) and is not used. A TikTok webview without
TikTok's UA tokens is caught by `?src=tiktok` plus a non-Safari UA and reported
as `in_app_browser=tiktok_unrecognized`.
Read it like every other auto attempt: `left{before_fallback}` ÷
`attempted{auto}` with `in_app_browser=tiktok` (or `tiktok_unrecognized`).

The final check can only be done on a real phone: tap the link **inside actual
Instagram**, tap **Open** on Instagram's "open an app outside of Instagram?"
sheet, and confirm you land in the App Store. (The sheet is expected — the page
says "Tap Open" behind it and waits 12s before showing the manual steps.) The
`extbrowser` escape is undocumented Meta behaviour and can break in an app
update, which is why the fallback button on `/get/` is not optional.

## Turning on Android

`/get/` sends Android visitors to the homepage waitlist until one line changes:
`CONFIG.android.packageName` in `src/app-redirect.js`. Set it to
`'com.sakina.app.sakina'` **the day the Play listing is public**, not before:
until production access, the listing is "Not Found" to everyone outside the
closed test.

Once it is set, an Android tap on `/get/?src=ig_dm&r=<media id>` opens the Play
Store app on the Sakina listing, with the channel and the reel in the install
referrer (`utm_source=ig_dm&utm_medium=landing&utm_content=<media id>`). The app
reads that once on first open and reports it as `install_referrer_read`, so
Android installs are attributed per reel the way App Store campaign links are
on iOS. Check it on a real Android phone inside Instagram after flipping.

The homepage is the other half of the switch, and it flips on the same day.
Until then it offers Android the waitlist ("On Android? Join the waitlist")
where the Google Play badge will go: in the hero (`#hero-waitlist`, the first
screen an Android visitor sent by `/get/` sees) and in the closing section.
Both are hidden from iPhone visitors, who see only the App Store badge; Android
visitors see only the waitlist, and their header button reads "Join the
waitlist"; desktop sees the badge, the waitlist and a QR code for
`/get/?src=site_qr`. On the day, in `index.html`: each `<div class="waitlist">`
block becomes a Google Play badge link, "Free to download on iPhone." becomes
"Free to download on iPhone and Android.", and the waitlist glue (`waitlist.js`,
`handleNotify`) goes. PR #18 (`feat/noor-site-refresh`) is that change, with the
tests that expect the package set; rebase it onto `master` rather than redoing
it by hand.

## Reading the redirect events

| Event | `outcome` | Means |
|---|---|---|
| `landing_viewed` | — | A page loaded. `page` is `get` or `home`; an Android or desktop bio tap logs both. `reel` is the `?r=` media id or `none` (on `home` too since 2026-10-29) |
| `landing_redirect_attempted` | `auto` / `button` | `/get/` fired the escape on arrival, or the visitor tapped the fallback button |
| `landing_redirect_failed` | `fallback_shown` | The timer ran out and the manual button was painted. **Not** proof of a lost visitor |
| `landing_redirect_left` | `before_fallback` / `after_fallback` | The page was hidden or unloaded after an escape — the visitor left for the store |
| `landing_store_cta_tapped` | `app_store` | A homepage store tap. `channel` is the surface: `hero`, `closing` or `header` ("Get the app" on an iPhone; on desktop and Android it only scrolls and is not counted). `outcome` is the store: only `app_store` until the Play badges replace the waitlist, then `google_play` too. Events from the old homepage are all App Store taps with `channel=hero` and no `outcome` |
| `landing_waitlist_tapped` | `joined` / `invalid` / `error` | A homepage waitlist submit. `channel` is the form: `hero` or `android_note` (the closing section). The email itself is never sent to Mixpanel |

Every event carries Mixpanel's `mp_country_code`, `$region` and `$city` from
2026-10-29 on (the sender now passes `ip=1`; Mixpanel drops the IP itself).
Earlier events have no location at all.

Escape success rate is `left ÷ attempted{auto}`. A `failed` followed by
`left{after_fallback}` is a slow store load or someone who read Instagram's sheet
for more than 12s, not a lost install. Events before 2026-10-14 have no
`attempted{auto}`, no `left` and no `page`; `/get/` views in that period are the
ones carrying a `reel` property.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The whole landing page — markup, styles, and the inline glue script (Noor redesign) |
| `get/index.html` | Share link target (`/get/`). Escapes Instagram / Threads / Facebook in-app browsers straight to the App Store |
| `src/app-redirect.js` | The escape system itself. Zero dependencies, UMD |
| `src/landing-analytics.js` | Mixpanel `/track` calls for landing + redirect events |
| `src/waitlist.js` | Android waitlist signup, posted to Supabase PostgREST |
| `n/q7rk2m9xw4/index.html` | The founders' reply desk for in-app feedback (unlinked, `noindex`) — see below |
| `src/feedback-desk.js` | The desk itself: magic-link sign-in, the notes list, one note, reply and status. Zero dependencies, UMD |
| `tests/` | `node:test` suites over `src/` and the `index.html` glue |
| `assets/` | Logo, favicons, store badges, and the link-preview card |
| `assets/v2/` | The homepage's own images and fonts (Noor redesign) — see below |
| `assets/screens/` | Real 1.3.0 app captures from the old homepage. No page uses them since the Noor redesign |
| `tools/og-image.html` | Source for `assets/og-image.png` — see below |

## Homepage assets (`assets/v2/`)

The homepage design is the approved prototype in the app-icon workspace
(`noor-v2/refresh/site/`), whose README lists each image's source. Here every
image is WebP with `width`/`height` set in `index.html` (they reserve the space
that stops the page jumping as images load); everything below the hero is
`loading="lazy"`, the hero Noor is eager with `fetchpriority="high"`. WebP needs
Safari 14+; the app's own floor is iOS 15.

| Files | What they are |
|---|---|
| `noor-*.webp` | Noor poses, transparent. Lossy q90 with lossless alpha (`-alpha_q 100`), a third the size of lossless. `noor-wave` at its source size (598 wide), the row poses at 320, `noor-asleep` at 440 (2x their CSS width) |
| `noor-mark.webp` | The F2 app icon at 160px, for the header and footer |
| `screen-*.webp` | Phone screens, 600 wide, q82. `screen-journey` and `screen-ask` are shipped screens; `screen-story`, `screen-dua` and `screen-after-ameen` are design-board captures of the story-deck sitting and the new Home, so this page must not go live before the build that ships them |
| `night-wide.webp`, `night-tall.webp` | Closing-section backgrounds (desktop, phone), q78 |
| `qr-get.svg` | QR for `https://sakina.page/get/?src=site_qr`, made with `segno` (error level M, 1-module border) |
| `allo.woff2` | Headline font: AlloVariable cut to Latin and pinned to what the page uses (`wght` 600–800, `ROND` at its default 50, `opsz` kept), 493KB → 109KB |
| `amiri-subset.woff2` | Amiri cut to the glyphs of the one Arabic line in the source card (19KB) |

To replace a screen, export at 600 wide and convert:

```bash
cwebp -q 82 -m 6 -sharp_yuv in.png -o assets/v2/screen-name.webp
```

If a headline gains characters outside Latin, or the source card's Arabic line
changes, re-cut the font (`pip install fonttools brotli`):

```bash
python3 -m fontTools.subset AlloVariable.woff2 --unicodes="U+0020-007E,U+00A0-024F,U+02B0-036F,U+1E00-1EFF,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2605,U+2665" --layout-features='*' --flavor=woff2 --output-file=allo-latin.woff2
python3 -m fontTools.varLib.instancer allo-latin.woff2 ROND=drop wght=600:800 -o allo.ttf
python3 -m fontTools.subset allo.ttf --unicodes='*' --layout-features='*' --flavor=woff2 --output-file=assets/v2/allo.woff2
python3 -m fontTools.subset Amiri-Regular.ttf --text="<the Arabic line>" --unicodes="U+0020,U+00A0" --layout-features='*' --flavor=woff2 --output-file=assets/v2/amiri-subset.woff2
```

## Store badges

Both badges are committed rather than hotlinked from Apple's and Google's CDNs,
so the hero's primary CTA cannot break because a vendor moves a file.

Google ships its badge inside 41px of transparent clear space. Left in, that
clear space renders the Play pill smaller than Apple's and floats it above the
row; the committed copy is the same artwork trimmed to its bounding box, with
the clear space restored by the row gap and the hero's padding. Neither mark is
recoloured or redrawn.

The homepage shows only the App Store badge. The Google Play badge is not on
it until the Play listing is public (see "Turning on Android"): the waitlist
form stands in its place, because a live-looking Play button would send people
to a "Not Found" page. The invite page (`/r/`) still uses the file.

## Regenerating the link-preview image

`assets/og-image.png` is what unfurls when the site is pasted into Instagram,
iMessage, or Slack. It is a committed 1200x630 PNG, not generated at request
time, because the page has no build step.

If the headline or subline in `index.html` changes, the card goes stale — it
holds its own copy of that text. Edit `tools/og-image.html` to match, then
re-render it at exactly 1200x630:

```bash
B=~/.claude/skills/gstack/browse/dist/browse
$B viewport 1200x630
$B goto file://$PWD/tools/og-image.html
$B wait --networkidle          # the Outfit webfont must land before the shot
$B screenshot assets/og-image.png --selector .og
```

Any headless browser works; the size and the font wait are the parts that
matter. Confirm the result is 1200x630 — social crawlers letterbox anything
else, and Twitter drops `summary_large_image` for cards under 300px wide.

The `og:image` URLs in `index.html` and `get/index.html` are absolute, because
crawlers do not resolve relative paths. They must be updated by hand if this
site ever moves to a custom domain.

## Running the tests

No install step — `node:test` is built into Node, and the page has no
dependencies.

```bash
node --test tests/*.test.js
```

Use the explicit glob, not the bare `tests/` directory: Node 22 treats a
directory argument as a single file to execute and reports a false "1 test, 1
fail" without running the suite.

## Deploying

Push to `master`. GitHub Pages serves the repository root — there is no build
step and no framework.

## The founders' reply desk

`/n/q7rk2m9xw4/` is where the founders read and answer the notes people send
from the app (Section 3b). It is not linked from anywhere and carries
`noindex`, but **the path is not the security**: this repo is public, so the
page's code is too. Sign-in is a Supabase email magic link with the anon key
(`create_user: false`, so the page can never make an account), and every read
and write goes through `founder_list_feedback`, `founder_get_feedback`,
`founder_reply` and `founder_set_status`, which the database refuses unless
the signed-in account is in `public.feedback_admins`. Anyone else sees "Not
available." Screenshots come through two-minute signed URLs, which the
bucket's own policy only signs for founders.

Everything a person typed is drawn with `textContent`; the module never parses
markup, and `tests/feedback-desk.test.js` fails if `innerHTML` or its cousins
appear in it or in the page.

The Supabase project must list this page's URL under Auth → URL
Configuration → Redirect URLs, or the magic link lands on the site URL
instead.

## Keys in the page

`index.html` embeds the Supabase **anon** key and the Mixpanel **project**
token. Both are write-only/public by design and are already shipped inside
every IPA. No server-only secret belongs in this repo.
