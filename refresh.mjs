#!/usr/bin/env node
/* V5.40: fetch the forecast for the priority resorts and write it into their pages, so it is there without scripts.
     node tools/refresh_forecasts.mjs [--root DIR] [--only id,id]
   Needs only the folder's own files (no packages, no hosting service): forecast-core.js, forecast-page.js, lang-picker.js, i18n/forecast-page.js,
   data/forecast/places.json and resorts/<id>/index.html. The same script runs here and in the scheduled repository made by build_forecast_feed.mjs.
   A resort is only rewritten after a complete answer. Anything else (refused, no connection, missing hours) leaves its page and data/forecast/<id>.json
   as they were, with the time they really were fetched. Exit code 1 when a resort's forecast is more than 24 hours old, so a scheduler can warn. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath, pathToFileURL } from 'node:url';
const self = fileURLToPath(import.meta.url), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };

/* the page functions for a folder, the English texts and the English row of the language table */
export async function pageKit(root) {
  for (const f of ['forecast-core.js', 'forecast-page.js']) await import(pathToFileURL(path.join(root, f)).href);
  const box = { window: {}, document: { readyState: 'loading', addEventListener() {}, getElementById() { return null; }, documentElement: {} }, navigator: {}, localStorage: { getItem() { return null; } }, location: { search: '' } }; vm.createContext(box);
  for (const f of ['i18n/forecast-page.js', 'lang-picker.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), box);
  const texts = box.window.AlpineForecastText, L = box.window.AlpineLanguages.find(l => l.code === 'en'), P = globalThis.AlpineForecastPage;
  return { C: globalThis.AlpineCore, P, W: P.words(L, texts.en, texts.en, false) };
}
const between = (page, tag, text) => { const a = `<!--${tag}-->`, b = `<!--/${tag}-->`, i = page.indexOf(a), j = page.indexOf(b); if (i < 0 || j < i) throw new Error(`no ${a} … ${b} in the page`); return page.slice(0, i + a.length) + text + page.slice(j); };
/* the page with this forecast in it. view null: the place only, so a visitor's browser can still load the forecast */
export function fill(page, place, view, { P, W }) {
  const d = k => page.match(new RegExp(`<svg [^>]*data-${k}="([^"]*)"`))[1];
  page = between(page, 'fc', (view ? P.html(place, view, W) : `<h2 id="fc-h">${W.t('page.q')}</h2>`));
  page = between(page, 'fcdata', `<script type="application/json" id="fc-data">${JSON.stringify({ place, view }).replace(/</g, '\\u003c')}</script>`);
  return between(page, 'sl', view ? P.line(view, W, { top: +d('top'), bot: +d('bot'), max: +d('max'), labels: d('labels').split(',').map(Number) }) : '');
}
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function ask(url, tries = 3) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => null);
      if (r.ok && j) return j; const e = new Error((j && j.reason) || 'HTTP ' + r.status); e.stop = /daily|hourly/i.test(e.message) || r.status === 400; throw e;
    } catch (e) { if (e.stop || n >= tries) throw e; await wait(/minutely/i.test(e.message) ? 61000 : 2000 * n); }
  }
}
export async function refresh(root, { only, log = console.log } = {}) {
  const kit = await pageKit(root), { C, P } = kit, at = (...f) => path.join(root, ...f), places = JSON.parse(fs.readFileSync(at('data/forecast/places.json'), 'utf8')).filter(p => !only || only.includes(p.id)), res = { ok: [], kept: [], old: [] };
  for (const p of places) {
    const file = at('data/forecast', p.id + '.json'), page = at('resorts', p.id, 'index.html');
    try {
      const urls = p.bands.map(b => new URL(C.detUrl(p, b, C.MODEL_ID[p.model]))), u = urls[0];   /* the app's own request, for all heights at once */
      for (const k of ['latitude', 'longitude', 'elevation', 'timezone']) u.searchParams.set(k, urls.map(x => x.searchParams.get(k)).join(','));
      const j = [].concat(await ask(u.href)), v = j.length === p.bands.length && P.view(p, j, Date.now(), p.model, 1);
      if (!P.complete(v)) throw new Error('the answer is missing hours');
      const out = fill(fs.readFileSync(page, 'utf8'), p, v, kit);
      fs.writeFileSync(file, JSON.stringify(v) + '\n'); fs.writeFileSync(page, out); res.ok.push(p.id); log(`ok    ${p.id}: ${v.day.date} ${v.day.g}`);
    } catch (e) {
      const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null, saved = old ? old.saved : 0; if (old) fs.writeFileSync(page, fill(fs.readFileSync(page, 'utf8'), p, old, kit));   /* the last good one, also when the page itself is new */
      res.kept.push(p.id); if (Date.now() - saved > 864e5) res.old.push(p.id);
      log(`kept  ${p.id}: ${e.message}; still showing ${saved ? new Date(saved).toISOString() : 'no forecast'}`);
    }
    await wait(300);
  }
  if (fs.existsSync(at('sitemap.xml'))) {   /* a page changed on the day its forecast was fetched */
    const day = {}; for (const p of places) { const f = at('data/forecast', p.id + '.json'); if (fs.existsSync(f)) day[p.id] = new Date(JSON.parse(fs.readFileSync(f, 'utf8')).saved).toISOString().slice(0, 10); }
    fs.writeFileSync(at('sitemap.xml'), fs.readFileSync(at('sitemap.xml'), 'utf8').replace(/(\/resorts\/([a-z0-9-]+)\/<\/loc><lastmod>)([\d-]+)/g, (m, a, id, d) => a + (day[id] > d ? day[id] : d)));
  }
  return res;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === self) {
  const root = path.resolve(arg('root', fs.existsSync(path.join(path.dirname(self), 'forecast-core.js')) ? path.dirname(self) : path.join(path.dirname(self), '..')));
  const r = await refresh(root, { only: arg('only', '') ? arg('only').split(',') : null });
  console.log(`${r.ok.length} refreshed, ${r.kept.length} kept as they were${r.old.length ? '; older than 24 hours: ' + r.old.join(', ') : ''}`); process.exit(r.old.length ? 1 : 0);
}
