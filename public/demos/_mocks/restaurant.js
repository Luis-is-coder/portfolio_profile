/*
 * In-browser stand-in for the Restaurant Ordering System backend
 * (Node.js + Express + PostgreSQL + Prisma).
 *
 * Every handler mirrors a route in routes/*.js, and its logic mirrors the
 * PostgreSQL function / stored procedure (database/*.sql) or Prisma model
 * (models/Cart.js, models/Checkout.js) that route calls, including the
 * validation messages and the JSON shapes the views expect. Values that the
 * `pg` driver returns as strings (NUMERIC, BIGINT) are returned as strings here.
 */
(function () {
  'use strict';
  const K = window.DemoKit;
  const { res } = K;
  const B = K.base;

  /* ---------------- seed: database/restaurant_db_restore.sql + extras ---------------- */

  K.seed(() => {
    const t = (s) => new Date(s).toISOString();
    const db = {
      // passwords: the repo seeds sally/teddy with "Password123"; the three original
      // rows use the bcrypt hash of "password".
      member: [
        { member_id: 1, username: 'admin', email: 'admin@restaurant.com', password: 'password', first_name: 'Admin', last_name: 'User', created_at: t('2026-05-04T09:48:17') },
        { member_id: 2, username: 'john_doe', email: 'john@email.com', password: 'password', first_name: 'John', last_name: 'Doe', created_at: t('2026-05-04T09:48:17') },
        { member_id: 3, username: 'jane_smith', email: 'jane@email.com', password: 'password', first_name: 'Jane', last_name: 'Smith', created_at: t('2026-05-04T09:48:17') },
        { member_id: 4, username: 'Sally', email: 'sally@example.com', password: 'Password123', first_name: 'Sally', last_name: 'Admin', created_at: t('2026-05-04T09:50:41') },
        { member_id: 5, username: 'Teddy', email: 'teddy@example.com', password: 'Password123', first_name: 'Teddy', last_name: 'User', created_at: t('2026-05-04T09:50:41') },
      ],
      member_role: [
        { member_id: 1, role: 'ADMIN' }, { member_id: 2, role: 'USER' }, { member_id: 3, role: 'USER' },
        { member_id: 4, role: 'ADMIN' }, { member_id: 5, role: 'USER' },
      ],
      product: [
        { product_id: 1, name: 'Margherita Pizza', description: 'Classic pizza with tomato sauce, mozzarella, and basil', price: 18.90, category: 'Pizza', is_available: true, created_at: t('2026-05-04T09:48:17.001') },
        { product_id: 2, name: 'Chicken Burger', description: 'Grilled chicken breast with lettuce, tomato, and mayo', price: 15.50, category: 'Burgers', is_available: true, created_at: t('2026-05-04T09:48:17.002') },
        { product_id: 3, name: 'Caesar Salad', description: 'Fresh romaine lettuce with caesar dressing and croutons', price: 12.90, category: 'Salads', is_available: true, created_at: t('2026-05-04T09:48:17.003') },
        { product_id: 4, name: 'Spaghetti Carbonara', description: 'Creamy pasta with bacon and parmesan cheese', price: 16.90, category: 'Pasta', is_available: true, created_at: t('2026-05-04T09:48:17.004') },
        { product_id: 5, name: 'Fish and Chips', description: 'Beer-battered fish with crispy fries', price: 19.90, category: 'Mains', is_available: true, created_at: t('2026-05-04T09:48:17.005') },
        { product_id: 6, name: 'Mushroom Soup', description: 'Creamy wild mushroom soup with garlic bread', price: 9.90, category: 'Soups', is_available: true, created_at: t('2026-06-01T10:00:00') },
        { product_id: 7, name: 'Tiramisu', description: 'Espresso-soaked ladyfingers layered with mascarpone', price: 8.50, category: 'Desserts', is_available: true, created_at: t('2026-06-01T10:00:01') },
        { product_id: 8, name: 'Truffle Fries', description: 'Shoestring fries tossed in truffle oil and parmesan', price: 10.90, category: 'Sides', is_available: false, created_at: t('2026-06-01T10:00:02') },
      ],
      sale_order: [
        { order_id: 1, member_id: 2, order_date: t('2024-01-15T12:30:00'), total_amount: 34.40, status: 'COMPLETED', delivery_address: '123 Main Street' },
        { order_id: 2, member_id: 3, order_date: t('2024-01-16T18:45:00'), total_amount: 28.40, status: 'COMPLETED', delivery_address: '456 Oak Avenue' },
        { order_id: 3, member_id: 2, order_date: t('2024-01-17T19:20:00'), total_amount: 15.50, status: 'COMPLETED', delivery_address: '123 Main Street' },
        { order_id: 4, member_id: 5, order_date: t('2026-11-20T19:05:00'), total_amount: 32.80, status: 'COMPLETED', delivery_address: '10 Dover Drive, Singapore' },
        { order_id: 5, member_id: 3, order_date: t('2026-11-28T12:15:00'), total_amount: 37.80, status: 'PACKING', delivery_address: '456 Oak Avenue' },
      ],
      sale_order_item: [
        { order_item_id: 1, order_id: 1, product_id: 1, quantity: 1, unit_price: 18.90, subtotal: 18.90 },
        { order_item_id: 2, order_id: 1, product_id: 2, quantity: 1, unit_price: 15.50, subtotal: 15.50 },
        { order_item_id: 3, order_id: 2, product_id: 3, quantity: 1, unit_price: 12.90, subtotal: 12.90 },
        { order_item_id: 4, order_id: 2, product_id: 2, quantity: 1, unit_price: 15.50, subtotal: 15.50 },
        { order_item_id: 5, order_id: 3, product_id: 2, quantity: 1, unit_price: 15.50, subtotal: 15.50 },
        { order_item_id: 6, order_id: 4, product_id: 5, quantity: 1, unit_price: 19.90, subtotal: 19.90 },
        { order_item_id: 7, order_id: 4, product_id: 3, quantity: 1, unit_price: 12.90, subtotal: 12.90 },
        { order_item_id: 8, order_id: 5, product_id: 1, quantity: 2, unit_price: 18.90, subtotal: 37.80 },
      ],
      feedback: [
        { feedback_id: 1, member_id: 2, product_id: 1, rating: 5, comment: 'Thin, crispy base and really fresh basil. Best pizza on the menu.', created_at: t('2024-01-18T10:00:00'), updated_at: t('2024-01-18T10:00:00') },
        { feedback_id: 2, member_id: 2, product_id: 2, rating: 4, comment: 'Juicy chicken, generous portion. Bun was a little soft by the time it arrived.', created_at: t('2024-01-18T10:05:00'), updated_at: t('2024-01-18T10:05:00') },
        { feedback_id: 3, member_id: 3, product_id: 3, rating: 4, comment: 'Crunchy croutons and the dressing is on the side, which I love.', created_at: t('2024-01-19T09:30:00'), updated_at: t('2024-01-19T09:30:00') },
        { feedback_id: 4, member_id: 3, product_id: 2, rating: 3, comment: 'Tasty but could use more sauce.', created_at: t('2024-01-19T09:32:00'), updated_at: t('2024-01-19T09:32:00') },
      ],
      feedback_response: [
        { response_id: 1, feedback_id: 2, member_id: 4, response_text: 'Thanks John! We have switched to a sturdier brioche bun for deliveries.', created_at: t('2024-01-20T11:00:00') },
      ],
      // Prisma-managed tables (prisma/migrations/*)
      cart: [],
      cart_item: [],
      product_discount_rule: [
        { discount_id: 1, discount_type: 'QUANTITY', product_id: 1, min_quantity: 3, min_cart_value: null, discount_percent: 10, description: 'Buy 3 Margherita Pizza get 10% off', is_active: true },
        { discount_id: 2, discount_type: 'QUANTITY', product_id: 1, min_quantity: 5, min_cart_value: null, discount_percent: 15, description: 'Buy 5 Margherita Pizza get 15% off', is_active: true },
        { discount_id: 3, discount_type: 'CART_VALUE', product_id: null, min_quantity: null, min_cart_value: 100, discount_percent: 5, description: 'Spend $100 get 5% off', is_active: true },
      ],
      delivery_fee_rule: [
        { rule_id: 1, min_cart_value: 0, max_cart_value: 50, delivery_fee: 8, description: 'Under $50', is_active: true },
        { rule_id: 2, min_cart_value: 50, max_cart_value: 100, delivery_fee: 5, description: '$50 to $99.99', is_active: true },
        { rule_id: 3, min_cart_value: 100, max_cart_value: null, delivery_fee: 0, description: '$100 and above (free delivery)', is_active: true },
      ],
      _seq: { member: 5, product: 8, sale_order: 5, sale_order_item: 8, feedback: 4, feedback_response: 1, cart: 0, cart_item: 0 },
    };
    return db;
  });

  /* ---------------- helpers ---------------- */

  const db = () => K.db();
  const now = () => new Date().toISOString();
  const num = (v) => Number(v).toFixed(2);            // NUMERIC(10,2) as pg returns it
  const big = (v) => String(v);                       // BIGINT as pg returns it
  const round1 = (v) => (v == null ? null : (Math.round(v * 10) / 10).toFixed(1));
  const cents = (v) => Math.round(v * 100) / 100;
  const nextId = (t) => K.nextId(t);
  const productById = (id) => db().product.find(p => p.product_id === Number(id));
  const memberById = (id) => db().member.find(m => m.member_id === Number(id));
  const roleOf = (id) => (db().member_role.find(r => r.member_id === Number(id)) || {}).role;
  const ok = (body) => res.json(200, body);

  const fnResult = (success, message, extra) => Object.assign({ success, message }, extra || {});

  // middleware/auth.js
  function auth(handler, opts) {
    return (req) => {
      const s = req.session;
      if (!s || !s.userId) return res.json(401, { success: false, message: 'Authentication required' });
      if (opts && opts.admin && s.userRole !== 'ADMIN') return res.json(403, { success: false, message: 'Admin access required' });
      return handler(req, s);
    };
  }
  const admin = (h) => auth(h, { admin: true });

  /* ---------------- SQL functions ---------------- */

  function productRow(p) {
    const fb = db().feedback.filter(f => f.product_id === p.product_id);
    const avg = fb.length ? fb.reduce((a, f) => a + f.rating, 0) / fb.length : null;
    return {
      product_id: p.product_id, name: p.name, description: p.description, price: num(p.price),
      category: p.category, is_available: p.is_available, created_at: p.created_at,
      review_count: big(fb.length), avg_rating: round1(avg),
    };
  }

  // get_all_products(): ORDER BY created_at DESC
  const getAllProducts = () => db().product.slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(productRow);

  function hasCompletedOrder(memberId, productId) {
    return db().sale_order.some(o => o.member_id === memberId && o.status === 'COMPLETED' &&
      db().sale_order_item.some(i => i.order_id === o.order_id && i.product_id === Number(productId)));
  }

  function feedbackByProduct(productId) {
    const pid = Number(productId);
    const all = db().feedback.filter(f => f.product_id === pid);
    const avg = all.length ? all.reduce((a, f) => a + f.rating, 0) / all.length : null;
    return all.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(f => ({
      feedback_id: f.feedback_id, member_id: f.member_id, username: memberById(f.member_id).username,
      product_id: f.product_id, rating: f.rating, comment: f.comment, created_at: f.created_at,
      updated_at: f.updated_at, total_count: big(all.length), avg_rating: round1(avg),
    }));
  }

  function orderSummary(q) {
    const sortBy = { total_amount: 'total_amount', customer_name: 'customer_name', status: 'status' }[q.sort_by] || 'order_date';
    const dir = String(q.sort_order || 'DESC').toUpperCase() === 'ASC' ? 1 : -1;
    const start = q.start_date ? new Date(q.start_date + 'T00:00:00') : null;
    const end = q.end_date ? new Date(new Date(q.end_date + 'T00:00:00').getTime() + 86400000) : null;
    const rows = [];
    for (const o of db().sale_order) {
      const d = new Date(o.order_date);
      if (start && d < start) continue;
      if (end && d >= end) continue;
      const items = db().sale_order_item.filter(i => i.order_id === o.order_id)
        .map(i => ({ i, p: productById(i.product_id) }))
        .filter(x => !q.category || x.p.category === q.category);
      if (!items.length) continue;
      const names = [...new Set(items.map(x => x.p.name))].sort();
      rows.push({
        order_id: o.order_id, customer_name: memberById(o.member_id).username, order_date: o.order_date,
        total_amount: num(o.total_amount), status: o.status,
        product_count: big(items.reduce((a, x) => a + x.i.quantity, 0)), products_ordered: names.join(', '),
      });
    }
    const key = (r) => sortBy === 'total_amount' ? Number(r.total_amount) : r[sortBy];
    rows.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * dir);
    return rows;
  }

  /* ---------------- Prisma models: Cart / Checkout ---------------- */

  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const wrap = (fn) => (req, s) => {
    try { return fn(req, s); } catch (e) {
      if (e instanceof HttpError) return res.json(e.status, { success: false, message: e.message });
      throw e;
    }
  };

  function validateQty(q) {
    const n = Number(q);
    if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Quantity must be a positive whole number.');
    return n;
  }
  const cartOf = (memberId) => db().cart.find(c => c.memberId === memberId);
  function cartItemOut(ci) {
    return { cartItemId: ci.cartItemId, cartId: ci.cartId, productId: ci.productId, quantity: ci.quantity, createdAt: ci.createdAt, updatedAt: ci.updatedAt };
  }
  function getCartItems(memberId) {
    const cart = cartOf(memberId);
    if (!cart) return [];
    return db().cart_item.filter(ci => ci.cartId === cart.cartId).sort((a, b) => a.cartItemId - b.cartItemId).map(ci => {
      const p = productById(ci.productId);
      return { cartItemId: ci.cartItemId, productId: ci.productId, productName: p.name, unitPrice: Number(p.price), quantity: ci.quantity, subtotalPrice: cents(Number(p.price) * ci.quantity) };
    });
  }
  function ownedCartItem(memberId, id) {
    const cart = cartOf(memberId);
    const item = cart && db().cart_item.find(ci => ci.cartItemId === Number(id) && ci.cartId === cart.cartId);
    if (!item) throw new HttpError(404, 'Cart item not found.');
    return item;
  }
  function bestRule(rules) {
    return rules.reduce((best, r) => {
      const percent = Number(r.discount_percent);
      return !best || percent > best.percent ? { percent, description: r.description } : best;
    }, null);
  }
  function calculateCheckout(memberId) {
    const items = getCartItems(memberId);
    if (!items.length) throw new HttpError(400, 'Your cart is empty.');
    const originalSubtotal = cents(items.reduce((s, i) => s + i.subtotalPrice, 0));
    const rules = db().product_discount_rule.filter(r => r.is_active);
    let productDiscountTotal = 0;
    const withDiscount = items.map(item => {
      const best = bestRule(rules.filter(r => r.discount_type === 'QUANTITY' && r.product_id === item.productId && item.quantity >= r.min_quantity));
      const discountAmount = best ? cents(item.subtotalPrice * (best.percent / 100)) : 0;
      productDiscountTotal += discountAmount;
      return Object.assign({}, item, { discountAmount, discountedSubtotal: cents(item.subtotalPrice - discountAmount), appliedDiscount: best });
    });
    productDiscountTotal = cents(productDiscountTotal);
    const cartRule = bestRule(rules.filter(r => r.discount_type === 'CART_VALUE' && Number(r.min_cart_value) <= originalSubtotal));
    const cartValueDiscountAmount = cartRule ? cents(originalSubtotal * (cartRule.percent / 100)) : 0;
    const discountedSubtotal = Math.max(0, cents(originalSubtotal - productDiscountTotal - cartValueDiscountAmount));
    const tier = db().delivery_fee_rule.filter(r => r.is_active).find(r =>
      discountedSubtotal >= Number(r.min_cart_value) && (r.max_cart_value === null || discountedSubtotal < Number(r.max_cart_value)));
    const deliveryFee = tier ? Number(tier.delivery_fee) : 0;
    return {
      items: withDiscount, originalSubtotal, productDiscountTotal,
      cartValueDiscount: cartRule ? Object.assign({}, cartRule, { amount: cartValueDiscountAmount }) : null,
      discountedSubtotal, deliveryFee, deliveryTierDescription: tier ? tier.description : null,
      grandTotal: cents(discountedSubtotal + deliveryFee),
    };
  }

  // database/place_orders.sql
  function placeOrders(memberId, address) {
    const out = { orderId: null, orderedCount: 0, unavailableCount: 0 };
    const cart = cartOf(memberId);
    if (!cart) return out;
    const items = db().cart_item.filter(ci => ci.cartId === cart.cartId).sort((a, b) => a.cartItemId - b.cartItemId);
    for (const ci of items) {
      const p = productById(ci.productId);
      if (!p.is_available) { out.unavailableCount++; continue; }
      if (out.orderId === null) {
        out.orderId = nextId('sale_order');
        db().sale_order.push({ order_id: out.orderId, member_id: memberId, order_date: now(), total_amount: 0, status: 'PACKING', delivery_address: address });
      }
      const subtotal = cents(Number(p.price) * ci.quantity);
      db().sale_order_item.push({ order_item_id: nextId('sale_order_item'), order_id: out.orderId, product_id: p.product_id, quantity: ci.quantity, unit_price: Number(p.price), subtotal });
      const o = db().sale_order.find(x => x.order_id === out.orderId);
      o.total_amount = cents(o.total_amount + subtotal);
      db().cart_item = db().cart_item.filter(x => x.cartItemId !== ci.cartItemId);
      out.orderedCount++;
    }
    return out;
  }

  /* ---------------- routes/auth.js ---------------- */

  K.post('/login', (req) => {
    const { email, password } = req.body;
    if (!email || !password) return ok({ success: false, message: 'Email and password are required' });
    const m = db().member.find(x => x.email === email);
    const role = m && roleOf(m.member_id);
    if (!m || !role) return ok({ success: false, message: 'Invalid email or password' });
    if (m.password !== password) return ok({ success: false, message: 'Invalid email or password' });
    K.session.set({ userId: m.member_id, userRole: role, userName: m.username, email });
    const redirectUrl = role === 'ADMIN' ? B + '/dashboard' : role === 'USER' ? B + '/member/products' : B + '/login';
    return ok({ success: true, message: 'Login successful', redirectUrl, user: { id: m.member_id, name: m.username, email: m.email, role } });
  });

  K.post('/register', (req) => {
    const { username, email, password, first_name, last_name } = req.body;
    if (!username || !email || !password || !first_name || !last_name) return ok({ success: false, message: 'All fields are required' });
    // register_member()
    if (!String(username).trim()) return ok({ success: false, message: 'Username cannot be empty.' });
    if (db().member.some(m => m.username === username)) return ok({ success: false, message: 'Username already taken.' });
    if (db().member.some(m => m.email === email)) return ok({ success: false, message: 'Email already registered.' });
    const id = nextId('member');
    db().member.push({ member_id: id, username, email, password, first_name, last_name, created_at: now() });
    db().member_role.push({ member_id: id, role: 'USER' });
    K.session.set({ userId: id, userRole: 'USER', userName: username, email });
    return ok({ success: true, message: 'Registration successful', redirectUrl: B + '/member/products' });
  });

  /* ---------------- routes/productsPage.js ---------------- */

  K.get('/member/me', auth((req, s) => ok({ success: true, user: { userId: s.userId, userName: s.userName, userRole: s.userRole } })));

  /* ---------------- routes/products.js ---------------- */

  K.get('/products', () => ok({ success: true, products: getAllProducts() }));
  K.get('/products/:id', (req) => {
    const p = productById(req.params.id);
    if (!p) return res.json(404, { success: false, message: 'Product not found' });
    return ok({ success: true, product: productRow(p) });
  });

  /* ---------------- routes/dashboard.js ---------------- */

  K.get('/dashboard/data', admin((req, s) => {
    const q = req.query;
    const filters = { startDate: q.start_date || null, endDate: q.end_date || null, productCategory: q.category || null, sortBy: q.sort_by || 'order_date', sortOrder: q.sort_order || 'DESC' };
    const categories = [...new Set(db().product.map(p => p.category).filter(Boolean))].sort();
    return ok({ success: true, orders: orderSummary(q), categories, filters, user: { name: s.userName } });
  }));
  K.get('/dashboard/products/unavailable', admin(() => ok({
    success: true,
    products: db().product.filter(p => !p.is_available).sort((a, b) => a.name.localeCompare(b.name))
      .map(p => ({ product_id: p.product_id, name: p.name, category: p.category, price: num(p.price) })),
  })));
  K.get('/dashboard/feedback/products', admin((req, s) => ok({ success: true, products: getAllProducts(), user: { name: s.userName } })));
  K.get('/dashboard/feedback/:productId', admin((req) => ok({ success: true, feedback: feedbackByProduct(req.params.productId) })));
  K.put('/dashboard/products/:productId/availability', admin((req) => {
    const p = productById(req.params.productId);
    if (!p) return ok(fnResult(false, 'Product not found.'));
    const v = req.body.is_available;
    p.is_available = v === true || v === 'true';
    return ok(fnResult(true, p.is_available ? 'Product marked as available.' : 'Product marked as unavailable.'));
  }));

  /* ---------------- routes/feedback_and_responses.js ---------------- */

  K.post('/feedback', auth((req, s) => {
    const { product_id, rating, comment } = req.body;
    const r = Number(rating);
    if (r < 1 || r > 5) return ok(fnResult(false, 'Rating must be between 1 and 5.'));
    if (comment == null || !String(comment).trim()) return ok(fnResult(false, 'Comment cannot be empty.'));
    if (!hasCompletedOrder(s.userId, product_id)) return ok(fnResult(false, 'You can only submit feedback for products from a completed order.'));
    if (db().feedback.some(f => f.member_id === s.userId && f.product_id === Number(product_id))) return ok(fnResult(false, 'You have already submitted feedback for this product.'));
    db().feedback.push({ feedback_id: nextId('feedback'), member_id: s.userId, product_id: Number(product_id), rating: r, comment, created_at: now(), updated_at: now() });
    return ok(fnResult(true, 'Feedback submitted successfully.'));
  }));
  K.get('/feedback/my', auth((req, s) => ok({
    success: true,
    feedback: db().feedback.filter(f => f.member_id === s.userId).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(f => ({
      feedback_id: f.feedback_id, product_id: f.product_id, product_name: productById(f.product_id).name,
      rating: f.rating, comment: f.comment, created_at: f.created_at, updated_at: f.updated_at,
    })),
  })));
  K.get('/feedback/product/:productId', auth((req) => ok({ success: true, feedback: feedbackByProduct(req.params.productId) })));
  K.put('/feedback/:id', auth((req, s) => {
    const { rating, comment } = req.body;
    const r = Number(rating);
    if (r < 1 || r > 5) return ok(fnResult(false, 'Rating must be between 1 and 5.'));
    if (comment == null || !String(comment).trim()) return ok(fnResult(false, 'Comment cannot be empty.'));
    const f = db().feedback.find(x => x.feedback_id === Number(req.params.id));
    if (!f) return ok(fnResult(false, 'Feedback not found.'));
    if (f.member_id !== s.userId) return ok(fnResult(false, 'You can only update your own feedback.'));
    Object.assign(f, { rating: r, comment, updated_at: now() });
    return ok(fnResult(true, 'Feedback updated successfully.'));
  }));
  K.del('/feedback/responses/:responseId', auth((req, s) => {
    const r = db().feedback_response.find(x => x.response_id === Number(req.params.responseId));
    if (!r) return ok(fnResult(false, 'Response not found.'));
    if (r.member_id !== s.userId) return ok(fnResult(false, 'You can only delete your own responses.'));
    db().feedback_response = db().feedback_response.filter(x => x !== r);
    return ok(fnResult(true, 'Response deleted successfully.'));
  }));
  K.del('/feedback/:id', auth((req, s) => {
    const f = db().feedback.find(x => x.feedback_id === Number(req.params.id));
    if (!f) return ok(fnResult(false, 'Feedback not found.'));
    if (f.member_id !== s.userId) return ok(fnResult(false, 'You can only delete your own feedback.'));
    db().feedback = db().feedback.filter(x => x !== f);
    db().feedback_response = db().feedback_response.filter(x => x.feedback_id !== f.feedback_id); // ON DELETE CASCADE
    return ok(fnResult(true, 'Feedback deleted successfully.'));
  }));
  K.post('/feedback/:id/responses', auth((req, s) => {
    const text = req.body.responseText;
    if (text == null || !String(text).trim()) return ok(fnResult(false, 'Response text cannot be empty.'));
    const f = db().feedback.find(x => x.feedback_id === Number(req.params.id));
    if (!f) return ok(fnResult(false, 'Feedback not found.'));
    if (f.member_id === s.userId) return ok(fnResult(false, 'You cannot respond to your own feedback.'));
    db().feedback_response.push({ response_id: nextId('feedback_response'), feedback_id: f.feedback_id, member_id: s.userId, response_text: String(text).trim(), created_at: now() });
    return ok(fnResult(true, 'Response submitted successfully.'));
  }));
  K.get('/feedback/:id/responses', auth((req) => ok({
    success: true,
    responses: db().feedback_response.filter(r => r.feedback_id === Number(req.params.id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(r => ({ response_id: r.response_id, feedback_id: r.feedback_id, member_id: r.member_id, username: memberById(r.member_id).username, response_text: r.response_text, created_at: r.created_at })),
  })));

  /* ---------------- routes/orders.js ---------------- */

  K.get('/orders/check/:productId', auth((req, s) => {
    const pid = Number(req.params.productId);
    const packing = db().sale_order
      .filter(o => o.member_id === s.userId && o.status === 'PACKING' && db().sale_order_item.some(i => i.order_id === o.order_id && i.product_id === pid))
      .sort((a, b) => b.order_date.localeCompare(a.order_date))[0];
    return ok({ success: true, packingOrderId: packing ? packing.order_id : null, hasCompleted: hasCompletedOrder(s.userId, pid) });
  }));
  K.put('/orders/:orderId/status', admin((req) => {
    const status = req.body.status;
    if (!['PACKING', 'COMPLETED', 'CANCELLED'].includes(status)) return ok(fnResult(false, 'Invalid status. Must be PACKING, COMPLETED, or CANCELLED.'));
    const o = db().sale_order.find(x => x.order_id === Number(req.params.orderId));
    if (!o) return ok(fnResult(false, 'Order not found.'));
    o.status = status;
    return ok(fnResult(true, 'Order status updated to ' + status + '.'));
  }));
  K.put('/orders/:orderId/cancel', auth((req, s) => {
    const o = db().sale_order.find(x => x.order_id === Number(req.params.orderId));
    if (!o) return ok(fnResult(false, 'Order not found.'));
    if (o.member_id !== s.userId) return ok(fnResult(false, 'You can only cancel your own orders.'));
    if (o.status !== 'PACKING') return ok(fnResult(false, 'Only orders with PACKING status can be cancelled.'));
    o.status = 'CANCELLED';
    return ok(fnResult(true, 'Order cancelled successfully.'));
  }));
  K.get('/orders/my', auth((req, s) => {
    const rows = [];
    db().sale_order.filter(o => o.member_id === s.userId).sort((a, b) => b.order_date.localeCompare(a.order_date)).forEach(o => {
      db().sale_order_item.filter(i => i.order_id === o.order_id).forEach(i => {
        rows.push({
          order_id: o.order_id, order_date: o.order_date, status: o.status, total_amount: num(o.total_amount),
          delivery_address: o.delivery_address, product_id: i.product_id, product_name: productById(i.product_id).name,
          quantity: i.quantity, unit_price: num(i.unit_price), subtotal: num(i.subtotal),
        });
      });
    });
    return ok({ success: true, orders: rows });
  }));
  K.post('/orders', auth((req, s) => {
    const qty = Number(req.body.quantity || 1);
    const address = req.body.delivery_address || '';
    if (qty <= 0) return ok(fnResult(false, 'Quantity must be at least 1.', { order_id: null }));
    if (!String(address).trim()) return ok(fnResult(false, 'Delivery address cannot be empty.', { order_id: null }));
    const p = productById(req.body.product_id);
    if (!p || !p.is_available) return ok(fnResult(false, 'Product not found or unavailable.', { order_id: null }));
    const id = nextId('sale_order');
    const subtotal = cents(Number(p.price) * qty);
    db().sale_order.push({ order_id: id, member_id: s.userId, order_date: now(), total_amount: subtotal, status: 'PACKING', delivery_address: address });
    db().sale_order_item.push({ order_item_id: nextId('sale_order_item'), order_id: id, product_id: p.product_id, quantity: qty, unit_price: Number(p.price), subtotal });
    return ok(fnResult(true, 'Order placed successfully.', { order_id: id }));
  }));

  /* ---------------- routes/cart.js (controllers/cartController.js) ---------------- */

  K.post('/cart/items', auth(wrap((req, s) => {
    const qty = validateQty(req.body.quantity);
    const pid = Number(req.body.product_id);
    if (!Number.isInteger(pid)) throw new HttpError(400, 'Product id must be a valid number.');
    if (!productById(pid)) throw new HttpError(404, `Product with id ${pid} does not exist.`);
    let cart = cartOf(s.userId);
    if (!cart) { cart = { cartId: nextId('cart'), memberId: s.userId, createdAt: now() }; db().cart.push(cart); }
    let item = db().cart_item.find(ci => ci.cartId === cart.cartId && ci.productId === pid);
    if (item) { item.quantity += qty; item.updatedAt = now(); }
    else { item = { cartItemId: nextId('cart_item'), cartId: cart.cartId, productId: pid, quantity: qty, createdAt: now(), updatedAt: now() }; db().cart_item.push(item); }
    return ok({ success: true, item: cartItemOut(item) });
  })));
  K.get('/cart/items', auth((req, s) => ok({ success: true, items: getCartItems(s.userId) })));
  K.put('/cart/items/:cartItemId', auth(wrap((req, s) => {
    const qty = validateQty(req.body.quantity);
    const item = ownedCartItem(s.userId, req.params.cartItemId);
    item.quantity = qty; item.updatedAt = now();
    return ok({ success: true, item: cartItemOut(item) });
  })));
  K.del('/cart/items/:cartItemId', auth(wrap((req, s) => {
    const item = ownedCartItem(s.userId, req.params.cartItemId);
    db().cart_item = db().cart_item.filter(ci => ci !== item);
    return ok({ success: true, item: cartItemOut(item) });
  })));
  K.get('/cart/summary', auth((req, s) => {
    const items = getCartItems(s.userId);
    const summary = items.reduce((a, i) => ({ totalQuantity: a.totalQuantity + i.quantity, totalCheckoutPrice: a.totalCheckoutPrice + i.subtotalPrice }), { totalQuantity: 0, totalCheckoutPrice: 0 });
    summary.totalCheckoutPrice = cents(summary.totalCheckoutPrice);
    return ok({ success: true, summary });
  }));

  /* ---------------- routes/checkout.js (controllers/checkoutController.js) ---------------- */

  K.get('/checkout/summary', auth(wrap((req, s) => ok({ success: true, summary: calculateCheckout(s.userId) }))));
  K.get('/checkout/promotions', auth(() => ok({
    success: true,
    promotions: {
      discounts: db().product_discount_rule.filter(r => r.is_active).sort((a, b) => a.discount_id - b.discount_id).map(r => ({
        discountId: r.discount_id, discountType: r.discount_type, productName: r.product_id ? productById(r.product_id).name : null,
        discountPercent: Number(r.discount_percent), description: r.description,
      })),
      deliveryTiers: db().delivery_fee_rule.filter(r => r.is_active).sort((a, b) => a.min_cart_value - b.min_cart_value).map(r => ({
        ruleId: r.rule_id, deliveryFee: Number(r.delivery_fee), description: r.description,
      })),
    },
  })));
  K.post('/checkout/place-order', auth((req, s) => {
    const address = String(req.body.delivery_address || '').trim();
    if (!address) return res.json(400, { success: false, message: 'Please enter a delivery address.' });
    return ok({ success: true, result: placeOrders(s.userId, address) });
  }));

  /* ---------------- page guards (ensureAuthenticated / ensureAdmin on page routes) ---------------- */

  const page = K.page();
  const s = K.session.get();
  const go = (p) => location.replace(B + p);
  if (page === '/logout') { K.session.clear(); go('/login'); }
  else if (page === '/') { go(s ? (s.userRole === 'ADMIN' ? '/dashboard' : '/member/products') : '/login'); }
  else if (/^\/(dashboard)(\/|$)/.test(page)) { if (!s) go('/login'); else if (s.userRole !== 'ADMIN') go('/member/products'); }
  else if (/^\/(member|cart|checkout)(\/|$)/.test(page)) { if (!s) go('/login'); }

  // Phones: the dashboard's availability table isn't inside .table-responsive like the
  // project's other tables, so let it scroll sideways instead of widening the page.
  const mobileCss = document.createElement('style');
  mobileCss.textContent = '@media (max-width: 700px) { table:has(#product-availability-tbody) { display: block; overflow-x: auto; white-space: nowrap; } }';
  document.head.appendChild(mobileCss);

  K.resetTo(B + '/login');
  K.guide(`
    <p>This is the project's real frontend. A small in-browser server stands in for the Node.js + PostgreSQL backend, using the same rules as the repo's routes, Prisma models and stored procedures.</p>
    <ol>
      <li>Log in as the customer <code>teddy@example.com</code> / <code>Password123</code>. Add dishes to the cart. Buy 3+ Margherita Pizzas or spend $100+ to see discounts and delivery-fee tiers at checkout.</li>
      <li>Leave a review on <i>Fish and Chips</i> (from a completed order).</li>
      <li>Log out, then log in as the admin <code>sally@example.com</code> / <code>Password123</code>. Filter orders, mark one COMPLETED, toggle product availability and reply to feedback.</li>
    </ol>
    <p class="note">Data is saved in your browser. Click <b>Reset</b> to restore the sample data.</p>`);
})();
