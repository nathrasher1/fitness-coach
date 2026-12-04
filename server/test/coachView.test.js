// Coach multi-client view: permission boundaries. Uses fake loaders, no database.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const C = require('../services/coach');

const TODAY = '2026-12-04';
const ALL = { weight: true, food: true, workouts: true, body: true, goals: true };

// Fake deps that record which loaders ran for which person.
function fakeDeps({ shares, groups = {}, visibility = {}, teenBody = {}, blocked = [], paused = [] }) {
  const calls = [];
  const rec = (name, id) => calls.push(`${name}:${id}`);
  return {
    calls,
    receivedShares: async () => shares,
    blockedIds: async () => blocked,
    canConnect: async (_v, id) => !paused.includes(String(id)),
    groupOf: async (id) => groups[id] || 'adult',
    profile: async (id) => ({ visibility: visibility[id] || {} }),
    teenSharesBody: async (id) => { rec('teenSharesBody', id); return !!teenBody[id]; },
    personCard: (u) => ({ id: String(u._id), username: u.username, displayName: u.displayName || u.username, avatar: '' }),
    weights: async (id) => { rec('weights', id); return [{ date: '2026-11-22', weight: 180 }, { date: '2026-12-04', weight: 178.5 }]; },
    latestWeight: async (id) => { rec('latestWeight', id); return { date: '2026-12-04', weight: 178.5 }; },
    sessions: async (id) => { rec('sessions', id); return [{ date: '2026-12-01' }, { date: '2026-12-03' }]; },
    lastSession: async (id) => { rec('lastSession', id); return [{ date: '2026-12-03' }]; },
    streak: async (id) => { rec('streak', id); return { streak: 5, todayDone: false }; },
    nextEvent: async (id) => { rec('nextEvent', id); return { name: 'Meet', sport: 'Wrestling', type: 'meet', date: '2026-12-10', weightClassLbs: 165, notes: 'secret' }; },
    readiness: async (id) => { rec('readiness', id); return { date: '2026-12-04', sleep: 4, soreness: 2, mood: 4, energy: 4, note: 'private note' }; }
  };
}
const share = (id, permissions, extra = {}) => ({ owner: { _id: id, username: id, displayName: id.toUpperCase(), email: `${id}@x.test`, dob: '1990-01-01', ...extra }, permissions });

describe('coach view: allowedStats', () => {
  test('each stat needs its own share permission', () => {
    assert.deepStrictEqual(C.allowedStats({ permissions: {}, group: 'adult', profileVisibility: { streak: true } }), { weight: false, workouts: false, streak: false, nextEvent: false, readiness: false });
    assert.deepStrictEqual(C.allowedStats({ permissions: ALL, group: 'adult', profileVisibility: { streak: true } }), { weight: true, workouts: true, streak: true, nextEvent: true, readiness: true });
    assert.strictEqual(C.allowedStats({ permissions: { goals: true }, group: 'adult' }).nextEvent, true);
    assert.strictEqual(C.allowedStats({ permissions: { weight: true }, group: 'adult' }).readiness, false, 'readiness needs body, not weight');
    assert.strictEqual(C.allowedStats({ permissions: { food: true }, group: 'adult' }).workouts, false, 'food alone shows nothing on the card');
  });
  test('streak also needs the client\'s own profile streak toggle', () => {
    assert.strictEqual(C.allowedStats({ permissions: { workouts: true }, group: 'adult', profileVisibility: { streak: false } }).streak, false);
    assert.strictEqual(C.allowedStats({ permissions: { workouts: true }, group: 'adult', profileVisibility: undefined }).streak, false);
    assert.strictEqual(C.allowedStats({ permissions: { workouts: true }, group: 'adult', profileVisibility: { streak: true } }).streak, true);
  });
  test('teen weight and readiness also need the teen\'s share-body switch', () => {
    const off = C.allowedStats({ permissions: ALL, group: 'teen', profileVisibility: {}, teenSharesBody: false });
    assert.strictEqual(off.weight, false);
    assert.strictEqual(off.readiness, false);
    assert.strictEqual(off.workouts, true);
    const on = C.allowedStats({ permissions: ALL, group: 'teen', profileVisibility: {}, teenSharesBody: true });
    assert.strictEqual(on.weight, true);
    assert.strictEqual(on.readiness, true);
  });
  test('only exact true counts as permission', () => {
    assert.strictEqual(C.allowedStats({ permissions: { weight: 'true', workouts: 1 }, group: 'adult' }).weight, false);
    assert.strictEqual(C.allowedStats({ permissions: { weight: 'true', workouts: 1 }, group: 'adult' }).workouts, false);
  });
});

