#!/usr/bin/env bash
# The Meta pixel switch check (pixel/README.md). Builds the site and reads dist/.
#   tools/pixel-check.sh off   build with the switch off; FAIL if any Meta reference is in the output
#   tools/pixel-check.sh on    build with the switch on and a dummy ID; FAIL unless the consent script,
#                              the privacy wording and the CSP hosts are all there
# Text files are searched for facebook, fbq and fbevents (any case). Images and fonts are searched for
# facebook and fbevents only: three letters like "fbq" turn up by chance in compressed image bytes
# (42 .webp files on main before this switch existed), so they would say nothing.
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-}"
fail=0

case "$mode" in
  off)
    VITE_META_PIXEL_ENABLED=false VITE_META_PIXEL_ID= npx vite build --logLevel error
    echo "== off build: text files, facebook|fbq|fbevents (any case) =="
    hits=$(grep -rIniE 'facebook|fbq|fbevents' dist || true)
    if [ -n "$hits" ]; then echo "$hits" | head -20; fail=1; else echo "0 hits"; fi
    echo "== off build: every file incl. binary, facebook|fbevents (any case) =="
    bin=$(grep -rlaiE 'facebook|fbevents' dist || true)
    if [ -n "$bin" ]; then echo "$bin"; fail=1; else echo "0 hits"; fi
    echo "== off build: no consent script, no consent button =="
    if [ -e dist/assets/consent.js ] || grep -rIlE 'consent\.js|consent-reset|consent-change|id="advertising"' dist >/dev/null; then
      echo "consent script or markup present"; fail=1; else echo "absent"; fi
    ;;
  on)
    VITE_META_PIXEL_ENABLED=true VITE_META_PIXEL_ID=000000000000000 npx vite build --logLevel error
    need() { if grep -qF -- "$2" "$1"; then echo "ok   $1: $2"; else echo "MISSING $1: $2"; fail=1; fi; }
    need dist/assets/consent.js "fbq('init', PIXEL_ID)"
    need dist/assets/consent.js "const PIXEL_ID = '000000000000000'"
    need dist/assets/consent.js "https://connect.facebook.net/en_US/fbevents.js"
    need dist/index.html '<script src="/assets/consent.js" defer></script>'
    need dist/privacy.html '<script src="/assets/consent.js" defer></script>'
    need dist/terms.html '<script src="/assets/consent.js" defer></script>'
    need dist/privacy.html 'id="advertising"'
    need dist/privacy.html 'id="consent-reset"'
    need dist/privacy.html '<strong>Advertising partners.</strong> Meta, only if you choose Allow.'
    need dist/privacy.html 'your IP address, and a signal when a call request is sent'
    need dist/privacy.html 'href="https://www.facebook.com/adpreferences"'
    need dist/privacy.html 'Choosing No thanks, or sending a Global Privacy Control signal, opts you out.'
    need dist/privacy.html 'such as _fbp, and _fbc if you came to us from a link on Facebook or Instagram'
    need dist/assets/consent.js "btn('No thanks', 'denied')"
    # Meta is not filed under service providers, and the pixel wording no longer says "network address".
    if grep -qF 'only with service providers' dist/privacy.html; then echo "sharing paragraph still says only service providers"; fail=1; fi
    if grep -qF 'Meta is not one of these providers' dist/privacy.html; then echo "Meta still filed in the service providers paragraph"; fail=1; fi
    if grep -qF 'your network address, and a signal' dist/privacy.html; then echo "pixel wording still says network address"; fail=1; fi
    need dist/_headers "script-src 'self' https://connect.facebook.net"
    need dist/_headers "connect-src 'self' https://www.facebook.com https://connect.facebook.net"
    need dist/_headers "img-src 'self' data: https://www.facebook.com"
    if grep -qF consent.js dist/404.html; then echo "404 page should not load it"; fail=1; fi
    echo "== Meta's script URL appears only inside load(), which only choose('granted') or a stored 'granted' calls =="
    grep -nE "fbevents|const load|load\(\)" dist/assets/consent.js
    ;;
  *) echo "usage: $0 off|on" >&2; exit 2 ;;
esac

if [ "$fail" -ne 0 ]; then echo "PIXEL CHECK ($mode): FAIL"; exit 1; fi
echo "PIXEL CHECK ($mode): PASS"
