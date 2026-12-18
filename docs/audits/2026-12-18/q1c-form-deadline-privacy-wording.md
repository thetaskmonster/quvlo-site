# Independent review: q1c form deadline (ab16ddc on c23e83a)

Reviewer did not build the change. Repo not edited. All devices **emulated in Chromium/Playwright** (touch on phones/tablets, reduced motion for stable layout), not seen on real hardware.

## Verdict
| Group / page | Verdict |
|---|---|
| iPhone (15 Pro portrait/landscape, SE) | PASS |
| iPad (1180x700, 1180x820, 820x1180) | PASS (one Low cosmetic note at 1180x820, F6) |
| Desktop (1440x900, 1920x1080) | PASS |
| Home page form | PASS on all 4 claims as stated, with 2 design gaps in "never twice" (F1 Medium, F2 Low) |
| /work | PASS, full-page screenshots byte-identical old vs new at all 8 viewports |

**Safe to push** as a strict improvement on c23e83a: the old build double-posted in 8 of the 8 "unsure" scenarios below, and the new one in none. Kyle should decide on F1 and F2 before CRM mode is switched on.

## Claims, measured (routing matrix, 1440x900, stubs)
| Scenario | old: mode/intake/fs → result | new: mode/intake/fs → result, time |
|---|---|---|
| crm recorded / duplicate | 1/1/0 panel | 1/1/0 panel |
| crm result:error + fs200 | 1/1/1 panel | 1/1/1 panel |
| crm 500 / 400 / 504-html + fs200 | 1/1/1 panel | 1/1/1 panel |
| crm network fail | **1/1/1 panel (twice)** | 1/1/0 unsure |
| crm hang >10 s | **1/1/1 at 10.1 s (twice)** | 1/1/0 unsure at 10.0 s |
| crm slow 2xx at 11 s | **1/1/1 (twice)** | 1/1/0 unsure at 10.0 s |
| crm 2xx non-JSON / unknown JSON / empty / 204 | **1/1/1 (twice)** | 1/1/0 unsure |
| crm error + fs500 | error | 1/1/1 "That didn’t send" |
| crm 500 at 9.5 s + fs hang | error at 29.5 s (stub ended) | 1/1/1 unsure at 24.6 s |
| fs mode + fs200 / 200 non-JSON | panel | 1/0/1 panel |
| fs mode + fs500 / 422 | error | 1/0/1 "That didn’t send" |
| fs mode + fs network fail | error | 1/0/1 **unsure** (see F3) |
| fs mode + fs hang >15 s | stuck until stub aborted at 25 s | 1/0/1 unsure at 15.0 s |
| mode hang / 500 / netfail / garbage + fs200 | panel | 1/0/1 panel (hang: 2.5 s) |
| honeypot (mode crm) + fs200 / fs hang | 0/0/1 | 0/0/1, intake never sees _gotcha |

Every end state: aria-disabled removed, focus on #reach-msg (error/unsure) or the panel (sent); message stable; field values kept on error/unsure, cleared on sent. Intake + Formspree both posted only when intake said no (non-2xx or result:error). Claims 1-3 verified.

