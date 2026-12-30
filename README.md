# Nachitica

A mission and habit game for kids (Spanish by default, English available), with a valley of clay blocks to build in.
Kids finish missions, a grown-up approves them, and they earn real soles, points and blocks.

Live: https://nachitica.vercel.app (every push to the default branch deploys).

Installable web app, works offline, no accounts, no build step. The only library is three.js
(MIT, bundled in `vendor/`, licence in `vendor/THREE-LICENSE.txt`).

## Run

    npm start        # http://localhost:8000

## Test

    npm test         # game rules
    npm run layout   # every screen at phone, tablet and desktop sizes
    npm run e2e      # full app in Chromium (needs Playwright; SHOTS=dir saves screenshots, BASE_URL=... tests a deployed copy)

`node tests/e2e.mjs world` or `node tests/layout.mjs phone ipad` run only a part.

## Deploy
Serve the repository root from any static HTTPS host. HTTPS is needed for installing and
offline use.

## Layout
| Path | Content |
|---|---|
| `docs/SPEC.md` | Behaviour, invariants, known limits |
| `js/logic.js` | Game rules, pure functions |
| `js/app.js` | Screens and actions |
| `js/art.js`, `js/textures.js` | All art, generated in code |
| `js/terrain.js`, `js/world3d.js` | World generation and 3D rendering |
| `js/fx.js`, `js/sound.js` | Motion and synthesised sound |
| `js/questions.js` | Mission titles to spoken questions |

## Forgotten PIN
In the browser's developer console on the app's page, this sets it to `0000`:

    const s = JSON.parse(localStorage['nachitica.v1']); s.pin = '0000'; localStorage['nachitica.v1'] = JSON.stringify(s); location.reload()

Font: Baloo 2, SIL Open Font License (`fonts/OFL.txt`).
