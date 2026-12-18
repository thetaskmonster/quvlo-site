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
- First visit: a notice asks to allow an advertising cookie from Meta, with Allow and No thanks as equal buttons.
  Nothing from Meta loads until Allow is chosen. A browser sending Global Privacy Control sees no notice and never loads it.
- After Allow: PageView on each page, and one Lead when the call form confirms a request was sent.
  Meta's automatic events are switched off, so nothing else is sent.
- The privacy page gains an "Advertising cookie (Meta Pixel)" section and a "Change your cookie choice" button
  (wording in `build/meta-pixel.ts`, `PRIVACY_SWAPS`).
- The Content-Security-Policy in `_headers` gains `connect.facebook.net` and `www.facebook.com`.

`tools/pixel-check.sh on` checks the build; `node tools/pixel-consent-smoke.mjs on` checks the consent gate in a real
browser (needs Playwright; every Meta request is blocked and recorded, nothing leaves the machine).

## To switch it on (Kyle)

1. Read and approve the privacy wording in `build/meta-pixel.ts` (`PRIVACY_SWAPS`). It is public copy.
2. Have a session add the privacy page's "Last updated" line to `PRIVACY_SWAPS` with the day you flip the switch, so the date changes only in the switched-on build.
3. In Meta Events Manager, keep Automatic Advanced Matching OFF for this pixel. The privacy wording says the pixel
   does not send names, emails or form answers; that is only true with it off.
4. Cloudflare dashboard, Workers & Pages, the Quvlo Pages project (probably named `quvlo`, see docs/CONCIERGE.md),
   Settings, Variables and Secrets, Production: add `VITE_META_PIXEL_ENABLED` = `true` and `VITE_META_PIXEL_ID` = your pixel ID.
   This works when Cloudflare builds the site from GitHub. If a deploy is ever uploaded from a computer instead
   (`wrangler pages deploy`), the two settings must be set in that computer's shell for `npm run build`.
5. Deployments: retry the latest production deployment (the setting only takes effect on a new build).
6. Open quvlo.co in a private window: the notice should appear, and Meta's Pixel Helper should show nothing until you press Allow.

To switch it off: delete `VITE_META_PIXEL_ENABLED` (or set it to anything else) and redeploy.
