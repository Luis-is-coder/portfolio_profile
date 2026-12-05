#!/usr/bin/env node
/*
 * Builds the live project demos under public/demos/ from the project repositories.
 *
 *   node tools/build-demos.mjs <folder containing the cloned repos>
 *
 * The folder must contain (as git clones or GitHub "Download ZIP" extracts):
 *   restaurant_ordering_system/
 *   A-Node.js-MySQL-backend-system-powering-a-gamified-wellness-platform/
 *   Retail_Transaction_System/
 *   CyberVault-Security-Landing-Page/
 *   InternshipSystem/
 *
 * Each project's own frontend is copied as-is. The only changes are mechanical:
 * absolute URLs are prefixed with /demos/<slug>, the API base URL points to the
 * demo, and two <script> tags are injected at the top of <head> that load the
 * shared demo kit and the project's in-browser backend (public/demos/_mocks/).
 * The output is committed; this script only needs re-running when a project changes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'demos');
const REPOS = process.argv[2] && path.resolve(process.argv[2]);
if (!REPOS || !fs.existsSync(REPOS)) {
  console.error('Usage: node tools/build-demos.mjs <folder containing the cloned repos>');
  process.exit(1);
}

const GH = 'https://github.com/Luis-is-coder/';

/* ---------------- helpers ---------------- */

function repoRoot(name) {
  const zip = path.join(REPOS, name, name + '-main');
  if (fs.existsSync(zip)) return zip;
  const clone = path.join(REPOS, name);
  if (fs.existsSync(clone)) return clone;
  throw new Error('Repository not found: ' + name);
}

const SKIP = /(^|[\\/])(\.DS_Store|\._[^\\/]*|\.vscode|node_modules|\.git)([\\/]|$)/;

function copyDir(src, dst, filter = () => true) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name), d = path.join(dst, entry.name);
    if (SKIP.test(s) || !filter(s)) continue;
    if (entry.isDirectory()) copyDir(s, d, filter);
    else { fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d); }
  }
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function fresh(slug) {
  const dir = path.join(OUT, slug);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// baseHref: a <base> tag so the project's relative links resolve the same whether the host
// serves the demo root as /demos/x or /demos/x/ (Vercel's cleanUrls drops /index.html).
function kitTags(slug, title, repo, withMock, baseHref) {
  return (baseHref ? `\n<base href="${baseHref}">` : '') +
    `\n<!-- Live demo for the portfolio: tools/build-demos.mjs -->\n` +
    `<script src="/demos/_shared/demo-kit.js" data-demo="${slug}" data-title="${title}" data-repo="${repo}"></script>\n` +
    (withMock ? `<script src="/demos/_mocks/${slug}.js"></script>\n` : '');
}

function inject(html, tags) {
  const m = html.match(/<head[^>]*>/i);
  if (!m) throw new Error('No <head> to inject into');
  return html.replace(m[0], m[0] + tags);
}

// Prefix absolute app URLs ("/login", `/cart/items/${id}`, href="/") with the demo base.
function prefixPaths(text, base, prefixes) {
  const alt = prefixes.join('|');
  return text
    .replace(new RegExp(`(["'\`(]\\s*)/(?=(?:${alt})(?:[/?#"'\`\\s)$]|$))`, 'g'), `$1${base}/`)
    .replace(/(["'])\/\1/g, `$1${base}/$1`);
}

// After copying, make case-mismatched local references resolve (Windows/macOS are
// case-insensitive, the static host is not).
function fixCase(dir) {
  const all = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : all.push(p); } })(dir);
  for (const file of all.filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css|png|jpg))"/g)) {
      if (ref.startsWith('/')) continue;
      const target = path.resolve(path.dirname(file), ref);
      if (all.includes(target)) continue; // exact-case match (existsSync ignores case on Windows)
      const real = all.find(f => f.toLowerCase() === target.toLowerCase());
      if (real) {
        // Copy under the referenced name (via a temp file, since on a case-insensitive
        // filesystem both names are the same file).
        const tmp = target + '.tmp-case';
        fs.copyFileSync(real, tmp);
        fs.rmSync(real);
        fs.renameSync(tmp, target);
        all[all.indexOf(real)] = target;
        console.log('  case fix:', path.relative(dir, real), '→', path.basename(target));
      }
    }
  }
}

/* ---------------- Restaurant Ordering System ---------------- */

