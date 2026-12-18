// Runtime check of the Meta pixel's consent gate (pixel/README.md), in a real browser.
// Usage: build first (tools/pixel-check.sh on|off), then: node tools/pixel-consent-smoke.mjs on|off
// Needs Playwright with Chromium (not a dependency of this repo). Every request to a Meta host is recorded;
// fbevents.js is answered with a local stand-in that reports to www.facebook.com/tr the way Meta's does, and every
// other Meta request is blocked. The form's two endpoints are answered locally, so nothing leaves the machine.
// Pages are served with the Content-Security-Policy from the build's own dist/_headers, so a CSP that would block
// the pixel after Allow (or let it run before) shows up here.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright') // CommonJS require finds the machine's installed copy

const mode = process.argv[2]
if (!['on', 'off'].includes(mode)) { console.error('usage: node tools/pixel-consent-smoke.mjs on|off'); process.exit(2) }
const DIST = new URL('../dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }
const CSP = (await readFile(join(DIST, '_headers'), 'utf8')).match(/^\/\*\n(?:  .*\n)*?  Content-Security-Policy: (.*)$/m)[1]
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (p.endsWith('/')) p += 'index.html'
  else if (!extname(p)) p += '.html'
  try { const b = await readFile(join(DIST, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', ...(extname(p) === '.html' ? { 'content-security-policy': CSP } : {}) }); res.end(b) }
  catch { res.writeHead(404); res.end() }
}).listen(0)
const base = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()
let fails = 0
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++ }

// A stand-in for fbevents.js: reports by image, as Meta's does, and leaves fbq's queue alone so the test can read it.
const STAND_IN = "new Image().src = 'https://www.facebook.com/tr/?id=standin&ev=PageView';"
async function session({ gpc = false, viewport = { width: 1280, height: 800 }, formspree = 200, crm = 'formspree', intake = 200 } = {}) {
  const ctx = await browser.newContext({ viewport })
  if (gpc) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }))
  await ctx.addInitScript(() => document.addEventListener('securitypolicyviolation', e => (window.__csp = window.__csp || []).push(e.effectiveDirective + ' ' + e.blockedURI)))
  const meta = []
  await ctx.route(/facebook\.(net|com)/, r => {
    const u = r.request().url(); meta.push(u)
    if (u === 'https://connect.facebook.net/en_US/fbevents.js') r.fulfill({ status: 200, contentType: 'text/javascript', body: STAND_IN }); else r.abort()
  })
  await ctx.route(/crm-form-mode/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mode: crm }) }))
  await ctx.route(/crm-form-intake/, r => r.fulfill({ status: intake, contentType: 'application/json', body: '{"result":"recorded"}' }))
  await ctx.route(/formspree\.io/, r => r.fulfill({ status: formspree, contentType: 'application/json', body: '{"ok":true}' }))
  const page = await ctx.newPage()
  return { ctx, page, meta }
}
const notice = page => page.locator('[role="region"][aria-label="Cookie choice"]')
const queue = page => page.evaluate(() => (window.fbq && window.fbq.queue ? window.fbq.queue.map(a => Array.from(a).slice(0, 2).join(' ')) : null))
const csp = page => page.evaluate(() => window.__csp || [])
// Sends the form and waits for any end state: a next-step panel, or the message by the button settling.
async function sendForm(page, expectSent = true) {
  await page.fill('#r-name', 'Smoke Test'); await page.fill('#r-email', 'smoke@example.com')
  await page.selectOption('#r-service', 'consulting'); await page.selectOption('#r-timeline', 'asap'); await page.selectOption('#r-size', 'medium')
  await page.locator('#reach button[type="submit"], #reach button').first().click()
  if (expectSent) await page.waitForFunction(() => !document.getElementById('reach-book').hidden || !document.getElementById('reach-help').hidden, null, { timeout: 10000 })
  else await page.waitForFunction(() => { const t = document.getElementById('reach-msg').textContent; return t && t !== 'Sending...' }, null, { timeout: 20000 })
  await page.waitForTimeout(200)
}

