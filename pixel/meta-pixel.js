/* Meta pixel with a consent notice. Built into the site ONLY when VITE_META_PIXEL_ENABLED=true
   (see pixel/README.md and build/meta-pixel.ts). With the switch off this file is never emitted.

   Order of events:
   1. No choice stored, and no Global Privacy Control signal: show the notice. Nothing loads from Meta.
   2. Allow: load Meta's script, send PageView. A call request that is confirmed sent (the form swaps
      to its next-step panel) sends one Lead. Nothing else is tracked.
   3. No thanks, or a GPC signal: Meta's script is never requested.
   The choice is kept in this browser only. The privacy page's "Change your cookie choice" button
   clears it and shows the notice again. __PIXEL_ID__ is replaced at build time. */
(() => {
  'use strict';
  const PIXEL_ID = '__PIXEL_ID__';
  const KEY = 'quvlo-ad-consent'; // 'granted' | 'denied'
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const save = v => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* storage blocked: the choice lasts this page only */ } };
  const gpc = navigator.globalPrivacyControl === true;

  let loaded = false, granted = false;
  const load = () => {
    granted = true;
    if (loaded) { window.fbq('consent', 'grant'); return; }
    loaded = true;
    // Meta's standard base code, written out as a function instead of an inline <script>.
    const n = window.fbq = function () { if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.append(s);
    // No automatic events (button clicks, page metadata): only the two events below are sent.
    window.fbq('set', 'autoConfig', false, PIXEL_ID);
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  };
  const revoke = () => { granted = false; if (loaded) window.fbq('consent', 'revoke'); };

  // Lead: fires once, when the call form shows its "sent" panel (only shown after a confirmed send).
  const watchLead = () => {
    const panels = ['reach-book', 'reach-help'].map(id => document.getElementById(id)).filter(Boolean);
    if (!panels.length) return;
    let sent = false;
    const obs = new MutationObserver(() => {
      if (sent || !panels.some(p => !p.hidden)) return;
      sent = true; obs.disconnect();
      if (granted) window.fbq('track', 'Lead');
    });
    panels.forEach(p => obs.observe(p, { attributes: true, attributeFilter: ['hidden'] }));
  };

  let notice = null;
  const close = () => {
    if (!notice) return;
    notice.remove(); notice = null;
    document.documentElement.style.scrollPaddingBottom = ''; document.body.style.paddingBottom = '';
  };
  const choose = v => { save(v); close(); if (v === 'granted') load(); else revoke(); };
  const show = () => {
    if (notice) return;
    notice = document.createElement('div');
    notice.setAttribute('role', 'region');
    notice.setAttribute('aria-label', 'Cookie choice');
    notice.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:560px;margin:0 auto;' +
      'padding:18px 20px;border-radius:14px;background:#0b0f19;border:1px solid rgba(184,200,224,.22);' +
      'color:#c3ccd9;font:500 15px/1.5 Author,system-ui,-apple-system,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)';
    const p = document.createElement('p');
    p.style.margin = '0';
    p.append('May we use advertising cookies from Meta to see whether our ads bring people here? They only load if you allow them. ');
    const more = document.createElement('a');
    more.href = '/privacy#advertising'; more.textContent = 'Details';
    more.style.color = '#e6d2a8';
    p.append(more);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;margin-top:14px';
    const btn = (label, v) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'min-height:44px;padding:0 18px;border-radius:10px;cursor:pointer;font:500 15px/1 Author,system-ui,sans-serif;' +
        'background:transparent;color:#f2f5fa;border:1px solid #e6d2a8';
      b.addEventListener('click', () => choose(v));
      return b;
    };
    // Equal weight: the two buttons are styled the same, so refusing is as easy to see as allowing.
    row.append(btn('Allow', 'granted'), btn('No thanks', 'denied'));
    notice.append(p, row);
    // Early in the tab order (right after the skip link), not after the whole page.
    const skip = document.querySelector('body > .skip');
    if (skip) skip.after(notice); else document.body.prepend(notice);
    // While the notice is up, keep focused elements from scrolling in behind it (WCAG 2.4.11).
    const h = notice.offsetHeight + 32;
    document.documentElement.style.scrollPaddingBottom = h + 'px';
    document.body.style.paddingBottom = h + 'px';
  };

  const start = () => {
    // A browser sending Global Privacy Control never sees the notice and never loads the pixel.
    if (gpc) return;
    watchLead();
    const reset = document.getElementById('consent-reset'), row = document.getElementById('consent-change');
    if (row) row.hidden = false;
    if (reset) { reset.addEventListener('click', () => { save(null); revoke(); show(); }); }
    const c = read();
    if (c === 'granted') load();
    else if (!c) show();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