function buildRestaurant() {
  const slug = 'restaurant', base = '/demos/' + slug;
  const src = path.join(repoRoot('restaurant_ordering_system'), 'restaurant_ordering_system_student');
  const out = fresh(slug);
  const prefixes = ['login', 'register', 'logout', 'dashboard', 'member', 'cart', 'checkout', 'orders', 'feedback', 'products', 'css', 'js'];
  const tags = kitTags(slug, 'Restaurant Ordering System', GH + 'restaurant_ordering_system', true);

  // Express page routes → the view each one serves (routes/*.js, controllers/*.js)
  const pages = {
    'login': 'login.html', 'register': 'register.html',
    'dashboard': 'dashboard.html', 'dashboard/feedback': 'admin-feedback.html',
    'member/products': 'products.html', 'member/product-detail': 'product-detail.html',
    'member/my-orders': 'my-orders.html', 'member/my-feedback': 'my-feedback.html',
    'cart/create': 'cart-create.html', 'cart/retrieve/all': 'cart-retrieve-all.html',
    'checkout': 'checkout.html',
  };
  for (const [route, view] of Object.entries(pages)) {
    const html = fs.readFileSync(path.join(src, 'views', view), 'utf8');
    // Served at /demos/restaurant/<route> through cleanUrls (vercel.json).
    write(path.join(out, route + '.html'), inject(prefixPaths(html, base, prefixes), tags));
  }
  // "/" and "/logout" are redirects in Express; the mock's page guard performs them.
  const stub = (title) => `<!DOCTYPE html>\n<html lang="en">\n<head>${tags}<meta charset="UTF-8">\n<title>${title}</title>\n</head>\n<body></body>\n</html>\n`;
  write(path.join(out, 'index.html'), stub('Restaurant Ordering System'));
  write(path.join(out, 'logout.html'), stub('Logging out…'));

  write(path.join(out, 'css/style.css'), fs.readFileSync(path.join(src, 'public/css/style.css'), 'utf8'));
  for (const f of ['main.js', 'dashboard.js']) {
    write(path.join(out, 'js', f), prefixPaths(fs.readFileSync(path.join(src, 'public/js', f), 'utf8'), base, prefixes));
  }
  console.log('restaurant: ' + Object.keys(pages).length + ' pages');
}

/* ---------------- CosmicWellness ---------------- */