Body stall (node harness running home.js's own `post()` verbatim against 127.0.0.1:8803): intake 200 headers + stalled body → `unsure` at the deadline (1518 ms of 1500); header stall → `unsure` at 1502 ms. Timer cleared in `finally`; abort during `r.json()` is caught. No race found.

Double-submit (new and old identical): mouse x5, Enter x4 on button, Enter x4 in email, touch tap x4 (iPhone emu), requestSubmit x6 same tick, Formspree-slow x5: **one** mode + one post each time.

Validation: empty submit, bad email, then fixed: messages, field-err lines, focus target and aria-invalid identical old vs new at all 8 viewports.

Claim 4 (borders): computed `rgb(42,47,56)` → `rgb(100,107,118)`, 1px both. Contrast 1.41 → **3.52** vs fill #0d1118, 1.56 → **3.91** vs section #000 (pass 3:1). Element boxes (all inputs, selects, button, msg, labels, rows, .close) and document height **identical** old vs new, idle and invalid, at all 8 viewports. Invalid red #e2645a stays distinct by hue (screenshot shots/iphone15-portrait-new-invalid.jpg); luminance ratio red-to-grey fell from 3.97 to 1.59, but the state also has its text line and aria-invalid, so it's not colour-only (WCAG 1.4.1 ok).

Layout of the messages (new, all 8 viewports): no horizontal page overflow, no message overflow, nothing covering it (elementFromPoint at 5 points), focused. Unsure message is 3 lines on iPhone SE/15 portrait, 2 elsewhere. Screenshots: shots/<viewport>-new-{unsure,error,invalid,idle}.jpg (+ old).

Console/CSP: 0 CSP violations, 0 page errors. Console errors are only "Failed to load resource" for the /api/concierge 404 (known artifact) and for the stubs' own 4xx/5xx/ERR_FAILED answers. `node --check` and oxlint: clean. No em dashes added.

## Defects
**F1. Medium. After "unsure" the form invites the duplicate it warns against.**
Steps: mode crm, intake network failure (or hang); wait for "We couldn’t confirm... please don’t send it again"; press "Request a call" again. Evidence: double.cjs, `unsure ... then press again` → mode=2, intake=2 (both netfail and hang). The fields stay filled and the button is live. If the second intake answers non-2xx, Formspree gets it too, so the request can land in both places across retries. Cause: home.js:687-690 and :692 (`btn.removeAttribute('aria-disabled')` runs for unsure too). Fix: on unsure, keep the button inactive (leave aria-disabled, or hide it / swap in a small "email us" panel with a mailto link), or reset the form, so the only next step is the email.

**F2. Low (design). Any non-2xx intake answer counts as "not sent".**
A 500 from the workflow after a CRM write, or a 502/504 from the n8n cloud gateway while the workflow is still running, doesn't prove nothing was recorded, yet it triggers the Formspree post (measured: `crm/504-html + fs200` → intake 1, fs 1). So "never both" holds only if the intake workflow never returns 5xx after writing. Cause: home.js:621 `if (!r.ok) return 'not-sent'`. Fix: treat 5xx (at least 502/503/504) as `unsure`, keeping `not-sent` for 4xx and `result:error`, or confirm the n8n workflow answers errors before any write.

**F3. Low (copy). A Formspree network failure says "It may still reach us, so please don’t send it again."**
`fsmode + fs-netfail` → unsure. A fetch that fails outright (offline, DNS) usually means nothing was sent, so the message is often false and discourages a retry that would be safe. It still points to email, so nothing is lost. home.js:627 (`catch { return 'unsure'; }`). Fix (optional): if `navigator.onLine === false` or the error is a TypeError before any response, say "You seem to be offline. Please try again, or email hello@quvlo.co."

**F4. Low. The worst case is about 27.5 s on "Sending..."** (2.5 s mode + 10 s intake + 15 s Formspree). Measured 24.6 s with intake 500 at 9.5 s and Formspree hanging. It's bounded, so D4 is fixed, but long, with no change in the text. Fix (optional): after ~8 s, update to "Still sending..."; or give Formspree a shorter deadline when the intake has already used most of its time.

**F5. Low. Formspree 2xx with a slow or stalled body waits the full 15 s before showing success**, even though the status already settles it (`confirms` ignores the body). home.js:622/632. Fix: for Formspree, return `sent` on `r.ok` without reading the body (pass a flag to `post`).

**F6. Low (cosmetic). On iPad 1180x820 the "unsure" message ends flush with the viewport bottom** (top 775, bottom 820 of 820). It's readable and not covered (shots/ipad-1180x820-new-unsure.jpg). `focus()` doesn't scroll an element that's already partly visible, and the message grows from 1 line to 2. Kyle's 1180x700 is fine (364-409). Fix: `reachMsg.scrollIntoView({block:'nearest'})` after `tell`, with `scroll-margin-bottom:24px` on `.form-msg`.

**F7. Info.** hello@quvlo.co in both messages is plain text, not a link (`textContent`). Consider a mailto link built with DOM methods (no innerHTML).
**Info (pre-existing).** /work loads `home.js?v=20261104c1` (unchanged; /work has no form, so it doesn't matter).

## Outside requests
Every non-127.0.0.1 request was intercepted by `context.route('**/*')`, registered before navigation, and stubbed or aborted locally: matrix new 58, matrix old 65, double-submit 20 (+ old partial run), devices 72, /work 0. **0 reached the network** (no CRM/n8n, Formspree, Calendly or Cloudflare). The body-stall harness used only 127.0.0.1:8803.

## Re-run
```
cd /home/user/quvlo-site && npm run build && rm -rf /dev/shm/q1c/new && cp -r dist /dev/shm/q1c/new
# old build: git worktree add /dev/shm/q1c/oldsrc c23e83a; ln -s /home/user/quvlo-site/node_modules /dev/shm/q1c/oldsrc/; (cd /dev/shm/q1c/oldsrc && npm run build); cp -r /dev/shm/q1c/oldsrc/dist /dev/shm/q1c/old
S=/tmp/claude-0/-home-user-quvlo-site/be9282bc-e3c3-5a4f-b48a-dded6f772d25/scratchpad/verify-q1c; cd $S
node serve.cjs /dev/shm/q1c/new 8801 & node serve.cjs /dev/shm/q1c/old 8802 &
export TMPDIR=/dev/shm NODE_PATH=$(npm root -g)
node matrix.cjs http://127.0.0.1:8801 new; node matrix.cjs http://127.0.0.1:8802 old
node double.cjs http://127.0.0.1:8801
node bodystall.cjs /dev/shm/q1c/new/assets/home.js
node devices.cjs; node work.cjs
```

---

# Round 2

All devices were again **emulated in Chromium/Playwright**. Nothing in either repo was edited. Round 1's JSON and screenshots were moved to r1/.

## PR A: df51169 (fixes for F1, F2, F3, F5) vs old c23e83a

| Group / page | Verdict |
|---|---|
| iPhone (15 Pro portrait/landscape, SE) | PASS |
| iPad (1180x700, 1180x820, 820x1180) | PASS (F6 unchanged as agreed: 1180x820 "unsure" message bottom 820/820) |
| Desktop (1440x900, 1920x1080) | PASS |
| Home form | PASS on all 4 fixes. One new Low-Medium gap (R2-1) in the inactive state after "unsure" |
| /work | PASS, byte-identical old vs new at all 8 viewports |

**Fixes confirmed (matrix.cjs, now 37 scenarios):**
- **F1:** after "unsure" the button stays `aria-disabled="true"`. Extra requests were 0 for click x3, Enter x3 on the button, Enter in the email field, tap x3 (iPhone emulation) and edit-then-press (after.cjs). double.cjs "press again" now gives 1 mode lookup and 1 intake post, against 2 and 2 in round 1.
- **F2:**
  - Intake 500, 502, 503, 504 (HTML body) and 500 with `{result:error}` all end "unsure" with **fs=0**.
  - Intake 400, 404, 429 and 2xx `result:error` go on to Formspree.
  - Intake 500 at 9.5 s now ends at 9.6 s, where it took 24.6 s before.
- **F3:**
  - Formspree network failure gives "That didn't send", with the button re-enabled.
  - Formspree hang gives "unsure" at 15.1 s, with the button inactive.
  - 4xx from the intake followed by a Formspree network failure also gives "That didn't send".
- **F5:** Formspree 200 with a stalled body is "sent" in 3 ms (bodystall2.cjs runs the commit's own `post`/`toCrm`/`toFormspree`, extracted verbatim). Formspree 201 and non-JSON 200 show the panel.
- **Deadlines:**
  - Intake: a 200 with a stalled body ends "unsure" at 1519 ms (deadline 1500); a 500 with a stalled body ends "unsure" in 5 ms (the body isn't read); a dropped socket ends "unsure".
  - Formspree: a header stall ends "unsure" at the deadline; a dropped socket is "not-sent"; a 500 is "not-sent".
- **Both endpoints posted only on a clear intake refusal:** 4xx (400, 404, 429) or 2xx `result:error`. No other scenario posts to both.
- **Unchanged from round 1:**
  - Honeypot: mode 0, intake 0. Double-submit: 1 request for every input method.
  - Validation identical old vs new at all 8 viewports; element boxes identical; borders 3.52 and 3.91.
  - Messages in view, not covered, no overflow, focused; 0 CSP errors and 0 page errors.
  - `node --check` and oxlint clean.
- **Code read:**
  - `post` returns late, dropped or `{status, body}`. The deadline is cleared in `finally`.
  - A body-read failure after an abort is "late"; a body that can't be read without an abort gives body null, which `toCrm` treats as "unsure".
  - No race found.

**R2-1. Low-Medium (new). After "unsure", the inactive button looks live, and editing the form can erase the guidance.**
- What a press does: after "unsure" the button keeps its full colour (`rgb(246,200,142)`), `cursor:pointer` and opacity 1. A press does nothing and gives no feedback (focus stays on the button).
- Steps: intake network failure, wait for "unsure", clear Name, press "Request a call", type the name back, press again.
- Evidence (after.cjs):
  - After clearing and pressing, the message changes to "Please add your name.".
  - After refilling, the message is "" (empty).
  - The final press sends 0 requests and shows nothing.
  - The person is left with a dead-looking-live button and no mention of email.
- Cause:
  - home.js:681 validates before the aria-disabled guard at home.js:683.
  - home.js:674 clears the message when the field is fixed.
  - site.css has no `[aria-disabled="true"]` style.
- Fix (any one of):
  - Remember the unsure state, and at the top of the submit handler re-show the unsure message and focus it instead of validating.
  - Add `.reach button[aria-disabled="true"]{opacity:.55;cursor:not-allowed}`.
  - Swap the button for a mailto link once the outcome is unsure.

**R2-2. Low. home.js changed again but its cache key is still `?v=20261218q3`** (index.html:359). With `/assets/*` at max-age=3600, a browser that loaded ab16ddc from a preview could keep the old logic for up to an hour. This only matters if ab16ddc was ever deployed (it isn't on origin/main). Fix: bump to q4.

Still open as agreed: F4 (worst case now 2.5 s + 10 s + 15 s only on an intake 4xx followed by a Formspree hang; measured 24.6 s), F6, F7.

Outside requests: matrix 80, after.cjs 16, double.cjs 16, devices 72, /work 0. All stubbed or aborted locally. **0 escaped.**

## PR B: 6bf166b (privacy wording, not to be merged)

Built in /home/user/quvlo-privacy with a temporary node_modules symlink (removed afterwards; `git status` clean). Output in /dev/shm/q1c/privB, served on 8804 with the real `/*` headers.

**Verdict: PASS on iPhone, iPad and Desktop.** Two Low accuracy notes and two informational ones are below.
- /privacy and /privacy.html both return 200 and render identically at all 8 viewports.
- One H1; no horizontal overflow and no element wider than the viewport.
- 0 em or en dashes, 0 console errors, 0 CSP violations.
- Title "Privacy Policy for Quvlo"; canonical https://quvlo.co/privacy; description equals og:description. The description is unique across all 5 HTML pages.
- Links: #main (target exists), / 200, /terms 200, mailto:hello@quvlo.co (not fetched).
- Old vs new:
  - The build output differs only in privacy.html, and the source diff is exactly 4 lines (meta description, og:description, the collected-fields sentence, the sharing paragraph).
  - In the render, only those 2 paragraphs change height (+25.56 px and +51.13 px at 1440).
  - Everything after them moves down by that amount, with no other height or text change (privshift.cjs).
  - The pixel differences below the paragraphs come only from text re-rasterised after a fractional shift.
- Screenshots: shots/privacy-<viewport>-new.jpg.

**Accuracy against index.html and home.js:**
- The fields listed now match the form: name, email, service ("what you need help with"), timeline, project_size ("rough size") and when ("preferred call time"). Correct.
- "Call requests ... may be handled by n8n ... which adds them to our customer records" is consistent with the code. Requests go to capturethisvibe.app.n8n.cloud/webhook/crm-form-intake only when the switch says crm; "may" is right.
- **B1. Low.** "and any details you include": the form has no free-text details field (call time is the only free text). What does ride along is the hidden `brief` field: the AI assistant's summary (home.js:738), sent to n8n or Formspree with the call request. The second sentence mentions the summary, but not that it goes with the call request. Suggest: "...your preferred call time and, if you used the AI assistant, the summary it prepared."
- **B2. Low.** Every real submission first sends a GET to n8n (crm-form-mode), even when the request then goes to Formspree. It carries no form data, but n8n sees the visitor's IP address, user agent and origin. The wording "Call requests ... may be handled by n8n" doesn't cover that lookup. It's minor; optional wording: "Our website also checks with n8n where to send each request."
- **B3. Info, needs Kyle.** The n8n workspace is `capturethisvibe` (capturethisvibe.app.n8n.cloud). If that account belongs to a different business or entity than Quvlo, the policy should say who it is. I can't verify this from the code.
- **B4. Info.** n8n is named but Formspree is not, although Formspree receives the full request in formspree mode and on a refused intake. It's covered only by "form-processing providers". Consider naming both, or neither, for consistency.

Outside requests for PR B: 0 (all aborted locally; the page makes none).

## Re-run (round 2)
```
cd /home/user/quvlo-site && npm run build && rm -rf /dev/shm/q1c/new && cp -r dist /dev/shm/q1c/new
cd /home/user/quvlo-privacy && ln -s /home/user/quvlo-site/node_modules node_modules && npx vite build --outDir /dev/shm/q1c/privB --emptyOutDir; rm node_modules
S=/tmp/claude-0/-home-user-quvlo-site/be9282bc-e3c3-5a4f-b48a-dded6f772d25/scratchpad/verify-q1c; cd $S; export TMPDIR=/dev/shm NODE_PATH=$(npm root -g)
node serve.cjs /dev/shm/q1c/new 8801 & node serve.cjs /dev/shm/q1c/old 8802 & node serve.cjs /dev/shm/q1c/privB 8804 &
node matrix.cjs http://127.0.0.1:8801 new; node double.cjs http://127.0.0.1:8801; node after.cjs http://127.0.0.1:8801
node bodystall2.cjs /dev/shm/q1c/new/assets/home.js; node devices.cjs; node work.cjs
node privacy.cjs; node privshift.cjs
```

---

# Round 3

All devices were again **emulated in Chromium/Playwright**. Nothing in either repo was edited (`git status` clean in both). Round 2's JSON was moved to r2/.

## PR A: 4080333 vs old c23e83a
| Group / page | Verdict |
|---|---|
| iPhone (15 Pro portrait/landscape, SE) | PASS |
| iPad (1180x700, 1180x820, 820x1180) | PASS (F6 still as agreed: at 1180x820 the "unsure" message ends at 820/820) |
| Desktop (1440x900, 1920x1080) | PASS |
| Home form | PASS: R2-1 and R2-2 fixed, no regressions found |
| /work | PASS, byte-identical old vs new at all 8 viewports (now loads site.css q4) |

**R2-1 fixed (after.cjs, states.cjs):**
- After "unsure", 0 extra requests for click x3, Enter x3, Enter in a field, tap x3 (iPhone emulation) and edit-then-press.
- Every press restores the full unsure message and moves focus to #reach-msg.
- Clear Name, press, refill, press: the message stays the unsure text throughout. No validation runs and no field is marked.
- After a reload the form sends again, as expected for a new page.
- Button states:

| State | opacity | cursor | aria-disabled |
|---|---|---|---|
| Idle | 1 | pointer | none |
| Sending | 0.6 | default | true |
| Unsure | 0.6 | default | true (hover too) |
| Error | 1 | pointer | removed |

- The dimmed label is still legible: 4.71:1 against the dimmed fill, and the fill is 5.08:1 against the section. Inactive controls are exempt from the contrast rule anyway. Screenshot: shots/iphoneSE-new-unsure.jpg.

**R2-2 fixed.** index.html now loads home.js and site.css with `?v=20261218q4`, and /work loads site.css q4.

**Quick routing matrix (25 scenarios) is unchanged from round 2.**
- Both endpoints are posted only on intake 400, 429 or `result:error`.
- 5xx, network failure, hang, slow 2xx and non-JSON 2xx all end "unsure" with no Formspree post.
- Formspree network failure or 500 gives "That didn't send"; a Formspree hang ends "unsure" at 15 s.
- Honeypot: mode 0, intake 0.

**Unchanged from round 2:**
- Double-submit sends 1 request for every input method.
- Element boxes and page heights are identical old vs new, idle and invalid, at all 8 viewports, and validation is identical.
- Messages are in view, not covered, not overflowing, and focused.
- 0 CSP errors and 0 page errors; `node --check` and oxlint are clean.

Still open as agreed: F4, F6, F7.

Outside requests, all stubbed or aborted locally: states 4, after 16, double 16, matrix 55, devices 72, /work 0. **0 escaped.**

## PR B: b961845
**Verdict: PASS on iPhone, iPad and Desktop.**
- /privacy and /privacy.html both return 200 and render identically at all 8 viewports.
- One H1, no overflow, 0 em or en dashes, 0 console errors, 0 CSP errors.
- The build differs from c23e83a only in privacy.html, and only in the same 4 lines. Title, canonical, description and links are unchanged from round 2.
- In the render, only the two edited paragraphs change height; everything else just moves down (privshift.cjs).
- 0 outside requests.

**Accuracy:**
- B1 is fixed. "...the rough size of the project and your preferred call time, along with the AI assistant’s summary if you used it" matches the form and the hidden `brief` field (home.js:738).
- B4 is fixed: Formspree is now named.
- **B5. Low (new wording).** "Call requests ... are handled either by n8n ... or by Formspree" isn't quite true in one case. When the intake clearly refuses a request (4xx or `result:error`), n8n has received it and then Formspree receives it too (measured: intake 1, Formspree 1). Suggest "by n8n, ..., by Formspree, ..., or by both".
- **B2. Low, still open.** Every real submission first sends a GET to n8n to ask where to send the request, even when the request ends at Formspree. No form data is sent, but n8n sees the visitor's IP address and browser. This round's wording doesn't mention it.
- **B3. Still needs Kyle.** The n8n workspace is called `capturethisvibe`. If it belongs to a different entity than Quvlo, the policy should say so.
- **Info.** The summary is filled in only if the assistant actually prepared one, so "if you used it" is slightly broad. That's harmless.

## Re-run (round 3)
Same as round 2, plus `node states.cjs http://127.0.0.1:8801`. For the quick matrix:
```
ONLY='recorded|duplicate|error-json \+ fs200|crm/400|crm/429|crm/50|crm/netfail|hang>10s|slow-2xx|2xx-nonjson|4xx \+ fs|fsmode \+ fs(200|500|-netfail|-hang)|mode-hang|honeypot\(' node matrix.cjs http://127.0.0.1:8801 new
```
