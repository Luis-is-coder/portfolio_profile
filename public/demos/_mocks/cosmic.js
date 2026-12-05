/*
 * In-browser stand-in for the CosmicWellness backend (Node.js + Express + MySQL).
 *
 * Each handler follows the middleware chain in src/routes/*.js and the SQL in
 * src/models/*.js: same validation order, status codes, messages and JSON shapes.
 * JWTs become opaque demo tokens and bcrypt becomes a plain comparison, because
 * nothing here leaves the browser.
 *
 * Two upstream quirks are handled as the code intends rather than as written:
 *  - PUT /planets/:id and PUT /spaceShipSkins/:id compare against an undefined
 *    "current distance/points", so saving without changing the distance always
 *    returned 409. Here a planet/skin no longer collides with itself.
 *  - GET /users/:id referenced an undefined variable; here it returns the user.
 */
(function () {
  'use strict';
  const K = window.DemoKit;
  const { res } = K;
  const json = res.json;

  const db = () => K.db();
  const now = () => new Date().toISOString();
  const nextId = (t) => K.nextId(t);
  const userById = (id) => db().User.find(u => u.user_id === Number(id));

  /* ---------------- completion pipeline (user_completionControllers.js) ---------------- */

  function completeChallenge(userId, challengeId, details) {
    const d = db();
    const ch = d.WellnessChallenge.find(c => c.challenge_id === challengeId);
    const u = userById(userId);
    const loc = d.UserLocation.find(l => l.user_id === userId);
    const ship = d.Spaceships.find(s => s.user_id === userId);
    if (!ch || !u || !loc || !ship) return json(404, { message: 'Challenge or User not found' });

    const newPoints = u.points + ch.points;
    const planets = d.Planets.slice().sort((a, b) => a.distance_from_earth - b.distance_from_earth)
      .map(p => ({ planet_id: p.planet_id, planet_name: p.planet_name, distance_from_earth: p.distance_from_earth, description: p.description,
        user_reached: d.UserPlanetsRel.some(r => r.user_id === userId && r.planet_id === p.planet_id) ? userId : null }));
    const unlockablePlanets = planets.filter(p => p.user_reached === null && newPoints >= p.distance_from_earth);
    const reachedCount = planets.filter(p => p.user_reached !== null).length;
    const skins = d.spaceShipSkins.slice().sort((a, b) => a.points_required - b.points_required)
      .map(s => ({ skin_id: s.skin_id, skin_name: s.skin_name, points_required: s.points_required, description: s.description,
        user_owned: d.UserSkinsRel.some(r => r.user_id === userId && r.skin_id === s.skin_id) ? userId : null }));
    const unlockableSkins = skins.filter(s => s.user_owned === null && newPoints >= s.points_required);

    u.points = newPoints;
    unlockablePlanets.forEach(p => d.UserPlanetsRel.push({ user_id: userId, planet_id: p.planet_id, acquired_on: now() }));
    unlockableSkins.forEach(s => d.UserSkinsRel.push({ user_id: userId, skin_id: s.skin_id, acquired_on: now() }));
    loc.current_planet = unlockablePlanets.length ? unlockablePlanets[unlockablePlanets.length - 1].planet_name : loc.current_planet;
    loc.no_of_planets_reached = reachedCount + unlockablePlanets.length;
    if (unlockableSkins.length) {
      const last = unlockableSkins[unlockableSkins.length - 1];
      ship.skin = last.skin_name; ship.level = last.skin_id;
    }
    ship.fuel = newPoints;
    const completion_id = nextId('UserCompletion');
    d.UserCompletion.push({ completion_id, challenge_id: challengeId, user_id: userId, details: String(details), completed_on: now() });

    return json(201, {
      completion_id, challenge_id: challengeId, challenge_description: ch.description,
      no_of_challenges_completed_by_user: d.UserCompletion.filter(c => c.user_id === userId).length,
      current_userpoint: newPoints, details,
      unlocked_planets: unlockablePlanets, current_planet: loc.current_planet,
      no_of_planets_reached: d.UserPlanetsRel.filter(r => r.user_id === userId).length,
      unlocked_spaceShipSkins: unlockableSkins,
      no_of_spaceShip_skins_owned: d.UserSkinsRel.filter(r => r.user_id === userId).length,
      current_spaceShip_level: ship.level, current_spaceShip_skin: ship.skin,
    });
  }

  function createUserRecords(d, username, email, password) {
    const user_id = nextId('User');
    d.User.push({ user_id, username, points: 0, email, password, tiktok: '', created_on: now() });
    d.UserLocation.push({ user_id, current_planet: 'Earth', no_of_planets_reached: 0 });
    d.Spaceships.push({ spaceship_id: nextId('Spaceships'), user_id, name: 'Apolo ' + username, level: 1, skin: 'Iron Vortex', fuel: 0 });
    return user_id;
  }

  /* ---------------- seed ---------------- */
  // src/configs/initTables.js only creates empty tables, so this sample data is
  // added for the demo: a starter set of planets, skins and challenges, plus a
  // few explorers whose progress is produced by the real completion pipeline.

  K.seed((d) => {
    Object.assign(d, {
      User: [], UserLocation: [], Spaceships: [], UserCompletion: [], UserPlanetsRel: [], UserSkinsRel: [],
      Planets: [], spaceShipSkins: [], WellnessChallenge: [], tokens: {},
    });

    const amy = createUserRecords(d, 'astro_amy', 'amy@cosmic.dev', 'Galaxy123!');
    const ken = createUserRecords(d, 'nova_ken', 'ken@cosmic.dev', 'Galaxy123!');
    const raj = createUserRecords(d, 'stellar_raj', 'raj@cosmic.dev', 'Galaxy123!');
    const demo = createUserRecords(d, 'demo_explorer', 'demo@cosmic.dev', 'Cosmic123!');

    [
      ['Moon', 20, 'Our closest neighbour. A quiet first stop on every journey.'],
      ['Mars', 50, 'The red planet. Dusty canyons and the tallest volcano in the solar system.'],
      ['Jupiter', 100, 'A gas giant whose Great Red Spot is a storm larger than Earth.'],
      ['Saturn', 160, 'Home of the iconic rings, made of ice and rock.'],
      ['Neptune', 240, 'An icy blue world with the fastest winds ever recorded.'],
      ['Kepler-22b', 350, 'A distant super-Earth in the habitable zone of its star.'],
    ].forEach(([n, dist, desc], i) => d.Planets.push({ planet_id: nextId('Planets'), planet_name: n, distance_from_earth: dist, description: desc, creator_id: i < 3 ? amy : ken, created_on: now() }));

    [
      ['Iron Vortex', 0, 'The default hull: sturdy, dependable and battle-scarred.'],
      ['Solar Flare', 40, 'Plated in heat-resistant gold that glows near any star.'],
      ['Nebula Drift', 90, 'Shimmering violet panels that blend into deep space.'],
      ['Quantum Shadow', 170, 'A matte-black stealth finish that absorbs light.'],
      ['Celestial Phoenix', 260, 'Legendary crimson wings, earned only by the most dedicated.'],
    ].forEach(([n, pts, desc], i) => d.spaceShipSkins.push({ skin_id: nextId('spaceShipSkins'), skin_name: n, points_required: pts, description: desc, creator_id: i < 2 ? null : raj, created_on: now() }));

    [
      [amy, 'Drink 8 glasses of water today', 10],
      [amy, 'Take a 30-minute walk outside', 20],
      [ken, 'Meditate for 10 minutes', 15],
      [ken, 'Get 8 hours of sleep tonight', 25],
      [raj, 'Stay off social media for 3 hours', 30],
      [raj, 'Cook a healthy meal at home', 20],
      [amy, 'Do a 20-minute home workout', 35],
      [ken, 'Read a book for 30 minutes', 15],
      [raj, 'Write down three things you are grateful for', 10],
      [amy, 'Stretch for 15 minutes before bed', 15],
    ].forEach(([c, desc, pts]) => d.WellnessChallenge.push({ challenge_id: nextId('WellnessChallenge'), creator_id: c, description: desc, points: pts }));
    // +10 points per challenge created (wellness_challengeControllers.updatePointByUserId)
    d.WellnessChallenge.forEach(ch => { userById(ch.creator_id).points += 10; });

    const plan = { [amy]: [1, 2, 3, 4, 5, 6, 7], [ken]: [1, 3, 5, 8, 9], [raj]: [2, 4, 10] };
    Object.entries(plan).forEach(([uid, ids]) => ids.forEach(cid => completeChallenge(Number(uid), cid, 'Completed via the CosmicWellness app')));
    void demo;
  });

  /* ---------------- auth helpers (jwtMiddleware.js) ---------------- */

  function issueToken(userId) {
    const token = 'demo.' + btoa(JSON.stringify({ userId, timestamp: now() })).replace(/=+$/, '') + '.' + Math.random().toString(36).slice(2, 10);
    db().tokens[token] = userId;
    return token;
  }
  function verify(handler) {
    return (req) => {
      const h = req.headers.authorization;
      if (!h || !h.startsWith('Bearer ')) return json(401, { error: 'No token provided' });
      const t = h.substring(7);
      if (!t) return json(401, { error: 'No token provided' });
      const userId = db().tokens[t];
      if (userId === undefined) return json(401, { error: 'Invalid token' });
      return handler(req, userId);
    };
  }
  const validId = (v) => !(isNaN(v) || Number(v) <= 0);

  function isValidPassword(p) {
    return p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[!@#$%^&*(),.?":{}|<>]/.test(p);
  }
  const WEAK = "To be a strong password, it must be at least 8 word-long using a mix of numbers and characters, a mix of capital letters and small letters and contain at least one special character. E.g. 'HelloWorld1!";

  /* ---------------- mainRoutes.js ---------------- */

  K.post('/api/register', (req) => {
    const b = req.body;
    if (b.username == undefined || b.email == undefined || b.password == undefined)
      return json(400, { message: 'Error: one of the user authentication data is undefined. There must be username, email and password.' });
    if (b.username.length === 0) return json(400, { message: 'Error: user name cannot be empty' });
    if (b.email.length === 0) return json(400, { message: 'Error: email cannot be empty' });
    if (b.password.length === 0) return json(400, { message: 'Error: password cannot be empty' });
    if (db().User.some(u => u.username === b.username || u.email === b.email)) return json(409, { message: 'Username or email already exists' });
    if (!isValidPassword(String(b.password))) return json(400, { message: WEAK });
    const id = createUserRecords(db(), String(b.username), String(b.email), String(b.password));
    return json(200, { token: issueToken(id) });
  });

  K.post('/api/login', (req) => {
    const b = req.body;
    if (b.username == undefined || b.password == undefined) return res.text(400, 'Error: username/password is undefined');
    const u = db().User.find(x => x.username === b.username); // COLLATE utf8mb4_bin
    if (!u) return json(404, { message: 'Login failed !!' });
    if (u.password !== b.password) return json(401, { message: 'Login failed !!' });
    return json(200, { message: 'User ' + u.username + ' logged in successfully.', token: issueToken(u.user_id) });
  });

  /* ---------------- userRoutes.js ---------------- */

  const publicUser = (u) => ({ user_id: u.user_id, username: u.username, points: u.points, email: u.email, created_on: u.created_on });

  K.get('/api/users/token/info', verify((req, uid) => {
    const u = userById(uid);
    return u ? json(200, publicUser(u)) : json(404, { message: 'User not found' });
  }));

  K.get('/api/users/token/profile', verify((req, uid) => {
    const d = db();
    const u = userById(uid);
    if (!u) return json(404, { message: 'User not found' });
    const loc = d.UserLocation.find(l => l.user_id === uid) || {};
    const ship = d.Spaceships.find(s => s.user_id === uid) || {};
    const skin = (id) => d.spaceShipSkins.find(s => s.skin_id === id);
    const cur = skin(ship.level), next = skin((ship.level || 0) + 1);
    const p = {
      cosmic_points: u.points, spaceship_level: ship.level, spaceship_skin: ship.skin,
      next_level_points_required: next ? next.points_required : null,
    };
    const progress = p.next_level_points_required ? ((p.cosmic_points / p.next_level_points_required) * 100).toFixed(1) : 100;
    return json(200, {
      user_id: u.user_id, username: u.username, member_since: u.created_on,
      current_planet: loc.current_planet || 'Earth',
      spaceship_level: ship.level || 1,
      current_skin_name: (cur && cur.skin_name) || ship.skin,
      current_skin_description: (cur && cur.description) || 'Default skin',
      next_level: (ship.level || 1) + 1,
      next_skin_name: (next && next.skin_name) || 'Max Level',
      next_skin_description: (next && next.description) || 'You have reached maximum level',
      next_level_points_required: p.next_level_points_required || p.cosmic_points,
      progress_percentage: progress,
      cosmic_points: u.points || 0,
      challenges_completed: d.UserCompletion.filter(c => c.user_id === uid).length || 0,
      skins_acquired: d.UserSkinsRel.filter(r => r.user_id === uid).length || 0,
      no_of_planets_reached: loc.no_of_planets_reached || 0,
      challenges_created: d.WellnessChallenge.filter(c => c.creator_id === uid).length || 0,
      planets_created: d.Planets.filter(x => x.creator_id === uid).length || 0,
      skins_created: d.spaceShipSkins.filter(x => x.creator_id === uid).length,
    });
  }));

  K.get('/api/users/stats/total', () => json(200, { total_users: db().User.length }));

  K.get('/api/users/stats/leaderboard', () => {
    const d = db();
    const rows = d.User.slice().sort((a, b) => b.points - a.points).slice(0, 3).map(u => {
      const s = d.Spaceships.find(x => x.user_id === u.user_id) || {};
      return { user_id: u.user_id, username: u.username, points: u.points, spaceship_level: s.level ?? null, spaceship_skin: s.skin ?? null,
        challenges_completed: d.UserCompletion.filter(c => c.user_id === u.user_id).length };
    });
    return json(200, { leaderboard: rows });
  });

  K.get('/api/users', () => json(200, db().User.map(u => Object.assign(publicUser(u), { tiktok: u.tiktok }))));

  K.get('/api/users/:user_id', (req) => {
    if (!validId(req.params.user_id)) return res.text(400, 'Invalid user ID');
    const u = userById(req.params.user_id);
    return u ? json(200, publicUser(u)) : json(404, { message: 'User not found' });
  });

  function verifyCredentials(req) {
    const u = userById(req.params.user_id);
    const b = req.body;
    if (!u) return json(404, { message: 'User not found' });
    if (u.username !== String(b.username)) return json(400, { message: 'Wrong username !!' });
    if (u.email !== String(b.email)) return json(400, { message: 'Wrong email !!' });
    if (u.password !== b.password) return json(401, { message: 'Login failed !!' });
    return null;
  }

  K.put('/api/users/:user_id', (req) => {
    const b = req.body;
    if ([b.username, b.email, b.password, b.updated_username, b.updated_email, b.updated_password].some(v => v == undefined))
      return json(400, { message: 'Error: one of the user authentication data is undefined. There must be username, email and password to verify user credentials and updated username, email and password to update.' });
    if (b.username.length === 0) return json(400, { message: 'Error: username cannot be empty' });
    if (b.email.length === 0) return json(400, { message: 'Error: email cannot be empty' });
    if (b.password.length === 0) return json(400, { message: 'Error: password cannot be empty' });
    if (b.updated_username.length === 0) return json(400, { message: 'Error: updated_username cannot be empty' });
    if (b.updated_email.length === 0) return json(400, { message: 'Error: updated_email cannot be empty' });
    if (b.updated_password.length === 0) return json(400, { message: 'Error: updated_password cannot be empty' });
    if (!validId(req.params.user_id)) return res.text(400, 'Invalid user ID');
    const bad = verifyCredentials(req);
    if (bad) return bad;
    if (String(b.updated_username) !== String(b.username) && db().User.some(u => u.username === String(b.updated_username)))
      return json(409, { message: 'Error: username already exists' });
    if (!isValidPassword(String(b.updated_password))) return json(400, { message: WEAK });
    const id = Number(req.params.user_id);
    const ship = db().Spaceships.find(s => s.user_id === id);
    if (!ship) return json(404, { message: 'User not found' });
    ship.name = 'Apolo ' + String(b.updated_username);
    Object.assign(userById(id), { username: String(b.updated_username), email: String(b.updated_email), password: String(b.updated_password) });
    return json(200, { message: `User credentials with user_id: ${id} is updated.` });
  });

  K.del('/api/users/:user_id', (req) => {
    if (!validId(req.params.user_id)) return res.text(400, 'Invalid user ID');
    const b = req.body;
    if (b.username == undefined || b.email == undefined || b.password == undefined)
      return json(400, { message: 'Error: one of the user authentication data is undefined. There must be username, email and password.' });
    if (b.username.length === 0) return json(400, { message: 'Error: user name cannot be empty' });
    if (b.email.length === 0) return json(400, { message: 'Error: email cannot be empty' });
    if (b.password.length === 0) return json(400, { message: 'Error: password cannot be empty' });
    const bad = verifyCredentials(req);
    if (bad) return bad;
    const id = Number(req.params.user_id);
    const d = db();
    d.UserCompletion = d.UserCompletion.filter(x => x.user_id !== id);
    d.UserPlanetsRel = d.UserPlanetsRel.filter(x => x.user_id !== id);
    d.UserSkinsRel = d.UserSkinsRel.filter(x => x.user_id !== id);
    d.User = d.User.filter(x => x.user_id !== id);
    d.UserLocation = d.UserLocation.filter(x => x.user_id !== id);
    d.Spaceships = d.Spaceships.filter(x => x.user_id !== id);
    Object.keys(d.tokens).forEach(t => { if (d.tokens[t] === id) delete d.tokens[t]; });
    return json(200, { message: 'User, Spaceship, location, completion and relations are deleted successfully' });
  });

  /* ---------------- user_completionRoutes.js ---------------- */

  K.post('/api/userCompletion/:challenge_id', verify((req, uid) => {
    if (!validId(req.params.challenge_id)) return res.text(400, 'Invalid challenge ID');
    const cid = Number(req.params.challenge_id);
    if (db().UserCompletion.some(c => c.user_id === uid && c.challenge_id === cid))
      return json(409, { message: 'This challenge is already completed by this user.' });
    return completeChallenge(uid, cid, req.body.details);
  }));

  K.get('/api/userCompletion/:challenge_id/attempts', (req) => {
    if (!validId(req.params.challenge_id)) return res.text(400, 'Invalid challenge ID');
    const cid = Number(req.params.challenge_id);
    if (!db().WellnessChallenge.some(c => c.challenge_id === cid)) return json(404, { message: `Challenge with challenge_id ${cid} does not exist.` });
    const rows = db().UserCompletion.filter(c => c.challenge_id === cid).map(c => ({ user_id: c.user_id, details: c.details, completed_on: c.completed_on }));
    return rows.length ? json(200, rows) : json(404, { message: 'No one attempted this challenge' });
  });

  /* ---------------- wellness_challengeRoutes.js ---------------- */

  function validateChallenge(b) {
    if (b.description == undefined || b.points == undefined) return json(400, { message: 'Error: description and points are required' });
    if (b.description.length === 0) return json(400, { message: 'Error: description cannot be empty' });
    if (typeof b.points !== 'number' || isNaN(b.points) || b.points <= 0) return json(400, { message: 'Error: points must be a valid number greater than 0' });
    return null;
  }
  function checkCreator(table, idKey, id, uid, label) {
    const row = db()[table].find(r => r[idKey] === id);
    if (!row) return json(404, { message: `${label} with ${idKey}:${id} not found` });
    if (row.creator_id !== uid) return json(403, { message: `Only the creator can modify this ${label.toLowerCase()}.` });
    return null;
  }

  K.get('/api/challenges/user/status', verify((req, uid) => {
    const d = db();
    const rows = d.WellnessChallenge.slice().sort((a, b) => a.points - b.points).map(c => {
      const uc = d.UserCompletion.find(x => x.challenge_id === c.challenge_id && x.user_id === uid);
      return { challenge_id: c.challenge_id, creator_id: c.creator_id, description: c.description, points: c.points,
        user_completed: uc ? uid : null, completion_details: uc ? uc.details : null, completed_on: uc ? uc.completed_on : null };
    });
    const done = rows.filter(c => c.user_completed !== null);
    return json(200, { all_challenges: rows, completed_challenges: done, uncompleted_challenges: rows.filter(c => c.user_completed === null), total_challenges: rows.length, challenges_completed_count: done.length });
  }));

  K.get('/api/challenges/user/created', verify((req, uid) => {
    const rows = db().WellnessChallenge.filter(c => c.creator_id === uid).sort((a, b) => b.challenge_id - a.challenge_id);
    return json(200, { created_challenges: rows, total_created: rows.length });
  }));

  K.post('/api/challenges', verify((req, uid) => {
    const bad = validateChallenge(req.body);
    if (bad) return bad;
    const desc = String(req.body.description);
    if (db().WellnessChallenge.some(c => c.description === desc)) return json(409, { message: 'Error: challenge already exists' });
    if (Number(req.body.points) > 50) return json(400, { message: 'Rewarding points cannot exceed 50.' });
    const u = userById(uid);
    if (!u) return json(404, { message: 'User not found' });
    u.points += 10;
    const challenge_id = nextId('WellnessChallenge');
    db().WellnessChallenge.push({ challenge_id, creator_id: uid, description: desc, points: Number(req.body.points) });
    return json(201, { challenge_id, description: desc, creator_id: uid, points: Number(req.body.points), creator_award: 10, current_user_points: u.points });
  }));

  K.put('/api/challenges/:challenge_id', verify((req, uid) => {
    if (!validId(req.params.challenge_id)) return res.text(400, 'Invalid challenge ID');
    const id = Number(req.params.challenge_id);
    const bad = checkCreator('WellnessChallenge', 'challenge_id', id, uid, 'Challenge') || validateChallenge(req.body);
    if (bad) return bad;
    if (Number(req.body.points) > 50) return json(400, { message: 'Rewarding points cannot exceed 50.' });
    const c = db().WellnessChallenge.find(x => x.challenge_id === id);
    c.description = String(req.body.description); c.points = Number(req.body.points);
    return json(200, { message: `Challenge with challenge_id ${id} is updated`, challenge_id: id, creator_id: uid, description: c.description, points: c.points });
  }));

  K.del('/api/challenges/:challenge_id', verify((req, uid) => {
    if (!validId(req.params.challenge_id)) return res.text(400, 'Invalid challenge ID');
    const id = Number(req.params.challenge_id);
    const bad = checkCreator('WellnessChallenge', 'challenge_id', id, uid, 'Challenge');
    if (bad) return bad;
    db().WellnessChallenge = db().WellnessChallenge.filter(c => c.challenge_id !== id);
    return res.empty(204);
  }));

  K.get('/api/challenges', () => json(200, db().WellnessChallenge));
  K.get('/api/challenges/:challenge_id', (req) => {
    if (!validId(req.params.challenge_id)) return res.text(400, 'Invalid challenge ID');
    const c = db().WellnessChallenge.find(x => x.challenge_id === Number(req.params.challenge_id));
    return c ? json(200, c) : json(404, { message: 'Challenge not found' });
  });

  /* ---------------- planetsRoutes.js / spaceShipSkinsRoutes.js ---------------- */

  function collectionRoutes(o) {
    // o: { path, table, id, name, value, label, maxKey, statusKeys, reachedKey, unitMsg, dupValueMsg, dupValueUpdMsg, notFound, createExtra, valueInvalidMsg }
    const P = '/api/' + o.path;
    const rows = () => db()[o.table];
    const maxValue = () => rows().reduce((m, r) => (m === null || r[o.value] > m ? r[o.value] : m), null);

    K.get(P + '/' + o.maxRoute, () => { const m = maxValue() || 0; return json(200, { [o.maxKey]: m, minimum_required: m }); });

    K.get(P + '/user/status', verify((req, uid) => {
      const rel = db()[o.relTable];
      const all = rows().slice().sort((a, b) => a[o.value] - b[o.value]).map(r => {
        const x = rel.find(e => e.user_id === uid && e[o.id] === r[o.id]);
        return { [o.id]: r[o.id], [o.name]: r[o.name], [o.value]: r[o.value], description: r.description, [o.relUserKey]: x ? uid : null, acquired_on: x ? x.acquired_on : null };
      });
      const yes = all.filter(r => r[o.relUserKey] !== null);
      return json(200, { [o.statusKeys[0]]: all, [o.statusKeys[1]]: yes, [o.statusKeys[2]]: all.filter(r => r[o.relUserKey] === null), [o.statusKeys[3]]: all.length, [o.statusKeys[4]]: yes.length });
    }));

    K.get(P + '/user/created', verify((req, uid) => {
      const mine = rows().filter(r => r.creator_id === uid).sort((a, b) => b.created_on.localeCompare(a.created_on) || b[o.id] - a[o.id]);
      return json(200, { [o.createdKey]: mine, total_created: mine.length });
    }));

    if (o.getById) K.get(P + '/:id', (req) => {
      if (!validId(req.params.id)) return res.text(400, 'Invalid ' + o.id);
      const r = rows().find(x => x[o.id] === Number(req.params.id));
      return r ? json(200, r) : json(404, { message: o.label + ' not found' });
    });

    function minCheck(v) {
      const m = maxValue();
      if (m !== null && v < m) return json(400, { message: o.minMsg(m, v) });
      return null;
    }

    K.post(P, verify((req, uid) => {
      const b = req.body;
      if (b[o.name] == undefined || b[o.value] == undefined || b.description == undefined) return json(400, { message: o.missingMsg });
      if (b[o.name].length === 0) return json(400, { message: `Error: ${o.word} name cannot be empty` });
      if (isNaN(b[o.value]) || b[o.value] <= 0) return res.text(400, o.valueInvalidMsg);
      if (b.description.length === 0) return json(400, { message: 'Error: description cannot be empty' });
      const v = Number(b[o.value]);
      const bad = minCheck(v);
      if (bad) return bad;
      if (rows().some(r => r[o.name] === String(b[o.name]))) return json(409, { message: o.dupNameMsg });
      if (rows().some(r => r[o.value] === v)) return json(409, { message: o.dupValueMsg });
      const id = nextId(o.table);
      const row = { [o.id]: id, [o.name]: String(b[o.name]), [o.value]: v, description: String(b.description), creator_id: uid, created_on: now() };
      rows().push(row);
      return json(201, Object.assign({ [o.id]: id, [o.name]: row[o.name], [o.value]: v, description: row.description, creator_id: uid }, o.createExtra || {}));
    }));

    K.put(P + '/:id', verify((req, uid) => {
      if (!validId(req.params.id)) return res.text(400, 'Invalid ' + o.id);
      const id = Number(req.params.id);
      const bad1 = checkCreator(o.table, o.id, id, uid, o.label);
      if (bad1) return bad1;
      const b = req.body;
      const un = 'updated_' + o.name, uv = 'updated_' + o.value;
      if (b[o.name] == undefined || b[un] == undefined || b[uv] == undefined || b.updated_description == undefined) return json(400, { message: o.missingUpdMsg });
      if (b[o.name].length === 0) return json(400, { message: `Error: ${o.word} name cannot be empty` });
      if (b[un].length === 0) return json(400, { message: `Error: updated ${o.word} name cannot be empty` });
      if (isNaN(b[uv]) || b[uv] <= 0) return res.text(400, o.valueInvalidMsg);
      if (b.updated_description.length === 0) return json(400, { message: 'Error: description cannot be empty' });
      const byName = rows().find(r => r[o.name] === String(b[o.name]));
      const target = rows().find(r => r[o.id] === id);
      if (!byName || target[o.name] !== String(b[o.name])) {
        return json(404, { message: `Your provided ${o.id} and ${o.name} are not related. By this ${o.id} ${id}, you are updating ${target[o.name]}, not ${b[o.name]}. Correct ${o.id} for ${b[o.name]} is ${byName ? byName[o.id] : undefined}. ` });
      }
      const v = Number(b[uv]);
      const bad2 = minCheck(v);
      if (bad2) return bad2;
      if (String(b[un]) !== String(b[o.name]) && rows().some(r => r[o.name] === String(b[un]))) return json(409, { message: o.dupNameUpdMsg });
      if (rows().some(r => r[o.value] === v && r[o.id] !== id)) return json(409, { message: o.dupValueUpdMsg });
      Object.assign(target, { [o.name]: String(b[un]), [o.value]: v, description: String(b.updated_description) });
      return json(200, { message: `${o.updLabel} with ${o.id} ${id} is updated`, [un]: target[o.name], [o.id]: id, [o.value]: v, description: target.description });
    }));

    K.del(P + '/:id', verify((req, uid) => {
      if (!validId(req.params.id)) return res.text(400, 'Invalid ' + o.id);
      const id = Number(req.params.id);
      const bad = checkCreator(o.table, o.id, id, uid, o.label);
      if (bad) return bad;
      db()[o.table] = rows().filter(r => r[o.id] !== id);
      return res.empty(204);
    }));
  }

  collectionRoutes({
    path: 'planets', table: 'Planets', id: 'planet_id', name: 'planet_name', value: 'distance_from_earth', word: 'planet',
    label: 'Planet', updLabel: 'Planet', maxRoute: 'max-distance', maxKey: 'max_distance', getById: true,
    relTable: 'UserPlanetsRel', relUserKey: 'user_reached', createdKey: 'created_planets',
    statusKeys: ['all_planets', 'reached_planets', 'unreached_planets', 'total_planets', 'planets_reached_count'],
    missingMsg: 'Error: one of the user authentication data is undefined. There must be planet_name, distance_from_earth and description.',
    missingUpdMsg: 'Error: one of the user authentication data is undefined. There must be planet_name, updated_planet_name, updated_distance_from_earth and updated_description.',
    valueInvalidMsg: 'Distance from earth must be a number and cannot be zero or less than zero.',
    minMsg: (m, v) => `Planet distance must be at least ${m} light years (current maximum). Your requested distance: ${v} light years.`,
    dupNameMsg: 'planet_name already exists', dupNameUpdMsg: 'Error: planet_name already exists',
    dupValueMsg: 'Two planets cannot be at the same distance from earth.', dupValueUpdMsg: 'Two planets cannot be at the same distance from earth.',
  });

  collectionRoutes({
    path: 'spaceShipSkins', table: 'spaceShipSkins', id: 'skin_id', name: 'skin_name', value: 'points_required', word: 'skin',
    label: 'Skin', updLabel: 'SpaceShip skin', maxRoute: 'max-points', maxKey: 'max_points', getById: false,
    relTable: 'UserSkinsRel', relUserKey: 'user_acquired', createdKey: 'created_skins',
    statusKeys: ['all_skins', 'acquired_skins', 'unacquired_skins', 'total_skins', 'skins_acquired_count'],
    missingMsg: 'Error: one of the user authentication data is undefined. There must be skin_name, points_required and description.',
    missingUpdMsg: 'Error: one of the user authentication data is undefined. There must be skin_name, updated_skin_name, updated_points_required and updated_description.',
    valueInvalidMsg: 'Points required must be a number and cannot be zero or less than zero.',
    minMsg: (m, v) => `Skin points must be at least ${m} points (current maximum). Your requested points: ${v} points.`,
    dupNameMsg: 'Error: skin_name already exists', dupNameUpdMsg: 'Error: skin_name already exists',
    dupValueMsg: 'Two skins cannot have the same points required.', dupValueUpdMsg: 'Two skins cannot have the same points required to unlock.',
    createExtra: { points_awarded: 0 },
  });

  /* ---------------- demo bar ---------------- */

  K.onReset(() => localStorage.removeItem('token'));
  K.resetTo(K.base + '/index.html');
  K.guide(`
    <p>This is the project's real frontend. A small in-browser server stands in for the Node.js + MySQL backend, with the same validation, JWT-protected routes and points/unlock logic.</p>
    <ol>
      <li>Log in as <code>demo_explorer</code> / <code>Cosmic123!</code>, or register your own explorer (it needs a strong password).</li>
      <li>Open <b>Challenges</b> and complete a few. Your points unlock planets and spaceship skins, and your profile levels up.</li>
      <li>Create your own challenge (+10 points), planet or skin, then edit or delete it.</li>
    </ol>
    <p class="note">Data is saved in your browser. Click <b>Reset</b> to restore the sample data.</p>`);
})();
