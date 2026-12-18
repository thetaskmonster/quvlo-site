# Review: claude/quvlo-form-routing-privacy-v2-2026-12-18 @ 5cbb917 (call form routing, next-step panels, privacy v2)

Reviewer did not build this. Nothing in the repo was edited.
Environment: Chromium 158 (Playwright) only. WebKit and Firefox are not installed here, so iPhone and iPad are EMULATED
(viewport, touch, mobile UA), not real Safari. Served dist/ through scratchpad server.cjs, which sends the real `/*` headers
from dist/_headers (the new CSP included) with Cloudflare-style clean URLs. Pre-change build for old-vs-new: current dist
with main's index.html, privacy.html, home.js, site.css, _headers and work/index.html swapped in, on :4174.

## Verdict: FAIL (do not push yet). Three defects to fix first (D1 to D3), then re-check.

| Group / page | Verdict |
|---|---|
| iPhone (15 Pro portrait, landscape, SE) | FAIL: D1 (error text off-screen, regression), D2, D3 |
| iPad (1180x700, 1180x820, 820x1180) | FAIL on Kyle's 1180x700 (D1); 1180x820 and 820x1180 layout pass; D2 and D3 apply |
| Desktop (1440x900, 1920x1080) | Layout PASS; D2 and D3 apply on every device |
| / (call form) | FAIL (D1, D2, D3) |
| /privacy, /privacy.html | FAIL, minor (D5, D6): renders cleanly everywhere |
| /work, /work/ | PASS |

## Defects (ranked by how noticeable to Kyle on iPad, then iPhone)

