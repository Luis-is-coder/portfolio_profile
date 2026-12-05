/*
 * Stand-in for the Retail Transaction System's Express server (server.js).
 *
 * server.js loads data/retailTransaction.csv (100,000 records, 13 MB) into memory and
 * groups it by payment method and product category. tools/build-demos.mjs runs that
 * same grouping once at build time and writes each endpoint's response to
 * api/*.json, which this file serves. Group endpoints keep their 50 highest-value
 * transactions. The frontend only displays the top 5, so what it shows is
 * identical to the live server.
 */
(function () {
  'use strict';
  const K = window.DemoKit;
  const B = K.base;

  async function serve(file) {
    // realFetch: "/api/byPaymentMethod/cash.json" would otherwise match this mock's own routes.
    const r = await K.realFetch(B + '/api/' + file + '.json');
    if (!r.ok) return K.res.json(200, []); // unknown group → server returns []
    return K.res.json(200, await r.json());
  }

  K.get('/api/retailData5', () => serve('retailData5'));
  K.get('/api/paymentMethod', () => serve('paymentMethod'));
  K.get('/api/productCategory', () => serve('productCategory'));
  K.get('/api/byPaymentMethod/:slug', (req) => serve('byPaymentMethod/' + encodeURIComponent(req.params.slug)));
  K.get('/api/byProductCategory/:slug', (req) => serve('byProductCategory/' + encodeURIComponent(req.params.slug)));

  K.guide(`
    <p>This is the project's real frontend: native Web Components, card and table views, and ES modules calling a REST API.</p>
    <ol>
      <li><b>Retail Data</b> shows the first five records from the API, sorted by customer ID.</li>
      <li><b>Payment Filter</b> loads payment methods from <code>/paymentMethod</code>. Choose one to see its top 5 transactions by value, with a summary.</li>
      <li>Switch between card view and table view.</li>
    </ol>
    <p class="note">The Express server groups a 100,000-record CSV in memory. For this static demo the same grouping ran once at build time, and each response was saved as JSON.</p>`);
})();
