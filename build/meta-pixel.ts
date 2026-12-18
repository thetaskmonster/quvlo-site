// The Meta pixel switch. Off unless VITE_META_PIXEL_ENABLED is exactly "true".
//
// Off (the default): this plugin does nothing. pixel/ is outside public/, so nothing from it is copied,
// and the built site is the same as it was before this switch existed.
//
// On: VITE_META_PIXEL_ID must be set (digits only) or the build stops. The plugin then
//   1. emits pixel/meta-pixel.js as /assets/consent.js with the ID filled in, and adds it to every page
//      except the 404 page (the script shows the consent notice; Meta's code loads only after "Allow");
//   2. swaps in the privacy wording that names the pixel (PRIVACY_SWAPS below);
//   3. adds Meta's two hosts to the Content-Security-Policy in dist/_headers, so the browser lets the
//      pixel load and report once it is allowed.
// Every swap must find its exact anchor text, or the build stops, so a later edit to the privacy page
// or the headers can't leave the on-build half switched.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

const SCRIPT_PATH = 'assets/consent.js'

// The privacy page, switch on. Public copy: Kyle reviews it before the switch is flipped.
const PRIVACY_SWAPS: Array<[string, string]> = [
  [
    '<p>We do not use advertising or tracking cookies.</p>',
    '<p>If you allow it, our website loads the Meta Pixel, which sets advertising cookies. See &ldquo;Advertising cookies (Meta Pixel)&rdquo; below.</p>',
  ],
  [
    '<p>We do not sell or rent your information or share it for anyone else&rsquo;s marketing.</p>',
    '<p>We do not sell or rent your information. If you allow the Meta Pixel, Meta receives the browsing information described above.</p>',
  ],
  [
    '      <section>\n        <h2>How we use your information</h2>',
    `      <section id="advertising">
        <h2>Advertising cookies (Meta Pixel)</h2>
        <p>The first time you visit, our website asks whether we may use the Meta Pixel, an advertising tool from Meta Platforms, Inc. It loads only if you choose Allow. If you choose No thanks, or your browser sends a Global Privacy Control signal, it does not load at all.</p>
        <p>If you allow it, the pixel sets Meta&rsquo;s advertising cookies, such as _fbp, and _fbc if you came to us from a link on Facebook or Instagram. It sends Meta the page you view, your browser and device type, your IP address, and a signal when a call request is sent. Our website does not pass your name, email or form answers to the pixel, and we keep Meta&rsquo;s setting that would read them from our forms switched off. We use this to see whether our ads on Facebook and Instagram bring people to our website. Meta may connect this information to a Meta account you have and uses it under its own <a href="https://www.facebook.com/privacy/policy/" rel="noopener">privacy policy</a>. You can control how Meta uses it for ads in your <a href="https://www.facebook.com/adpreferences" rel="noopener">Meta ad settings</a>.</p>
        <p>Some US state privacy laws treat advertising cookies like these as sharing your information for targeted advertising. Choosing No thanks, or sending a Global Privacy Control signal, opts you out.</p>
        <p>Your choice is kept in your browser.</p>
        <p id="consent-change" hidden>You can change it at any time: <button type="button" id="consent-reset">Change your cookie choice</button></p>
      </section>
      <section>
        <h2>How we use your information</h2>`,
  ],
  [
    // Meta is not a service provider, so "only with service providers" would no longer be true.
    '<p>We share information only with service providers that help us run our business,',
    '<p>We share information with service providers that help us run our business,',
  ],
  [
    // Meta gets its own line in the sharing section, after the service providers paragraph.
    'or by both. We may also disclose information when the law requires it.</p>',
    'or by both. We may also disclose information when the law requires it.</p>\n        <p id="advertising-partners"><strong>Advertising partners.</strong> Meta, only if you choose Allow. Meta then receives the browsing information described under &ldquo;Advertising cookies (Meta Pixel)&rdquo; and uses it under its own privacy policy.</p>',
  ],
  [
    // Vite minifies the page's inline CSS before this runs, so the button's style is added at the tag's end.
    '</style>',
    '#consent-reset{min-height:44px;padding:0 16px;margin-top:6px;border-radius:10px;border:1px solid var(--champagne);background:transparent;color:var(--champagne);font:500 15px/1 var(--sans);cursor:pointer}' +
      '#consent-reset:focus-visible{outline:2px solid var(--champagne);outline-offset:3px}</style>',
  ],
]

// CSP additions, switch on. fbevents.js comes from connect.facebook.net; events go to www.facebook.com.
const CSP_SWAPS: Array<[string, string]> = [
  ['img-src \'self\' data:;', 'img-src \'self\' data: https://www.facebook.com;'],
  ['script-src \'self\' ', 'script-src \'self\' https://connect.facebook.net '],
  ['connect-src \'self\' ', 'connect-src \'self\' https://www.facebook.com https://connect.facebook.net '],
]

const swapAll = (text: string, swaps: Array<[string, string]>, where: string): string =>
  swaps.reduce((out, [from, to]) => {
    if (out.split(from).length !== 2) throw new Error(`meta-pixel: expected exactly one match in ${where} for: ${from.slice(0, 80)}`)
    return out.replace(from, () => to)
  }, text)

export function metaPixel(env: Record<string, string | undefined>): Plugin | null {
  if (env.VITE_META_PIXEL_ENABLED !== 'true') return null
  const id = (env.VITE_META_PIXEL_ID || '').trim()
  if (!/^\d{10,20}$/.test(id)) {
    throw new Error('meta-pixel: VITE_META_PIXEL_ENABLED is true but VITE_META_PIXEL_ID is missing or not all digits')
  }
  let outDir = 'dist'
  return {
    name: 'quvlo-meta-pixel',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    generateBundle() {
      const src = readFileSync(resolve(import.meta.dirname, '../pixel/meta-pixel.js'), 'utf8')
      if (!src.includes('__PIXEL_ID__')) throw new Error('meta-pixel: ID placeholder missing from pixel/meta-pixel.js')
      this.emitFile({ type: 'asset', fileName: SCRIPT_PATH, source: src.replaceAll('__PIXEL_ID__', id) })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const page = ctx.path.replace(/^\//, '')
        if (page === '404.html') return html
        const out = page === 'privacy.html' ? swapAll(html, PRIVACY_SWAPS, page) : html
        return { html: out, tags: [{ tag: 'script', attrs: { src: `/${SCRIPT_PATH}`, defer: true }, injectTo: 'body' }] }
      },
    },
    closeBundle() {
      const file = resolve(outDir, '_headers')
      writeFileSync(file, swapAll(readFileSync(file, 'utf8'), CSP_SWAPS, '_headers'))
    },
  }
}