{ // 1. First visit, no choice yet
  const { ctx, page, meta } = await session()
  await page.goto(base + '/'); await page.waitForTimeout(800)
  check(await notice(page).count() === (mode === 'on' ? 1 : 0), `first visit: notice ${mode === 'on' ? 'shown' : 'absent'}`)
  check(meta.length === 0, `first visit: 0 requests to Meta (got ${meta.length})`)
  check(await page.evaluate(() => typeof window.fbq) === 'undefined', 'first visit: window.fbq undefined')
  await sendForm(page)
  check(meta.length === 0 && await page.evaluate(() => typeof window.fbq) === 'undefined', 'form sent without a choice: still nothing from Meta, no fbq')
  await ctx.close()
}
if (mode === 'on') {
  { // 2. No thanks
    const { ctx, page, meta } = await session()
    await page.goto(base + '/'); await notice(page).getByRole('button', { name: 'No thanks' }).click()
    await page.reload(); await page.waitForTimeout(800)
    check(await notice(page).count() === 0, 'No thanks: notice gone after reload')
    await sendForm(page)
    check(meta.length === 0 && await page.evaluate(() => typeof window.fbq) === 'undefined', `No thanks + form sent: 0 Meta requests (got ${meta.length}), no fbq`)
    await ctx.close()
  }
  { // 3. Allow
    const { ctx, page, meta } = await session()
    await page.goto(base + '/'); await page.waitForTimeout(500)
    check(meta.length === 0, 'Allow: nothing before the click')
    await notice(page).getByRole('button', { name: 'Allow' }).click(); await page.waitForTimeout(500)
    check(meta.some(u => u === 'https://connect.facebook.net/en_US/fbevents.js'), `Allow: fbevents.js requested (${meta.join(', ')})`)
    const q1 = await queue(page)
    console.log('     queue after Allow:', JSON.stringify(q1))
    check(JSON.stringify(q1) === JSON.stringify(['set autoConfig', 'init 000000000000000', 'track PageView']), 'Allow: autoConfig off, init, PageView, nothing else')
    check(meta.some(u => u.startsWith('https://www.facebook.com/tr/')), 'Allow: the stand-in ran and its report to www.facebook.com/tr left the page')
    const v = await csp(page); check(v.length === 0, `Allow: 0 CSP violations under the build's own _headers (${v.join('; ')})`)
    await sendForm(page)
    const q2 = await queue(page)
    console.log('     queue after form sent:', JSON.stringify(q2))
    check(q2.filter(x => x === 'track Lead').length === 1 && q2.length === 4, 'form sent: exactly one Lead added')
    await page.goto(base + '/privacy'); await page.waitForTimeout(500)
    check(await notice(page).count() === 0 && meta.filter(u => u.endsWith('fbevents.js')).length === 2, 'stored Allow: privacy page loads the pixel, no notice')
    const reset = page.locator('#consent-reset')
    check(await reset.isVisible(), 'privacy: "Change your cookie choice" button visible')
    await reset.click(); check(await notice(page).count() === 1, 'privacy: button shows the notice again')
    await notice(page).getByRole('button', { name: 'No thanks' }).click()
    const q3 = await queue(page)
    check(q3[q3.length - 1] === 'consent revoke', 'changed to No thanks: consent revoke sent to the loaded pixel')
    await ctx.close()
  }
  for (const [label, opts] of [['Formspree refuses (500)', { formspree: 500 }], ['CRM intake unsure (503)', { crm: 'crm', intake: 503 }]]) { // 3b. failed and unsure sends
    const { ctx, page } = await session(opts)
    await page.goto(base + '/'); await notice(page).getByRole('button', { name: 'Allow' }).click(); await page.waitForTimeout(300)
    await sendForm(page, false)
    const q = await queue(page)
    check(!q.includes('track Lead'), `Allow + ${label}: no Lead (${JSON.stringify(q)})`)
    await ctx.close()
  }
  { // 3c. Keyboard at phone width: the notice comes right after the skip link, and nothing focused hides behind it
    const { ctx, page } = await session({ viewport: { width: 375, height: 812 } })
    await page.goto(base + '/'); await page.waitForTimeout(800)
    let reachedAt = -1, hidden = []
    for (let i = 1; i <= 200; i++) {
      await page.keyboard.press('Tab')
      const r = await page.evaluate(() => {
        const a = document.activeElement, n = document.querySelector('[aria-label="Cookie choice"]')
        if (!a || a === document.body) return null
        const inNotice = n && n.contains(a), ar = a.getBoundingClientRect(), nr = n ? n.getBoundingClientRect() : null
        const covered = nr && !inNotice && ar.height > 0 && ar.top >= nr.top - 1 && ar.bottom <= nr.bottom + 1
        return { inNotice, covered, what: (a.id || a.textContent || a.tagName).trim().slice(0, 40), label: a.textContent.trim() }
      })
      if (!r) continue
      if (r.inNotice && r.label === 'Allow' && reachedAt < 0) reachedAt = i
      if (r.covered) hidden.push(r.what)
    }
    check(reachedAt > 0 && reachedAt <= 4, `375px keyboard: Allow reached at Tab ${reachedAt}`)
    check(hidden.length === 0, `375px keyboard: 0 focused elements fully behind the notice (${hidden.join(', ')})`)
    await ctx.close()
  }
  { // 4. Global Privacy Control
    const { ctx, page, meta } = await session({ gpc: true })
    await page.goto(base + '/'); await page.waitForTimeout(800)
    check(await notice(page).count() === 0 && meta.length === 0, 'GPC: no notice, 0 Meta requests')
    await page.goto(base + '/privacy'); await page.waitForTimeout(300)
    check(!(await page.locator('#consent-change').isVisible()), 'GPC: the change-choice line stays hidden, no dangling sentence')
    await ctx.close()
  }
  { // 5. 404 page never loads it
    const { ctx, page, meta } = await session()
    await page.goto(base + '/404'); await page.waitForTimeout(500)
    check(await notice(page).count() === 0 && meta.length === 0, '404 page: no notice, nothing from Meta')
    await ctx.close()
  }
}
await browser.close(); server.close()
console.log(fails ? `PIXEL CONSENT SMOKE (${mode}): FAIL (${fails})` : `PIXEL CONSENT SMOKE (${mode}): PASS`)
process.exit(fails ? 1 : 0)