function buildCosmic() {
  const slug = 'cosmic', base = '/demos/' + slug;
  const src = path.join(repoRoot('A-Node.js-MySQL-backend-system-powering-a-gamified-wellness-platform'), 'source files', 'public');
  const out = fresh(slug);
  copyDir(src, out);
  const tags = kitTags(slug, 'CosmicWellness', GH + 'A-Node.js-MySQL-backend-system-powering-a-gamified-wellness-platform', true, '/demos/' + slug + '/');

  for (const f of fs.readdirSync(out).filter(f => f.endsWith('.html'))) {
    const p = path.join(out, f);
    let html = fs.readFileSync(p, 'utf8');
    html = html.replace(/(href|src)="\/(?!\/)/g, `$1="${base}/`);
    write(p, inject(html, tags));
  }
  // The API lives at <origin>/api in the original; here it is under the demo base.
  write(path.join(out, 'js/getCurrentURL.js'),
    `// Demo build: the API is served under ${base}/api (see tools/build-demos.mjs)\n` +
    `const currentUrl = window.location.protocol + "//" + window.location.host + "${base}";\n` +
    `console.log("currentUrl:", currentUrl);\n`);
  fixCase(out);
  console.log('cosmic: copied');
}

/* ---------------- Retail Transaction System ---------------- */

// RFC 4180 CSV (quoted fields may contain commas and newlines), as csv-parse reads it.
function parseCsv(text) {
  const rows = []; let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function buildRetail() {
  const slug = 'retail';
  const src = repoRoot('Retail_Transaction_System');
  const out = fresh(slug);
  const tags = kitTags(slug, 'Retail Transaction System', GH + 'Retail_Transaction_System', true, '/demos/' + slug + '/');
  copyDir(src, out, (p) => /[\\/](CSS|components|scripts)([\\/]|$)|\.html$/.test(p.slice(src.length)) && !/[\\/]data[\\/]/.test(p));
  for (const f of fs.readdirSync(out).filter(f => f.endsWith('.html'))) {
    const p = path.join(out, f);
    write(p, inject(fs.readFileSync(p, 'utf8'), tags));
  }
  const api = path.join(out, 'scripts/api.js');
  write(api, fs.readFileSync(api, 'utf8').replace('const BASE_URL = "http://localhost:8081";',
    `// Demo build: was "http://localhost:8081" (see tools/build-demos.mjs)\nconst BASE_URL = window.location.origin + "/demos/${slug}/api";`));

  // ---- server.js, run once ----
  const toSlug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
  const rows = parseCsv(fs.readFileSync(path.join(src, 'data/retailTransaction.csv'), 'utf8')).slice(1).filter(r => r.length > 1);
  const all = [], payMap = new Map(), catMap = new Map(), payData = new Map(), catData = new Map();
  for (const r of rows) {
    const rec = { no: r[0], customerID: r[1], productID: r[2], quantity: r[3], price: parseFloat(r[4]), transactionDate: r[5],
      paymentMethod: r[6], storeLocation: r[7], productCategory: r[8], discountAppliedInPercentage: parseFloat(r[9]), totalAmount: parseFloat(r[10]) };
    const ps = toSlug(rec.paymentMethod);
    if (!payMap.has(rec.paymentMethod)) { payMap.set(rec.paymentMethod, ps); payData.set(ps, []); }
    payData.get(ps).push(rec);
    const cs = toSlug(rec.productCategory);
    if (!catMap.has(rec.productCategory)) { catMap.set(rec.productCategory, cs); catData.set(cs, []); }
    catData.get(cs).push(rec);
    all.push(rec);
  }
  const KEEP = 50;
  const top = (list) => list.slice().sort((a, b) => b.totalAmount - a.totalAmount).slice(0, KEEP);
  const apiDir = path.join(out, 'api');
  write(path.join(apiDir, 'retailData5.json'), JSON.stringify(all.slice(0, 5)));
  write(path.join(apiDir, 'paymentMethod.json'), JSON.stringify(Array.from(payMap).sort((a, b) => a[0].localeCompare(b[0]))));
  write(path.join(apiDir, 'productCategory.json'), JSON.stringify(Array.from(catMap).sort((a, b) => a[0].localeCompare(b[0]))));
  for (const [s, list] of payData) write(path.join(apiDir, 'byPaymentMethod', s + '.json'), JSON.stringify(top(list)));
  for (const [s, list] of catData) write(path.join(apiDir, 'byProductCategory', s + '.json'), JSON.stringify(top(list)));
  write(path.join(apiDir, 'meta.json'), JSON.stringify({ source: 'data/retailTransaction.csv', records: all.length, paymentMethods: payMap.size, productCategories: catMap.size, keptPerGroup: KEEP }));
  console.log(`retail: ${all.length} records → ${payMap.size} payment methods, ${catMap.size} categories`);
}

/* ---------------- CyberVault ---------------- */

function buildCyberVault() {
  const slug = 'cybervault';
  const src = repoRoot('CyberVault-Security-Landing-Page');
  const out = fresh(slug);
  copyDir(src, out, (p) => !/(README\.md|colorpalette)$/.test(p) && !/MainPage\.png$/.test(p));
  const tags = kitTags(slug, 'CyberVault', GH + 'CyberVault-Security-Landing-Page', false, '/demos/' + slug + '/html_files/');
  const pages = path.join(out, 'html_files');
  for (const f of fs.readdirSync(pages).filter(f => f.endsWith('.html'))) {
    const p = path.join(pages, f);
    write(p, inject(fs.readFileSync(p, 'utf8'), tags));
  }
  write(path.join(out, 'index.html'), `<!DOCTYPE html>\n<meta charset="UTF-8">\n<title>CyberVault</title>\n<meta http-equiv="refresh" content="0; url=html_files/index.html">\n<a href="html_files/index.html">Open CyberVault</a>\n`);
  console.log('cybervault: copied');
}

/* ---------------- Internship Admin System (Java Swing → web port) ---------------- */

function buildInternship() {
  // The web port itself is hand-written in public/demos/internship/; it loads the
  // project's real starting data file, exactly as FileHandler.loadFromTextFile() does.
  const src = repoRoot('InternshipSystem');
  fs.copyFileSync(path.join(src, 'internships.txt'), path.join(OUT, 'internship', 'internships.txt'));
  console.log('internship: internships.txt copied');
}

buildRestaurant();
buildCosmic();
buildRetail();
buildCyberVault();
buildInternship();
console.log('Done → public/demos/');