describe('coach view: coachView', () => {
  test('loads only the data each share allows', async () => {
    const deps = fakeDeps({ shares: [share('ann', { weight: true }), share('bob', { goals: true })] });
    const out = await C.coachView('me', TODAY, deps);
    assert.strictEqual(out.length, 2);
    assert.deepStrictEqual(deps.calls.filter((c) => c.endsWith(':ann')).sort(), ['latestWeight:ann', 'weights:ann']);
    assert.deepStrictEqual(deps.calls.filter((c) => c.endsWith(':bob')), ['nextEvent:bob']);
    const ann = out.find((c) => c.username === 'ann');
    assert.strictEqual(ann.weight.latest, 178.5);
    assert.strictEqual(ann.weight.change, -1.5);
    assert.deepStrictEqual(ann.notShared, ['training', 'streak', 'nextEvent', 'readiness']);
    assert.ok(!('training' in ann) && !('nextEvent' in ann) && !('readiness' in ann) && !('streak' in ann));
  });
  test('never exposes email, dob, food, notes, or the weight class', async () => {
    const deps = fakeDeps({ shares: [share('ann', ALL)], visibility: { ann: { streak: true } } });
    const [card] = await C.coachView('me', TODAY, deps);
    const json = JSON.stringify(card);
    for (const bad of ['@x.test', '1990-01-01', 'secret', 'private note', 'weightClass', '165', '"food"', 'dob', 'email']) {
      if (bad === '"food"') { assert.ok(!('food' in card)); continue; }
      assert.ok(!json.includes(bad), `card must not include ${bad}`);
    }
    assert.deepStrictEqual(card.nextEvent, { name: 'Meet', sport: 'Wrestling', type: 'meet', date: '2026-12-10', daysAway: 6 });
    assert.strictEqual(card.readiness.score, 4);
    assert.strictEqual(card.streak.days, 5);
    assert.deepStrictEqual(card.notShared, []);
  });
  test('skips blocked people, paused (age rules) people, self, and shares with no permissions', async () => {
    const deps = fakeDeps({
      shares: [share('me', ALL), share('blk', ALL), share('paused', ALL), share('none', { weight: false }), share('ok', { workouts: true })],
      blocked: ['blk'], paused: ['paused']
    });
    const out = await C.coachView('me', TODAY, deps);
    assert.deepStrictEqual(out.map((c) => c.username), ['ok']);
    assert.ok(!deps.calls.some((c) => /:(blk|paused|none|me)$/.test(c)), 'no data loaded for skipped people');
  });
  test('teen with share-body off: no weight or readiness loaded, facts-only card', async () => {
    const deps = fakeDeps({ shares: [share('teen', ALL)], groups: { teen: 'teen' }, teenBody: { teen: false }, visibility: { teen: { streak: true } } });
    const [card] = await C.coachView('me', TODAY, deps);
    assert.strictEqual(card.factsOnly, true);
    assert.ok(!('weight' in card) && !('readiness' in card));
    assert.ok(card.notShared.includes('weight') && card.notShared.includes('readiness'));
    assert.ok(!deps.calls.some((c) => /^(weights|latestWeight|readiness):teen$/.test(c)));
    assert.ok(deps.calls.includes('teenSharesBody:teen'));
  });
  test('teen with share-body on gets weight, still facts only', async () => {
    const deps = fakeDeps({ shares: [share('teen', { weight: true })], groups: { teen: 'teen' }, teenBody: { teen: true } });
    const [card] = await C.coachView('me', TODAY, deps);
    assert.strictEqual(card.factsOnly, true);
    assert.strictEqual(card.weight.latest, 178.5);
  });
  test('adults never trigger the teen share-body lookup', async () => {
    const deps = fakeDeps({ shares: [share('ann', ALL)] });
    await C.coachView('me', TODAY, deps);
    assert.ok(!deps.calls.some((c) => c.startsWith('teenSharesBody')));
  });
  test('caps the list at MAX_CLIENTS', async () => {
    const shares = Array.from({ length: C.MAX_CLIENTS + 5 }, (_, i) => share('u' + i, { goals: true }));
    const out = await C.coachView('me', TODAY, fakeDeps({ shares }));
    assert.strictEqual(out.length, C.MAX_CLIENTS);
  });
  test('weightSummary needs two weigh-ins in the window for a change', () => {
    assert.strictEqual(C.weightSummary([{ date: '2026-12-01', weight: 170 }], TODAY).change, null);
    assert.strictEqual(C.weightSummary([{ date: '2026-10-01', weight: 190 }, { date: '2026-12-01', weight: 170 }], TODAY).change, null, 'old entries do not count toward the 14-day change');
    assert.strictEqual(C.weightSummary([{ date: '2026-12-09', weight: 1 }], TODAY).latest, null, 'future dates ignored');
  });
});

describe('coach route is read-only', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/coach.js'), 'utf8');
  const svc = fs.readFileSync(path.join(__dirname, '../services/coach.js'), 'utf8');
  test('only GET; everything else is 405', () => {
    assert.match(src, /router\.get\('\/'/);
    assert.match(src, /router\.all\('\/'[\s\S]*405/);
    assert.ok(!/router\.(post|put|patch|delete)\(/.test(src));
  });
  test('service performs no writes', () => {
    assert.ok(!/\.(save|create|insertMany|updateOne|updateMany|findOneAndUpdate|deleteOne|deleteMany|bulkWrite)\(/.test(svc));
  });
  test('requires sign-in and sits behind the account gate', () => {
    assert.match(src, /router\.use\(requireAuth\)/);
    const idx = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
    assert.ok(idx.indexOf("accountGate") > 0 && idx.indexOf("accountGate") < idx.indexOf("'/api/coach'"));
  });
});
