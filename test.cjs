const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluate, defaults, place, sees, vehicles, rad, target } = require('./model.js');

test('Centered follower reflects only through the interior mirror', () => {
  const s = defaults(),
    r = evaluate(s);
  assert.deepEqual(
    r.views.map((m) => m.visible),
    [false, true, false],
  );
  assert.equal(r.level, 'Moderate');
  assert.ok(r.views[1].rays.every((x) => x > 0));
  s.beam = 0;
  assert.equal(evaluate(s).score, 0);
  assert.ok(evaluate(s).views[1].visible);
});
test('Changing beam, dimming, distance and aim affects exposure', () => {
  const s = defaults(),
    low = evaluate(s).score;
  s.beam = 2;
  const high = evaluate(s).score;
  assert.ok(high > low);
  s.mirrors[1].dim = true;
  assert.ok(Math.abs(evaluate(s).score / high - 0.05) < 1e-8);
  s.mirrors[1].dim = false;
  s.aim = 30;
  assert.ok(evaluate(s).score < high * 0.02);
  s.aim = 0;
  s.behind = 20;
  assert.ok(evaluate(s).score < high);
  s.pitch = 3;
  assert.ok(evaluate(s).score > 0);
});
test('Moving between lanes transfers the reflected light and mirror adjustments are independent', () => {
  const s = defaults();
  for (const side of [-1, 1]) {
    place(s, 10, 3.6 * side);
    const r = evaluate(s);
    assert.equal(r.peak.i, 1 + side);
    assert.ok(r.score > 0);
  }
  s.mirrors[2].angle = 12;
  assert.equal(evaluate(s).score, 0);
  assert.ok(Math.abs(evaluate(s).views[2].axis / rad - 40) < 1e-9);
  assert.equal(evaluate(s).views[1].axis, 0);
});
test('Curvature increases coverage, a close adjacent center can be missed', () => {
  const s = defaults();
  const widths = ['Flat', 'Convex', 'Wide angle'].map((type) => {
    s.mirrors[0].type = type;
    const m = evaluate(s).views[0];
    return m.hi - m.lo;
  });
  assert.ok(widths[0] < widths[1] && widths[1] < widths[2]);
  place(s, 1, 3.6);
  assert.ok(!evaluate(s).views.some((m) => sees(m, 3.6, 1)));
  s.mirrors[2].angle = 12;
  s.mirrors[2].type = 'Wide angle';
  assert.ok(sees(evaluate(s).views[2], 3.6, 1));
});
test('Every reflection has a visible lamp and a visible vehicle across geometry presets', () => {
  const s = defaults();
  for (const [vehicle, v] of Object.entries(vehicles)) {
    s.vehicle = vehicle;
    for (const angle of [-12, -6, 0, 6, 12])
      for (const type of ['Flat', 'Convex', 'Wide angle']) {
        s.mirrors.forEach((m) => Object.assign(m, { angle, type }));
        for (const x of [-4.35, -3.6, -2, 0, 2, 3.6, 4.35])
          for (const y of [0, 1, 4.6, 6, 10, 18, 25]) {
            place(s, y, x);
            assert.ok(s.behind >= (v.l + target.l) / 2 || Math.abs(s.offset) >= (v.w + target.w) / 2);
            const r = evaluate(s);
            for (const m of r.views) {
              assert.ok(Number.isFinite(m.strength));
              m.rays.forEach((a, i) => {
                if (a > 0) {
                  assert.ok(m.visible);
                  assert.ok(sees(m, r.lamps[i].x, r.lamps[i].y));
                }
              });
            }
          }
      }
  }
});
