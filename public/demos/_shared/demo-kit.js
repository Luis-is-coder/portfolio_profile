/*
 * DemoKit: lets a project's real frontend run on a static host.
 *
 * - A tiny in-browser "server": routes registered with DemoKit.route() answer
 *   fetch() calls that would normally go to the project's Express backend.
 *   State lives in localStorage, so it persists while a visitor clicks around.
 * - A small floating bar that links back to the portfolio, resets the demo
 *   data and shows a short guide.
 *
 * Loaded synchronously in <head>, before any of the project's own scripts.
 */
(function () {
  'use strict';

  const script = document.currentScript;
  const cfg = {
    slug: script.dataset.demo,
    title: script.dataset.title || 'Live demo',
    repo: script.dataset.repo || '',
    base: '/demos/' + script.dataset.demo,
  };

  const STORE_KEY = 'demo:' + cfg.slug + ':db';
  const SESSION_KEY = 'demo:' + cfg.slug + ':session';
  const routes = [];
  let seedFn = null;
  let db = null;
  let guideHtml = '';

  /* ---------------- database ---------------- */

  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { db = null; }
    if (!db && seedFn) {
      // The seed function may fill this object in place (and use nextId) or return its own.
      db = { _seq: {} };
      const seeded = seedFn(db);
      if (seeded) db = seeded;
      save();
    }
    return db;
  }
  function save() {
    if (db) localStorage.setItem(STORE_KEY, JSON.stringify(db));
  }
  function nextId(table) {
    const d = load();
    d._seq = d._seq || {};
    d._seq[table] = (d._seq[table] || 0) + 1;
    return d._seq[table];
  }

  /* ---------------- session (cookie-session stand-in) ---------------- */

  const session = {
    get() { try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; } },
    set(v) { localStorage.setItem(SESSION_KEY, JSON.stringify(v)); },
    clear() { localStorage.removeItem(SESSION_KEY); },
  };

  /* ---------------- routing ---------------- */

  function compile(pattern) {
    const keys = [];
    const re = pattern.replace(/\/:([A-Za-z_]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; });
    return { re: new RegExp('^' + re + '/?$', 'i'), keys };
  }

  function route(method, pattern, handler) {
    const c = compile(pattern);
    routes.push({ method: method.toUpperCase(), re: c.re, keys: c.keys, handler });
  }

  function match(method, path) {
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { route: r, params };
    }
    return null;
  }

  // Response helpers mirroring res.status().json() / res.send()
  const res = {
    json(status, body) { return { status, body: JSON.stringify(body), type: 'application/json; charset=utf-8' }; },
    text(status, body) { return { status, body: String(body), type: 'text/html; charset=utf-8' }; },
    empty(status) { return { status, body: null }; },
  };

  const realFetch = window.fetch.bind(window);

  async function readBody(input, init) {
    let raw = init && init.body;
    if (raw == null && input instanceof Request) raw = await input.clone().text();
    if (raw == null || raw === '') return {};
    if (typeof raw !== 'string') {
      if (raw instanceof URLSearchParams) return Object.fromEntries(raw);
      if (raw instanceof FormData) return Object.fromEntries(raw);
      return {};
    }
    try { return JSON.parse(raw); } catch (e) {
      try { return Object.fromEntries(new URLSearchParams(raw)); } catch (e2) { return {}; }
    }
  }

  function headersOf(input, init) {
    const h = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
    const out = {};
    h.forEach((v, k) => { out[k.toLowerCase()] = v; });
    return out;
  }

  window.fetch = async function (input, init) {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const method = ((init && init.method) || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    if (url.origin === location.origin && url.pathname.toLowerCase().startsWith(cfg.base.toLowerCase() + '/')) {
      const path = url.pathname.slice(cfg.base.length) || '/';
      const hit = match(method, path);
      if (hit) {
        const req = {
          method, path, params: hit.params,
          query: Object.fromEntries(url.searchParams),
          body: await readBody(input, init),
          headers: headersOf(input, init),
          session: session.get(),
        };
        let out;
        try {
          load();
          out = await hit.route.handler(req);
          save();
        } catch (err) {
          console.error('[demo server] ' + method + ' ' + path, err);
          out = res.text(500, 'Internal Server Error');
        }
        // A little latency so loading states in the real UI still show.
        await new Promise(r => setTimeout(r, 90 + Math.random() * 120));
        console.info('%c[demo server]%c ' + method + ' ' + path + ' → ' + out.status,
          'color:#5b8c4f;font-weight:600', 'color:inherit');
        return new Response(out.body, {
          status: out.status,
          headers: out.type ? { 'Content-Type': out.type } : {},
        });
      }
    }
    return realFetch(input, init);
  };

  /* ---------------- demo bar ---------------- */

  function reset() {
    localStorage.removeItem(STORE_KEY);
    session.clear();
    (cfg.onReset || []).forEach(fn => fn());
    location.href = cfg.resetTo || (cfg.base + '/');
  }

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    if (html != null) e.innerHTML = html;
    return e;
  }

  function mountBar() {
    if (document.getElementById('demokit-bar')) return;
    const host = el('div', { id: 'demokit-bar' });
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .wrap { position: fixed; left: 16px; bottom: 16px; z-index: 2147483000;
                font: 500 13px/1.3 Inter, system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1a1a1a; }
        .bar { display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 999px;
               background: rgba(255,255,255,0.94); border: 1px solid #e3e1da;
               box-shadow: 0 10px 30px rgba(0,0,0,0.18); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
        .tag { display: inline-flex; align-items: center; gap: 7px; padding: 6px 10px 6px 9px; color: #3d4a3a; font-weight: 600; white-space: nowrap; }
        .dot { width: 7px; height: 7px; border-radius: 50%; background: #5b8c4f; box-shadow: 0 0 0 3px rgba(91,140,79,0.2); }
        a, button { all: unset; cursor: pointer; padding: 6px 11px; border-radius: 999px; white-space: nowrap; color: #1a1a1a; }
        a:hover, button:hover { background: #eef0ea; color: #3d4a3a; }
        a:focus-visible, button:focus-visible { outline: 2px solid #3d4a3a; outline-offset: 1px; }
        .home { background: #3d4a3a; color: #fbfaf7; }
        .home:hover { background: #2c362a; color: #fff; }
        .guide { position: absolute; left: 0; bottom: calc(100% + 10px); width: min(340px, calc(100vw - 32px));
                 background: #fff; border: 1px solid #e3e1da; border-radius: 16px; padding: 16px 18px 14px;
                 box-shadow: 0 18px 40px rgba(0,0,0,0.18); box-sizing: border-box;
                 max-height: calc(100vh - 96px); overflow-y: auto; overscroll-behavior: contain; }
        .toggle.hint { background: #3d4a3a; color: #fbfaf7; }
        .guide[hidden] { display: none; }
        .guide h4 { all: unset; display: block; font-weight: 700; font-size: 14px; margin-bottom: 8px; color: #1a1a1a; }
        .guide p, .guide li { font-weight: 400; font-size: 13px; line-height: 1.5; color: #38383a; }
        .guide ol, .guide ul { margin: 6px 0 0; padding-left: 18px; }
        .guide code { font: 12px/1.4 'JetBrains Mono', ui-monospace, monospace; background: #eef0ea; padding: 1px 5px; border-radius: 5px; }
        .guide .note { margin-top: 10px; font-size: 12px; color: #6b6b66; }
        .x { position: absolute; top: 8px; right: 8px; padding: 2px 8px; font-size: 16px; color: #6b6b66; }
        @media (max-width: 560px) { .tag .name { display: none; } .wrap { left: 10px; bottom: 10px; } }
        /* On phones the host becomes a spacer at the end of the page, so the fixed bar
           never sits on top of the page's last buttons. */
        @media (max-width: 700px) { :host { display: block; height: 76px; } }
        @media print { .wrap { display: none; } }
      </style>
      <div class="wrap">
        <div class="guide" hidden>
          <button class="x" aria-label="Close guide">×</button>
          <h4>${cfg.title}</h4>
          ${guideHtml}
        </div>
        <div class="bar" role="toolbar" aria-label="Demo controls">
          <a class="home" href="/projects.html#${cfg.slug}" title="Back to Pyae Phyo Maung's portfolio">← Portfolio</a>
          <span class="tag"><span class="dot"></span><span class="name">Live demo</span></span>
          ${guideHtml ? '<button class="toggle" aria-expanded="false">Guide</button>' : ''}
          ${seedFn || cfg.resettable ? '<button class="reset" title="Restore the original demo data">Reset</button>' : ''}
          ${cfg.repo ? `<a href="${cfg.repo}" target="_blank" rel="noopener" title="View source on GitHub">Code ↗</a>` : ''}
        </div>
      </div>`;
    document.body.appendChild(host);

    const guide = shadow.querySelector('.guide');
    const toggle = shadow.querySelector('.toggle');
    const setGuide = (open) => {
      guide.hidden = !open;
      if (toggle) toggle.setAttribute('aria-expanded', String(open));
      if (!open) sessionStorage.setItem('demo:' + cfg.slug + ':guideSeen', '1');
    };
    if (toggle) toggle.addEventListener('click', () => { toggle.classList.remove('hint'); setGuide(guide.hidden); });
    shadow.querySelector('.x').addEventListener('click', () => setGuide(false));
    const resetBtn = shadow.querySelector('.reset');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      if (confirm('Reset this demo? All data you created will be cleared and the original sample data restored.')) reset();
    });
    // On the first page of a visit, open the guide. On small screens it would cover the
    // page, so the Guide button is highlighted instead.
    const seenKey = 'demo:' + cfg.slug + ':guideSeen';
    if (guideHtml && !sessionStorage.getItem(seenKey)) {
      sessionStorage.setItem(seenKey, '1');
      if (window.matchMedia('(min-width: 701px) and (min-height: 600px)').matches) setGuide(true);
      else if (toggle) toggle.classList.add('hint');
    }
  }

  /* ---------------- public API ---------------- */

  window.DemoKit = {
    base: cfg.base,
    res,
    // The browser's own fetch, bypassing the demo routes (for loading static files).
    realFetch,
    session,
    route,
    get: (p, h) => route('GET', p, h),
    post: (p, h) => route('POST', p, h),
    put: (p, h) => route('PUT', p, h),
    del: (p, h) => route('DELETE', p, h),
    seed(fn) { seedFn = fn; },
    db: load,
    nextId,
    guide(html) { guideHtml = html; },
    onReset(fn) { cfg.resettable = true; (cfg.onReset = cfg.onReset || []).push(fn); },
    resetTo(url) { cfg.resetTo = url; },
    // Path of the current page relative to the demo root, e.g. "/member/products".
    page() {
      const p = location.pathname.slice(cfg.base.length)
        .replace(/\/index\.html$/i, '/').replace(/\.html$/i, '').replace(/(.)\/$/, '$1');
      return p === '' ? '/' : p;
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBar);
  else mountBar();
})();
