# The Meta pixel switch

Built 2026-12-18, OFF. Kyle's ruling that day: forms and routing now, the pixel ready behind a switch, nothing live, no ad spend.

## The two settings

| Setting | Off (default) | On |
|---|---|---|
| `VITE_META_PIXEL_ENABLED` | unset, or anything but `true` | `true` |
| `VITE_META_PIXEL_ID` | unset | the pixel ID from Meta Events Manager (digits only) |

Both are read at build time from the host's environment variables. Never commit the ID to this repo.
Switch on without a valid ID and the build stops with an error instead of shipping a broken pixel.

## Off

The build is byte-for-byte the same as before this switch existed: no Meta script, no consent notice,
the privacy page and the security headers unchanged. `tools/pixel-check.sh off` proves it.

## On

- Every page except 404 loads `/assets/consent.js` (source: `pixel/meta-pixel.js`).
- First visit: a notice asks to allow advertising cookies from Meta, with Allow and No thanks styled the same.
  Nothing from Meta loads until Allow is chosen. A browser sending Global Privacy Control sees no notice and never loads it.
- After Allow: PageView on each page, and one Lead when the call form confirms a request was sent.
  Meta's automatic events are switched off, so nothing else is sent.
- The privacy page gains an "Advertising cookies (Meta Pixel)" section, a line about Meta under "Who we share it with", and a "Change your cookie choice" button
  (wording in `build/meta-pixel.ts`, `PRIVACY_SWAPS`).
- The Content-Security-Policy in `_headers` gains `connect.facebook.net` and `www.facebook.com`.

`tools/pixel-check.sh on` checks the build; `node tools/pixel-consent-smoke.mjs on` checks the consent gate in a real
browser (needs Playwright; every Meta request is blocked and recorded, nothing leaves the machine).

## To switch it on (Kyle)

1. Read and approve the privacy wording in `build/meta-pixel.ts` (`PRIVACY_SWAPS`). It is public copy.
2. Have a session add the privacy page's "Last updated" line to `PRIVACY_SWAPS` with the day you flip the switch, so the date changes only in the switched-on build.
3. In Meta Events Manager, keep Automatic Advanced Matching OFF for this pixel. The privacy wording says we keep that
   setting off; with it on, Meta's script can read names and emails from the form.
4. Try it on a preview first: set the two settings below under Preview (not Production), push any branch, open the
   preview link and run step 7 there. This is also the first proof that Cloudflare passes the settings into the build.
5. Cloudflare dashboard, Workers & Pages, the Quvlo Pages project (probably named `quvlo`, see docs/CONCIERGE.md),
   Settings, Variables and Secrets, Production: add `VITE_META_PIXEL_ENABLED` = `true` and `VITE_META_PIXEL_ID` = your pixel ID.
   This works when Cloudflare builds the site from GitHub. If a deploy is ever uploaded from a computer instead
   (`wrangler pages deploy`), the two settings must be set in that computer's shell for `npm run build`.
6. Deployments: retry the latest production deployment (the setting only takes effect on a new build).
7. Open quvlo.co in a private window: the notice should appear, and Meta's Pixel Helper should show nothing until you
   press Allow. Then press Allow, send a test call request, and in the browser's network tab open the request to
   facebook.com/tr for the Lead event: it must carry no `ud[` fields (those are names or emails). If it does, switch off
   Automatic Advanced Matching and test again before leaving the switch on.

To switch it off: delete `VITE_META_PIXEL_ENABLED` (or set it to anything else) and redeploy.