**D1. Medium-high, regression. After an empty submit the only error text is below the fold.**
Viewports: iPhone 15 portrait, iPhone SE, iPad 1180x700 (Kyle's). iPhone landscape was already off-screen on main.
Steps: scroll to the form and tap "Request a call" with nothing filled in. Focus jumps to Name and the five fields turn red,
but "Please add your name." sits under the button, out of view:
- iPhone 15: message top at 730, viewport 659 (main: 547, visible)
- iPhone SE: 944 vs 553 (main: 494)
- iPad 1180x700: 730 vs 700 (main: 567)

The person sees red borders with no words. The "Name" label also lands at y 42 to 64, behind the transparent fixed
header (#top, bottom 64), because scroll-padding-top (72px, or 60px on small screens) clears the input but not its label.
Evidence: shots/v-iphone15-portrait-after-empty-submit-viewport.jpg, shots/v-iphoneSE-after-empty-submit-viewport.jpg,
shots/v-ipad-1180x700-after-empty-submit-viewport.jpg, shots/v-iphone15-portrait-empty-submit.jpg.
Cause: the three new selects (index.html:298-320) made the form about 300px taller, but the single message
index.html:323 (#reach-msg) still sits after the button. home.js:637 calls `first.focus()`, which scrolls only the input
into view.
Fix: either (a) put a short error next to each field (see D2), or (b) move #reach-msg above the fields. Also call
`first.focus({preventScroll:true}); first.closest('.row').scrollIntoView({block:'center'})` so the label clears the header.

**D2. Medium, accessibility (WCAG 3.3.1 / 4.1.2), widened by this change. Every invalid field is described by one shared message about a different field, and the message goes stale.**
All viewports.
- Empty submit gives service, timeline and project_size `aria-describedby="reach-msg"`, whose text is "Please add your
  name." A screen reader on "How big is the project?" announces the name error. The per-field MISSING texts (home.js:620-624)
  are never shown or announced except for the first bad field.
- Stale text: fix the email while the selects are still empty and "That email doesn't look complete..." stays on screen,
  even though the email is now valid and three other fields are flagged. The message clears only when every field is
  valid (home.js:632). Measured in form-resultsv.json (`emailFixed` and `serviceChosen` states, all 8 viewports).

Cause: home.js:631-637 (one `tell()` target shared by every field). It existed for 2 fields before; with 5 fields it is now
the normal case.
Fix: give each .row its own `<p class="field-err" id="r-xxx-err">`, point each field's aria-describedby at its own error,
and on input/change clear only that field's text. Or, at minimum, when a field becomes valid re-run `problem()` and
re-tell the next remaining error.

**D3. Medium, security/spam. The honeypot is ignored on the CRM path.**
Run with mode=crm and `_gotcha` filled with "bot". The submission still goes to crm-form-intake, with
`_gotcha=bot` in the body, and the thank-you panel shows. Formspree drops such posts; nothing in this repo shows the n8n
intake doing the same (the workflow is not in the repo, so the server side is unverifiable here). Bots get a new unfiltered
write path into the CRM.
Cause: home.js:643-645 sends the whole FormData to toCrm without checking `_gotcha` (index.html:295).
Fix: in the submit handler, if `data.get('_gotcha')` is non-empty, skip both posts and show the help panel (silent drop).
Also confirm the n8n intake rejects a non-empty `_gotcha` server side, since a bot can post to the webhook directly.

**D4. Low, robustness, pre-existing but extended. The Formspree post has no deadline.**
With mode=formspree and Formspree never answering, the form was still on "Sending..." with aria-disabled=true after 25 s
(form-resultsm.json `formspreeHang25s`). Before the fallback even starts, the chain can already spend 2.5 s on the mode
lookup and 10 s on intake. Measured: intake hang gives the Formspree post at 10.0 s, and the panel appears at 10.3 s.
A slow-but-successful intake (over 10 s) is also posted to Formspree, so the same request lands twice. This is by design
("no request lost"), but Kyle should know duplicates can happen.
Cause: home.js:613-616 (plain fetch, no AbortController).
Fix: reuse askJSON-style deadline logic (for example 15 s) in toFormspree so a hang ends in the error message and
re-enables the button.

**D5. Low, SEO/consistency. The /privacy head was not updated with the v2 body.**
The meta description and og:description (privacy.html:7 and :16) still read "What Quvlo collects through its call request
form and AI concierge, who processes it, how long it is kept...". The v2 body says "AI assistant" and no longer names who
processes data. It is unique and has no dashes; it just no longer matches the page.
Fix: rewrite it to match the v2 body, for example "What Quvlo collects through quvlo.co, how we use it, who we share
it with and the choices you have."

**D6. Low, privacy accuracy. The v2 policy does not name the new form answers or the CRM/automation processor category.**
privacy.html:83 lists "your name, email address, preferred call time and any details you include". The form now also
collects three structured answers (what you need help with, when you'd like to start, project size). "Any details you
include" only loosely covers fixed-choice answers.
privacy.html:101 lists processor categories "website hosting, AI, database, email and form-processing". Call requests now
go first to a hosted workflow-automation service (n8n Cloud at capturethisvibe.app.n8n.cloud) feeding a CRM, with
Formspree as the fallback. "Database" and "form-processing" arguably stretch to cover that, but neither n8n nor the CRM is
named or clearly described. The old page named every processor; v2 names none. It is not false, just vague. The owner
approved v2 text, so this is flagged for a decision, not rewritten.
Suggested addition at :83: "what you need help with, when you would like to start and the rough size of the project".
At :101: add "workflow automation and customer-records (CRM)".

## Pre-existing, not caused by this change (for the backlog)
- P1. Input and select boundary contrast is 1.56:1 (border #2a2f38 on #000 section, fill #0d1118), under the 3:1 of
  WCAG 1.4.11. It now also applies to the 3 new selects (site.css:239). The red invalid border is 5.59:1 and fine.
- P2. /privacy footer links "Terms of Service" and "hello@quvlo.co" are 15px tall standalone targets, under 24px (WCAG
  2.5.8), and well under the house 44px rule. Unchanged by this diff.
- P3. On iPhone landscape the error text was already off-screen on main (D1 makes it general).
- `/api/concierge` returns 404 in the local static preview (Pages Function not served), giving one console
  "Failed to load resource 404" per home page load. Classified as an environment artifact and excluded from counts.

## What passes (measured)
- Validation, all 8 viewports:
  - Empty submit focuses #r-name and sets aria-invalid on name, email, service, timeline and project_size with describedby
    reach-msg.
  - Next submit focuses email ("Please add your email so we can reply.").
  - "kyle@x" gives the incomplete-email message.
  - aria-invalid is removed per field on input (text) and change (select).
  - The message clears once all fields are valid.
  - The focused field is never covered by a fixed bar (elementFromPoint hit itself).
- Select styling (Chromium): identical height 54, background, border, 12px radius, color, 16px Author font and padding
  as inputs. The chevron is visible, the longest option text fits at 335px (SE), and overflow-x is 0 everywhere.
  Evidence: shots/v-*-form-filled.jpg and shots/v-*-form-errors.jpg.
- Contrast: labels 10.78:1, error text 6.2:1, field text 15.34:1. Button and selects are 54px tall (44px targets met).
- Routing with stubs (form-resultsr.json):
  - (a) crm+recorded and crm+duplicate: only mode and intake are called, Formspree is NOT called. Intake got _subject,
    brief, _gotcha, name, email, service, timeline, project_size and when as multipart.
  - (b) intake 500, network fail, result:error and 10 s hang each fall back to the Formspree stub with the same fields.
  - (c) mode formspree, 500, network fail, non-JSON and 2.5 s hang all go to Formspree.
  - (d) all fail: "That didn't send..." shown, aria-disabled removed, focus on #reach-msg, fields kept.
  - Typing during the wait does not change what is sent (FormData captured once).
- Panels: 20/20 timeline x size combos route correctly. asap or within-3-months with medium or large gives #reach-book;
  everything else gives #reach-help.
  - Book link href is https://calendly.com/quvlo/free-time-audit-call?utm_source=quvlo-site, visible, 54px tall. Not
    followed.
  - Focus moves to the panel; the teal ring shows after keyboard submit on desktop and none after touch.
  - Heading order: H2 "15 minutes..." then H3. The hidden form has 0 focusable controls; Tab goes from the panel to the
    Calendly link, then Privacy.
  - No fixed bar overlaps, overflow 0 at all 8 viewports. Evidence: shots/p-<viewport>-book.jpg and -help.jpg.
- Double submit: 6 fast taps on iPhone, 6 clicks and 6 Enters on desktop each gave exactly 1 mode, 1 intake and 0
  Formspree requests.
- No-JS: action https://formspree.io/f/mzdlnbkj, POST, native validation. Empty or missing selects are blocked
  ("Please select an item in the list."). The posted body was
  `_subject=...&brief=&_gotcha=&name=Test+NoJS&email=nojs%40example.com&service=ai-automation&timeline=3-6-months&project_size=large&when=afternoons`
  and form-action CSP allowed it.
- /privacy and /privacy.html: 200 at all 8 viewports.
  - One H1; title "Privacy Policy for Quvlo" and description unique.
  - canonical https://quvlo.co/privacy, robots index,follow.
  - Headings H1 then H2 only, no overflow, no em/en dash or " - " in visible text.
  - Internal links /, /terms, /#start, /#close, /privacy and all 13 /work/* return 200.
- Head of /:
  - title, description and canonical are fine.
  - og:title, og:description, twitter:description (identical to og), og:url, og:type, og:site_name,
    og:image https://quvlo.co/og-image.jpg (in dist, 200 image/jpeg, 1200x630 declared) with og:image:alt.
  - twitter:card summary_large_image. twitter:title and twitter:image are absent, but X falls back to og:*.
- /work and /work/: /work gives 308 to /work/, then 200. site.css?v=20261218q1 loads 200; 0 console and CSP errors at
  all 8 viewports. Pixel-identical to main at iPhone, iPad and desktop (diff bbox None).
- Console and CSP: 0 console errors (apart from the /api/concierge 404 above) and 0 securitypolicyviolation events on /,
  /privacy, /privacy.html, /work and /work/ at every viewport, and during every routing run. The n8n fetches are allowed by
  the new connect-src.
- Copy changed in this diff (form labels and options, panels, price line, dental credit "a web studio based in Texas"):
  no dash punctuation.

## Not verified (needs a real device)
- iOS Safari rendering of `select{appearance:auto}` (height, radius, dark fill, chevron color) and its native picker.
  Chromium only here.
- Real n8n behaviour: CORS headers on the webhooks, intake latency, and server-side `_gotcha` handling.

## Outside requests (safety)
Every request to a non-127.0.0.1 host went through `context.route('**/*')`, registered before navigation (lib.cjs).
118 were intercepted, 118 answered by local stubs, and 0 continued to the network:
- GET capturethisvibe.app.n8n.cloud/webhook/crm-form-mode: 55
- POST capturethisvibe.app.n8n.cloud/webhook/crm-form-intake: 28
- POST formspree.io/f/mzdlnbkj: 35

No Calendly, Cloudflare challenge or insights requests were made, and the Calendly link was only read, never clicked.

## Re-run
Scratchpad folder: /tmp/claude-0/-home-user-quvlo-site/5573c11f-283e-5501-8103-25102871f29a/scratchpad/audit/pr21/
- `node server.cjs &` (new build, :4173, real CSP) and `node server-old.cjs &` (pre-change build in /dev/shm/olddist, :4174)
- `TMPDIR=/dev/shm node form.cjs v|r|c|p|d|m` (validation, routing, combos, panels, double submit, misc)
- `TMPDIR=/dev/shm node msgpos.cjs` (D1 old vs new), `node pages.cjs` (no-JS, pages, head, links), `node workdiff.cjs`
- Shared harness: lib.cjs. Results: form-results*.json, pages-results.json. Screenshots: shots/ (92 JPEGs).

---

# Re-review: fixes 9cc0fda + 6e25f24 (HEAD 6e25f24, local), 2026-12-18

I checked that dist/ matches HEAD (home.js, site.css and index.html are byte-identical; ?v=20261218q2 on / and /work).
Three builds were served with the real CSP: new on :4173, previous 5cbb917 on :4175 (server-prev.cjs, /dev/shm/prevdist)
and main on :4174. The environment is unchanged: Chromium 158 only, iPhone and iPad emulated, and no real Safari.
First-round results moved to rr1/.

## Verdict: PASS. Safe to push as far as D1 to D3 go.

| Group | Verdict |
|---|---|
| iPhone (15 Pro portrait, landscape, SE) | PASS |
| iPad (1180x700, 1180x820, 820x1180) | PASS |
| Desktop (1440x900, 1920x1080) | PASS |
| / | PASS (D4 is backlog, see below) |
| /privacy, /privacy.html | Unchanged since round 1: renders and links pass. D5 and D6 left to the owner by decision |
| /work, /work/ | PASS |

## D1: fixed (recheck.cjs, recheck-results.json `d1`)
Tested at 8 viewports x 2 starting positions (form centred; scrolled so the button is at the bottom, as after filling
the form) x 4 steps (empty, then name only, then name+email, then everything but size). That is 64 cases. In all 64,
the focused field, its label and its own error line sit between the header bottom and the viewport bottom:
- iPhone 15 portrait: header bottom 64, label 309-331, error 401-423, viewport 659.
- iPhone SE: label 256-277, error 347-370, viewport 553.
- iPhone landscape: header bottom 52, label 144-166, error 236-259, viewport 343.
- iPad 1180x700: label 329-351, error 421-443, viewport 700.

The button message (#reach-msg) is still below the fold on phones, but it now duplicates the in-view field error, so it
is no longer the only words.
Screenshots: shots/rr-d1-<viewport>-<start>-empty.jpg and shots/rr-d1-<viewport>-button-at-bottom-size.jpg.

## D2: fixed (recheck-results.json `d2`, all 8 viewports)
- After an empty submit, name, email, service, timeline and project_size each have aria-invalid=true. Each has
  aria-describedby pointing at its own error line (r-name-err, r-email-err, r-service-err, r-timeline-err, r-size-err),
  with its own visible MISSING text. "when" is not flagged.
- Fixing name clears its line and describedby, and the button message moves to "Please add your email so we can reply."
- A bad email shows the incomplete-email text on both the email line and the button message.
- Fixing email while the selects are empty moves the button message to "Please choose what you need help with.", then
  timeline, then size, then empty once all are valid. No error line is left shown.
- 0 console and CSP errors.

Nits (not blocking):
- (a) Typing "kyle@" into an email field already flagged as empty keeps the text "Please add your email so we can
  reply." until the next submit, because the line is only updated when the field becomes valid (home.js input handler).
  Optional: re-run `mark(el, problem(el))` on input while the field is flagged.
- (b) A hidden, empty `<p id="r-when-err">` is created for the optional field. Harmless.

## D3: fixed (recheck-results.json `d3`, form-resultsm.json `honeypotToCrm`)
- mode crm + `_gotcha=bot`: 0 mode requests, 0 intake requests and 1 Formspree request (body carries `_gotcha=bot`,
  so Formspree drops it).
- mode formspree + `_gotcha`: also 0 CRM requests.
- crm without `_gotcha` still goes mode then intake, with 0 Formspree requests.
- Edge (nit): a `_gotcha` of only spaces is trimmed, treated as human and sent to the CRM. Negligible.

## Regression hunt vs 5cbb917: nothing found
- **Error lines:** one line each (23px, 15px, --signal at 6.2:1 on #000), inside their row, with an 18px gap to the next
  row. No overflow at any viewport.
  Screenshots: shots/rr-d2-<viewport>-all-errors.jpg and refreshed shots/v-*-form-errors.jpg.
- **The "Start your project" pill:** it appears over the "when" row in the iPad element screenshot. That is a capture
  artifact. fab.cjs probed every control at every scroll position on main, previous and new, and none is covered in the
  live viewport.
- **Validation suite (form.cjs v):** good at all 8 viewports. Focus goes to the first bad field, which is not covered;
  no overflow; selects unchanged.
- **Routing (form.cjs r):** all 13 scenarios behave exactly as in round 1. Intake hang falls back at 10.3 s, mode hang
  at 2.8 s. All-fail shows the error, re-enables the button and focuses the message.
- **Combos and panels:** 20/20 combos. Panels at all 8 viewports have focus on the panel, the Calendly href correct,
  0 focusable form controls, no overlap, no overflow, and 0 console or CSP errors.
- **Double submit:** 1 mode, 1 intake and 0 Formspree requests for taps, clicks and Enters.
- **No-JS:** unchanged. Native required blocks empty fields, and the POST body includes
  service/timeline/project_size. No field-err elements are present without JS.
- **Pages:** /, /privacy, /privacy.html, /work and /work/ at 8 viewports (40 loads) all return 200, with 0 overflow,
  0 console errors (besides the /api/concierge 404 env artifact) and 0 CSP violations. site.css?v=20261218q2 returns 200.
  All internal links return 200.
- **/work:** pixel-identical to 5cbb917 at iPhone, iPad and desktop.

## Still open (deliberately not fixed, per coordinator)
- D4: Formspree post has no deadline; re-confirmed, still "Sending..." after 25 s.
- D5 and D6: privacy head and processor wording.
- P1 and P2: border contrast 1.56:1 and small privacy footer targets.

## Outside requests, re-review round
- form, pages and recheck runs: 123 intercepted, 123 answered by stubs, 0 reached the network.
- fab.cjs and workdiff.cjs: 0 outside requests.
- Running total across both rounds: 241 intercepted, all stubbed, none escaped.
- No Calendly, Cloudflare challenge or insights requests; the Calendly link was only read.

## Re-run (round 2)
Start the three servers first: `node server.cjs &`, `node server-prev.cjs &` and `node server-old.cjs &`. Then:
- `TMPDIR=/dev/shm node recheck.cjs` (D1, D2, D3)
- `node form.cjs v|r|c|p|d|m`
- `node pages.cjs`
- `node fab.cjs`
- `OLD_BASE=http://127.0.0.1:4175 node workdiff.cjs`
