const { test } = require('node:test');
const assert = require('node:assert/strict');
const O = require('./model.js');
const T = require('./trace.js');
const {
  defaults,
  evaluate,
  mirror,
  specular,
  ray,
  sub,
  add,
  dot,
  len,
  spread,
  integrate,
  emitters,
  place,
  vehicles,
  intensity,
} = O;
function close(a, b, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, JSON.stringify({ a, b, tolerance }));
}
test('Measured grid, endpoints, interpolation, out-of-domain and beam off', () => {
  assert.equal(intensity(1, 0, 0), 2386);
  assert.equal(intensity(2, 0, 0), 37005);
  assert.equal(intensity(2, -45, 7), 102);
  assert.equal(intensity(1, 45, -5), 3);
  close(
    intensity(2, 0.25, 0.25),
    [0, 0.5].flatMap((h) => [0, 0.5].map((v) => intensity(2, h, v))).reduce((a, b) => a + b) / 4,
  );
  assert.equal(intensity(1, 45.01, 0), null);
  assert.equal(intensity(1, 0, 7.01), null);
  assert.equal(intensity(0, 90, 12), 0);
  const s = defaults();
  s.pitch = -8;
  const r = evaluate(s);
  assert.equal(r.lux, null);
  assert.equal(r.loss, null);
  s.beam = 0;
  assert.equal(evaluate(s).lux, 0);
});
test('A plane mirror agrees with a virtual image and the photometric distance law', () => {
  const s = defaults(),
    m = mirror(s, 1),
    source = emitters(s)[0],
    p = specular(m, source);
  const virtualSource = add(source, m.n, -2 * dot(sub(source, m.center), m.n));
  const d = len(sub(virtualSource, m.eye));
  close(p.ds + p.de, d);
  close(spread(p, Infinity), 1 / d ** 2);
  const I = O.candela(source, -p.d.x, -p.d.y, -p.d.z);
  close(integrate(m, source, 1, 1).lux, (I * p.e.y * m.tau * m.rho) / (d * d));
});
test('Curved and plane mirror spreading agrees with the solid angle of displaced source samples', () => {
  // Independent finite difference of the directions at the eye per square metre at the source.
  for (const i of [0, 1, 2])
    for (const type of ['Flat', 'Convex', 'Wide angle']) {
      const s = defaults();
      s.mirrors[i].type = type;
      s.mirrors[i].radius = type === 'Wide angle' ? 0.78 : 1.35;
      const m = mirror(s, i),
        q = ray(m, 0.017, 0.004);
      assert.ok(q.open);
      const l = add(q.p, q.d, 9),
        hit = specular(m, l),
        eps = 0.0002;
      const derivative = (key) => {
        const a = specular(m, { ...l, [key]: l[key] + eps }),
          b = specular(m, { ...l, [key]: l[key] - eps });
        const d = sub(a.e, b.e);
        return O.V(d.x / (2 * eps), d.y / (2 * eps), d.z / (2 * eps));
      };
      const a = derivative('x'),
        b = derivative('z');
      const jacobian = Math.sqrt(dot(a, a) * dot(b, b) - dot(a, b) ** 2);
      close(jacobian / hit.d.y, spread(hit, m.radius), spread(hit, m.radius) * 0.0001);
    }
});
test('Finite mirror edges and vehicle occlusion reject real paths', () => {
  let s = defaults(),
    l = emitters(s)[0];
  const m = mirror(s, 1);
  assert.ok(specular(m, l));
  assert.equal(specular({ ...m, width: 0.004 }, l), null);
  assert.equal(specular({ ...m, car: { ...m.car, sill: 1.4 } }, l), null);
  assert.equal(specular({ ...m, car: { ...m.car, deck: 1.4 } }, l), null);
  s.mirrors[0].angle = s.mirrors[2].angle = 6; // Isolate the interior reflection.
  s.mirrors[1].tilt = 8;
  assert.equal(evaluate(s).lux, 0);
  s.mirrors[1].tilt = 0;
  s.eyeHeight += 0.16;
  assert.equal(evaluate(s).lux, 0);
});
test('Additive illuminance, source scaling, geometry, day and night reflectance and transmission', () => {
  const s = defaults(),
    r = evaluate(s),
    m = r.views[1];
  close(
    r.lux,
    r.views.flatMap((view) => view.paths).reduce((v, p) => v + p.lux, 0),
  );
  close(r.lux, 1.67142, 0.00001);
  // Isolate the interior path to verify its transmittance and night mode.
  s.mirrors[0].angle = s.mirrors[2].angle = 6;
  const center = m.paths[0].lux + m.paths[1].lux;
  close(evaluate(s).lux, center);
  close(center, 1.54886, 0.00001);
  s.glass = 40;
  close(evaluate(s).lux, center / 2);
  s.outputScale = 200;
  close(evaluate(s).lux, center);
  s.mirrors[1].dim = true;
  close(evaluate(s).lux, center * 0.05);
  s.beam = 2;
  assert.ok(evaluate(s).lux > center * 0.05);
  s.beam = 0;
  const off = evaluate(s);
  assert.equal(off.lux, 0);
  assert.equal(off.loss, 0);
  assert.ok(T.image(s, off, off.views[1]).visible);
});
test('CIE general disability glare domain and contrast conversion', () => {
  close(O.scatter(10, 62.5, 1), 0.01 + (0.05 + 0.01) * 2 + 0.0025);
  assert.equal(O.scatter(0.1, 40, 0.5), null);
  assert.equal(O.scatter(100, 40, 0.5), null);
  const s = defaults(),
    r = evaluate(s);
  close(1 - r.loss, s.background / (s.background + r.veil));
  s.age = 70;
  assert.ok(evaluate(s).loss > r.loss);
  s.age = 40;
  s.background = 3;
  assert.ok(evaluate(s).loss < r.loss);
  close(evaluate(s).lux, r.lux);
});
test('Full-aperture quadrature converges for both beams', () => {
  const s = defaults();
  for (const beam of [1, 2]) {
    s.beam = beam;
    for (const l of emitters(s)) {
      const m = mirror(s, 1),
        reference = integrate(m, l, 96, 48);
      assert.equal(reference.fraction, 1);
      close(integrate(m, l).lux / reference.lux, 1, 0.0003);
    }
  }
});
test('Mirror panel and map react to deflection, offset and driver height', () => {
  const s = defaults();
  s.offset = -3.6;
  let r = evaluate(s);
  assert.ok(r.views[0].lux > 0);
  assert.ok(r.views[0].centered);
  assert.ok(T.image(s, r, r.views[0]).visible);
  assert.ok(!T.image(s, r, r.views[2]).visible);
  s.mirrors[0].angle = 12;
  r = evaluate(s);
  assert.equal(r.views[0].lux, 0);
  assert.equal(T.image(s, r, r.views[0]).visible, false);
});
test('2,205 configurations: reciprocal paths, aperture, finite values and body clearance', () => {
  let samples = 0;
  for (const [vehicle, v] of Object.entries(vehicles)) {
    const s = defaults();
    s.vehicle = vehicle;
    s.eyeHeight = v.eye;
    for (const angle of [-12, -6, 0, 6, 12])
      for (const type of ['Flat', 'Convex', 'Wide angle']) {
        s.mirrors.forEach((m) =>
          Object.assign(m, { angle, type, radius: type === 'Wide angle' ? 0.78 : 1.35 }),
        );
        for (const x of [-4.35, -3.6, -2, 0, 2, 3.6, 4.35])
          for (const y of [0, 1, 4.6, 6, 10, 18, 25]) {
            place(s, y, x);
            assert.ok(
              s.behind >= (v.l + vehicles[s.following].l) / 2 ||
                Math.abs(s.offset) >= (v.w + vehicles[s.following].w) / 2,
            );
            const r = evaluate(s);
            assert.ok(r.lux === null || (Number.isFinite(r.lux) && r.lux >= 0));
            for (const m of r.views)
              for (const { hit } of m.paths) {
                if (!hit) continue;
                samples++;
                const q = ray(m, hit.u, hit.v);
                assert.ok(q.open);
                close(len(sub(q.p, hit.p)), 0);
                close(len(sub(q.d, hit.d)), 0);
                close(dot(hit.e, hit.n), dot(hit.d, hit.n));
              }
          }
      }
  }
  assert.ok(samples > 100);
});
test('Plan sections agree with point solutions away from grazing boundaries', () => {
  let bad = 0,
    total = 0;
  for (const angle of [0, -6, 6, 12])
    for (const z of [0.8, 1.1, 1.4])
      for (const type of ['Flat', 'Convex', 'Wide angle']) {
        const s = defaults();
        s.mirrors.forEach((m) =>
          Object.assign(m, { angle, type, radius: type === 'Wide angle' ? 0.78 : 1.35 }),
        );
        for (const m of evaluate(s).views) {
          const section = T.section(m, z, 25);
          for (let y = 1; y <= 24; y++)
            for (let x = -4.25; x <= 4.25; x += 0.25) {
              const inBand = section.some((arr) => arr.some((p) => p.y === y && p.lo < x && x < p.hi));
              const seen = O.sees(m, x, y, z);
              total++;
              if (seen !== inBand) bad++;
            }
        }
      }
  console.log('Section disagreements', bad, 'of', total);
  assert.equal(total, 90720);
  assert.equal(bad, 0);
});

const Fit = require('./fit.js');
test('Tilting and swiveling preserve mount centers. Convex glass reduces angular size.', () => {
  const s = defaults();
  for (let i = 0; i < 3; i++) {
    const start = mirror(s, i);
    s.mirrors[i].angle = 7;
    s.mirrors[i].tilt = 4;
    const end = mirror(s, i);
    assert.deepEqual(start.center, end.center);
    assert.ok(dot(start.n, end.n) < 1);
    assert.ok(Fit.scale(end) <= 1);
    if (i !== 1) assert.ok(Fit.scale(end) < 1);
    else close(Fit.scale(end), 1);
  }
});
test('White body appears in both mirrors and narrows when swiveling out', () => {
  const s = defaults();
  for (const i of [0, 2]) {
    const start = Fit.strip(mirror(s, i));
    assert.ok(start > 0.08 && start < 0.2);
    s.mirrors[i].angle = 6;
    assert.equal(Fit.strip(mirror(s, i)), 0);
  }
});
test('Setup cues and seated handoff for each vehicle', () => {
  for (const [vehicle, car] of Object.entries(vehicles)) {
    const s = defaults();
    s.vehicle = vehicle;
    s.eyeHeight = car.eye;
    const p = Fit.balance(s);
    const center = Fit.aperture(mirror(p, 1));
    assert.ok(Math.hypot(center.x, center.z) < 0.01);
    for (const i of [0, 2]) {
      const cue = { ...s, mirrors: s.mirrors.slice() };
      cue.mirrors[i] = Fit.align(s, i);
      close(Fit.strip(mirror(Fit.posture(cue, i), i)), 0.03, 0.006);
      const rows = Fit.pass(p, i - 1);
      assert.equal(rows.length, 101);
      assert.ok(rows.every((q) => q.rear || q.wing));
      assert.ok(rows.some((q) => q.rear && q.wing));
    }
  }
});

test('All 45 endpoint and intermediate views have full image coverage along all four edges', () => {
  const s = defaults();
  for (const i of [0, 1, 2])
    for (const angle of [-25, -12, 0, 12, 25])
      for (const tilt of [-15, 0, 15]) {
        Object.assign(s.mirrors[i], { angle, tilt });
        const r = evaluate(s),
          m = r.views[i];
        const { data, width, height } = T.image(s, r, m);
        const colors = new Set();
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const k = 4 * (y * width + x);
            assert.equal(data[k + 3], 255);
            assert.ok(data[k] + data[k + 1] + data[k + 2] > 0);
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1)
              colors.add((data[k] << 16) + (data[k + 1] << 8) + data[k + 2]);
          }
        assert.ok(colors.size > 8, JSON.stringify({ i, angle, tilt, colors: colors.size }));
      }
});
test('At large swivel, an unobstructed interior view through side glass is reciprocal', () => {
  const s = defaults();
  s.mirrors[1].angle = 23;
  const m = mirror(s, 1),
    q = ray(m, 0, 0);
  assert.ok(q.open);
  assert.ok(O.opening(m, q.p, q.d) !== 0);
  const h = specular(m, add(q.p, q.d, 5));
  assert.ok(h);
  close(len(sub(h.p, q.p)), 0);
});

const SpatialMath = require('./spatial.js');
test('inspection glass tracks the fixed pivots and real spherical surfaces of all three vehicles', () => {
  for (const vehicle of Object.keys(O.vehicles)) {
    const s = defaults();
    s.vehicle = vehicle;
    s.eyeHeight = O.vehicles[vehicle].eye;
    for (const i of [0, 1, 2])
      for (const angle of [-16, 0, 16])
        for (const tilt of [-10, 0, 10]) {
          const original = O.mirror(s, i);
          Object.assign(s.mirrors[i], { angle, tilt });
          const m = O.mirror(s, i);
          const grid = SpatialMath.surface(m);
          assert.deepEqual(grid[9][16].p, original.center);
          for (const row of grid)
            for (const { p } of row) {
              const error = m.origin
                ? O.len(O.sub(p, m.origin)) - m.radius
                : O.dot(O.sub(p, m.center), m.n);
              assert.ok(Math.abs(error) < 1e-12);
            }
          const { faces, lines } = SpatialMath.envelope(m, grid, 15);
          assert.equal(faces.length % 3, 0);
          assert.equal(lines.length % 2, 0);
          for (const [x, up, z] of [...faces, ...lines]) {
            assert.ok(Number.isFinite(x + up + z) && up >= -1e-10);
          }
        }
  }
});
test('changing the viewing camera leaves the eye and optical solution intact', () => {
  const s = defaults(),
    r = O.evaluate(s);
  const start = structuredClone(r);
  for (const m of r.views) {
    const { faces } = SpatialMath.envelope(m, SpatialMath.surface(m), 13);
    assert.ok(faces.length > 0);
    assert.deepEqual(SpatialMath.xyz(m.eye), [s.eyeX, s.eyeHeight, -0.23]);
  }
  assert.deepEqual(r, start);
});
test('perspective framing keeps both bounding boxes inside portrait and wide viewports', () => {
  for (const aspect of [0.55, 1, 1.85, 3])
    for (const yaw of [-1.04, 0, Math.PI / 2, Math.PI, -Math.PI / 2])
      for (const elevation of [0.074, 0.45, 1.54]) {
        const points = [];
        for (const sign of [-1, 1])
          for (const i of [-1, 1])
            for (const j of [-1, 1])
              for (const k of [-1, 1])
                points.push([sign * 2.175 + i * 1.15, j * 0.91, sign * 12.5 + k * 2.775]);
        const distance = SpatialMath.fit(points, yaw, elevation, 36, aspect);
        assert.ok(distance > 0 && isFinite(distance));
        for (const [x, y, z] of points) {
          const sx = Math.sin(yaw),
            cx = Math.cos(yaw),
            sy = Math.sin(elevation),
            cy = Math.cos(elevation);
          const depth = distance - x * sx * cy - y * sy - z * cx * cy,
            halfHeight = depth * Math.tan(Math.PI / 10);
          assert.ok(depth > 0);
          assert.ok(Math.abs(x * cx - z * sx) < halfHeight * aspect);
          assert.ok(Math.abs(-x * sx * sy + y * cy - z * cx * sy) < halfHeight);
        }
      }
});

test('visible headlight cores and halos respond to the beam and mirror dimming', () => {
  function sample(beam, dim = false) {
    const s = defaults();
    s.beam = beam;
    s.mirrors[1].dim = dim;
    const r = evaluate(s),
      m = r.views[1];
    const lux = r.lux;
    const { width, height, data } = T.image(s, r, m);
    assert.equal(r.lux, lux);
    return m.paths.map(({ hit }) => {
      const x = Math.round((0.5 + hit.u / m.width) * width),
        y = Math.round((0.5 - hit.v / m.height) * height);
      const pixel = (dx) => data[4 * (y * width + x + dx) + 2];
      return { core: pixel(0), fringe: pixel(22) };
    });
  }
  const off = sample(0),
    low = sample(1),
    high = sample(2),
    dim = sample(1, true);
  for (let i = 0; i < 2; i++) {
    assert.ok(low[i].core >= 245);
    assert.ok(low[i].core > dim[i].core && low[i].core > off[i].core);
    assert.ok(high[i].fringe > low[i].fringe);
    assert.ok(low[i].fringe > off[i].fringe && low[i].fringe > dim[i].fringe);
  }
});

const Optimizer = require('./optimize.js');
test('a thin strip of headlight between quadrature centers cannot win as zero exposure', () => {
  const s = defaults();
  s.height = 0.66;
  s.mirrors[0].angle = s.mirrors[2].angle = 6;
  Object.assign(s.mirrors[1], { angle: -6, tilt: -2.5 });
  const m = mirror(s, 1),
    l = emitters(s)[0];
  assert.equal(integrate(m, l).fraction, 0);
  const ref = integrate(m, l, 256, 128);
  const r = evaluate(s);
  assert.ok(r.lux > 0);
  close(r.lux, ref.lux, 0.0005);
});
test('angle search evaluates union coverage and preserves all non-angle settings', () => {
  for (const vehicle of Object.keys(vehicles)) {
    const s = defaults();
    s.vehicle = vehicle;
    s.eyeHeight = vehicles[vehicle].eye;
    if (vehicle === 'SUV') {
      s.mirrors[0].radius = 0.85;
      s.mirrors[1].dim = true;
      s.eyeX = -0.54;
      s.beam = 2;
      s.offset = -2.65;
      s.behind = 8;
      s.slice = 1.3;
    }
    const before = structuredClone(s);
    const results = Optimizer.solve(s);
    assert.deepEqual(s, before);
    const { current, wide, low, back } = results;
    const points = Optimizer.targets(s);
    assert.equal(points.lanes.length, 360);
    assert.equal(points.rear.length, 330);
    assert.equal(current.lux, evaluate(s).lux);
    for (const row of [current, wide, back, ...Object.values(low)]) {
      if (!row) continue;
      const trial = Optimizer.apply(s, row);
      const r = evaluate(trial);
      assert.equal(row.lux, r.lux);
      const visible = (p) => r.views.some((m) => O.sees(m, p.x, p.y, p.z));
      assert.equal(row.missed, points.lanes.filter((p) => !visible(p)).length);
      assert.equal(row.rear, points.rear.filter(visible).length);
      assert.ok(wide.missed <= row.missed && back.rear >= row.rear);
      trial.mirrors.forEach((m, i) => {
        assert.ok(Math.abs(m.angle) <= 25 && Math.abs(m.tilt) <= 15);
        assert.equal(m.angle * 10, Math.round(m.angle * 10));
        assert.equal(m.tilt * 10, Math.round(m.tilt * 10));
        assert.deepEqual(m, { ...s.mirrors[i], ...row.angles[i] });
      });
    }
    let last = 0;
    for (const goal of Optimizer.retention) {
      const row = low[goal];
      if (!row) {
        last = Infinity;
        continue;
      }
      assert.ok(row.missed <= current.missed);
      assert.ok(Number.isFinite(row.lux) && row.lux >= last);
      assert.ok(row.rear * 100 >= goal * back.rear);
      if (current.rear * 100 >= goal * back.rear && current.lux !== null)
        assert.ok(row.lux <= current.lux);
      last = row.lux;
    }
    if (vehicle === 'Sedan') {
      assert.ok(wide.missed < current.missed && back.rear > current.rear);
      assert.ok(low[95].lux < current.lux);
      const t = Optimizer.apply(s, low[95]),
        r = evaluate(t);
      if (!r.lux)
        for (const m of r.views) for (const l of r.lamps) assert.equal(integrate(m, l, 96, 48).lux, 0);
    }
  }
});
test('unsupported beam angles are never scored as zero in low glare mode', () => {
  const s = defaults();
  s.pitch = -8;
  const result = Optimizer.solve(s);
  assert.equal(result.current.lux, null);
  for (const mode of [result.prevent, result.dimmed])
    assert.ok(Object.values(mode).every((r) => r === null));
  for (const row of Object.values(result.low))
    if (row) {
      const trial = evaluate(Optimizer.apply(s, row));
      assert.ok(Number.isFinite(row.lux));
      assert.equal(trial.lux, row.lux);
      if (!row.lux) assert.ok(trial.views.every((m) => m.paths.every((p) => p.fraction === 0)));
    }
});

test('flux at the glass agrees with projected area and inverse square for a centered sample', () => {
  const s = defaults(),
    m = mirror(s, 1),
    l = emitters(s)[0];
  const d = sub(l, m.center),
    r = len(d);
  const cd = O.candela(l, -d.x, -d.y, -d.z);
  const expected = (cd * (dot(m.n, d) / r) * m.width * m.height * m.rho * m.tau) / (r * r);
  assert.ok(expected > 0);
  close(O.reflectedFlux(m, [l], 1, 1, 1, 1), expected);
});
test('reflected flux is observer independent and scales with window loss, output and reflectance', () => {
  const s = defaults(),
    lamps = emitters(s);
  const flux = O.totalFlux(s);
  assert.ok(flux > 0);
  close(O.totalFlux({ ...s, eyeX: 0.19, eyeHeight: 1.3 }), flux);
  close(O.totalFlux({ ...s, outputScale: 50 }), flux * 0.5);
  const dark = { ...s, glass: 40 };
  for (const i of [0, 1, 2]) {
    const a = O.reflectedFlux(mirror(s, i), lamps);
    const b = O.reflectedFlux(mirror(dark, i), lamps);
    assert.ok(a > 0);
    close(b, i === 1 ? a / 2 : a);
  }
  s.mirrors.forEach((m) => (m.dim = true));
  close(O.totalFlux(s), flux * 0.05);
  assert.equal(O.totalFlux({ ...s, beam: 0 }), 0);
  assert.equal(O.totalFlux({ ...s, pitch: -8 }), null);
});
test('combined search enforces both light limits, coverage and explicit dimming permissions', () => {
  const s = defaults(),
    before = structuredClone(s);
  const results = Optimizer.solve(s);
  assert.deepEqual(s, before);
  const { current, back, prevent, dimmed } = results;
  assert.equal(current.flux, O.totalFlux(s));
  for (const mode of [prevent, dimmed]) {
    assert.ok(mode[95]);
    for (const goal of Optimizer.retention) {
      const row = mode[goal];
      if (!row) continue;
      const applied = Optimizer.apply(s, row);
      assert.ok(row.missed <= current.missed);
      assert.ok(row.rear * 100 >= goal * back.rear);
      assert.ok(Number.isFinite(row.flux) && row.flux <= current.flux);
      assert.ok(Number.isFinite(row.lux) && row.lux <= current.lux);
      close(row.lux, evaluate(applied).lux);
      close(row.flux, O.totalFlux(applied));
      if (mode === prevent) assert.ok(applied.mirrors.every((m) => !m.dim));
    }
  }
  assert.ok(prevent[95].lux < current.lux);
  assert.ok(dimmed[95].flux < 0.1 * current.flux);
  assert.ok(Optimizer.apply(s, dimmed[95]).mirrors.some((m) => m.dim));
  // An independent, denser sampling also needs to show a decrease.
  const dense = (state) => {
    const r = evaluate(state);
    return r.views.reduce((sum, m) => sum + O.reflectedFlux(m, r.lamps, 48, 24, 12, 8), 0);
  };
  assert.ok(dense(Optimizer.apply(s, prevent[95])) < dense(s));
});
test('lights off do not request dimming, and a brighter night setting is never selected', () => {
  const s = defaults();
  s.beam = 0;
  const dark = Optimizer.solve(s);
  for (const row of Object.values(dark.dimmed))
    if (row) {
      assert.equal(row.lux, 0);
      assert.equal(row.flux, 0);
      assert.ok(Optimizer.apply(s, row).mirrors.every((m) => !m.dim));
    }
  s.beam = 2;
  s.mirrors[0].night = 95;
  s.mirrors[2].dim = true;
  const bright = Optimizer.solve(s);
  assert.ok(bright.dimmed[95]);
  for (const row of Object.values(bright.dimmed))
    if (row) {
      const trial = Optimizer.apply(s, row);
      assert.equal(trial.mirrors[0].dim, false);
      assert.equal(trial.mirrors[2].dim, true);
    }
});

test('All nine vehicle pairings use the selected body, lamp plane, spacing and pivots', () => {
  for (const [own, c] of Object.entries(vehicles))
    for (const [following, v] of Object.entries(vehicles)) {
      const s = defaults();
      O.selectVehicle(s, 'vehicle', own);
      O.selectVehicle(s, 'following', following);
      const r = evaluate(s);
      assert.equal(r.car, c);
      assert.equal(r.following, v);
      close(s.eyeHeight, c.eye);
      close(r.views[0].z, c.sideHeight);
      close(r.views[1].z, c.insideHeight);
      close(r.views[0].eye.y - r.views[0].y, c.sideAhead);
      close(r.views[2].x - r.views[0].x, (c.w + c.span) / 2);
      close(r.lamps[1].x - r.lamps[0].x, v.lampGap);
      const boxes = T.geometry(s);
      close(boxes[0][3] - boxes[0][2], v.l);
      close(boxes[3][5], v.roof);
      for (const [i, l] of r.lamps.entries()) {
        close(l.z, v.lampHeight);
        close(l.y, s.behind - v.l / 2);
        const hit = T.hitCar({ p: O.V(l.x, 0, l.z), d: O.V(0, 1, 0) }, boxes, s);
        assert.equal(hit.lamp, i);
        close(hit.depth, l.y);
      }
      O.place(s, 0, 0);
      assert.ok(s.behind >= (c.l + v.l) / 2 + 0.15 - 1e-8);
    }
});
test('Changing profiles resets only the relevant height and preserves clearance', () => {
  const s = defaults();
  O.place(s, 0, 0);
  s.eyeHeight = 1.21;
  s.height = 1.15;
  O.selectVehicle(s, 'following', 'Pickup');
  close(s.eyeHeight, 1.21);
  close(s.height, 0.89);
  s.height = 1.03;
  O.selectVehicle(s, 'vehicle', 'Pickup');
  close(s.height, 1.03);
  close(s.eyeHeight, 1.4);
  assert.ok(s.behind > vehicles.Pickup.l);
  O.selectVehicle(s, 'following', 'Sedan');
  close(s.height, 0.66);
});
test('Reflected light maps integrate to the solver flux and preserve unknowns and zero', () => {
  const s = defaults();
  const r = evaluate(s);
  const maps = r.views.map((m) => O.reflectionMap(m, r.lamps));
  close(
    maps.reduce((a, b) => a + b.flux, 0),
    O.totalFlux(s),
  );
  const m = r.views[1],
    map = maps[1];
  assert.ok(map.flux > 0);
  close((map.cells.reduce((a, b) => a + b, 0) * m.width * m.height) / map.cells.length, map.flux, 1e-7);
  s.mirrors[1].dim = true;
  const dim = O.reflectionMap(mirror(s, 1), r.lamps);
  close(dim.flux, map.flux * 0.05);
  s.pitch = 10;
  const unknown = O.reflectionMap(m, emitters(s));
  assert.equal(unknown.flux, null);
  assert.ok(unknown.cells.some(Number.isNaN));
  s.beam = 0;
  const off = O.reflectionMap(m, emitters(s));
  assert.equal(off.flux, 0);
  assert.ok(off.cells.every((n) => n === 0));
});

// Exercise the same bundled mesh constructors as the browser without a GPU.
// The stub provides only the drawing operations used by decorative textures.
test('Vehicle shells have finite meshes, a grounded chassis and an interior mirror below the windshield', () => {
  const fs = require('node:fs'),
    vm = require('node:vm'),
    path = require('node:path');
  const source = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const noop = () => {};
  const ctx = { console, AbortController };
  vm.runInNewContext(source('vendor/engine.js'), ctx);
  ctx.document = {
    createElement: () => ({ getContext: () => new Proxy({}, { get: (obj, key) => obj[key] ?? noop }) }),
  };
  vm.runInNewContext(source('vehicles.js') + '; globalThis.build=Vehicles;', ctx);
  for (const type of Object.keys(vehicles)) {
    const s = defaults();
    O.selectVehicle(s, 'vehicle', type);
    const v = vehicles[type],
      m = mirror(s, 1),
      ceiling = ctx.build.roofProfile(v, type);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const p = ray(m, (i * m.width) / 2, (j * m.height) / 2).p;
        assert.ok(ceiling(0.5 + p.y / v.l) > p.z + 0.01, type + ' interior mirror fits in the cabin');
      }
    for (const following of [false, true]) {
      const assembly = ctx.build.car(v, type, following);
      const [x, y, z] = assembly.anchor;
      close(x, 0);
      close(y + 0.005, ceiling(0.5 + z / v.l));
      assert.ok(z < m.y && y > m.z);
      assembly.group.updateMatrixWorld(true);
      let front = Infinity,
        rear = -Infinity,
        top = -Infinity,
        bottom = Infinity;
      const point = new ctx.Engine.Vector3();
      assembly.group.traverse((n) => {
        if (!n.geometry || n.parent === assembly.shadows) return;
        const { position, normal } = n.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(n.matrixWorld);
          if (
            !Number.isFinite(
              point.x + point.y + point.z + normal.getX(i) + normal.getY(i) + normal.getZ(i),
            )
          )
            assert.fail('Non-finite geometry in ' + type);
          bottom = Math.min(bottom, point.y);
          top = Math.max(top, point.y);
          front = Math.min(front, point.z);
          rear = Math.max(rear, point.z);
        }
      });
      close(bottom, 0, 0.003);
      close(top, v.roof, 0.035);
      close(front, -v.l / 2, 0.065);
      close(rear, v.l / 2, 0.065);
      ctx.build.dispose(assembly.group);
    }
  }
});
test('Changing body shading preserves the photometric lamp mask', () => {
  const s = defaults(),
    r = evaluate(s),
    m = r.views[1];
  const a = T.image(s, r, m),
    b = T.image(s, r, m, { pixels: [40, 30, 20, 255], sample: () => 0 });
  for (const { hit } of m.paths) {
    const i = Math.floor((0.5 + hit.u / m.width) * a.width);
    const j = Math.floor((0.5 - hit.v / m.height) * a.height);
    const offset = 4 * (i + j * a.width);
    assert.deepEqual(a.data.slice(offset, offset + 4), b.data.slice(offset, offset + 4));
  }
});

test('Glass width and height change the optical field independently inside fixed preview frames', () => {
  for (const i of [0, 1, 2]) {
    const s = defaults(),
      control = s.mirrors[i];
    const inspect = (glassWidth, glassHeight) => {
      Object.assign(control, { glassWidth, glassHeight });
      const r = evaluate(s),
        m = r.views[i],
        image = T.image(s, r, m);
      return {
        size: [image.width, image.height],
        horizontal: ray(m, m.width / 2, 0).d,
        vertical: ray(m, 0, m.height / 2).d,
        center: ray(m, 0, 0).d,
        image: image.data,
      };
    };
    const start = inspect(110, 55),
      wide = inspect(i === 1 ? 340 : 235, 55),
      tall = inspect(110, 175);
    assert.deepEqual(start.size, wide.size);
    assert.deepEqual(start.size, tall.size);
    assert.deepEqual(start.center, wide.center);
    assert.deepEqual(start.center, tall.center);
    assert.deepEqual(start.horizontal, tall.horizontal);
    assert.deepEqual(start.vertical, wide.vertical);
    assert.ok(len(sub(wide.horizontal, start.horizontal)) > 0.02);
    assert.ok(len(sub(tall.vertical, start.vertical)) > 0.02);
    assert.ok(wide.image.some((x, k) => x !== start.image[k]));
    assert.ok(tall.image.some((x, k) => x !== start.image[k]));
  }
});
test('Opposite curvatures have opposite sag and reflection slopes about an unchanged pivot', () => {
  const s = defaults();
  for (const i of [0, 1, 2]) {
    const m = mirror(s, i),
      center = m.center;
    for (const type of ['Convex', 'Flat', 'Concave']) {
      s.mirrors[i].type = type;
      const v = mirror(s, i),
        { p, n } = O.surface(v, 0.045, 0);
      const reflected = sub(add(n, n, 2 * dot(n, v.n) - 1), v.n);
      const sign = type === 'Convex' ? 1 : type === 'Flat' ? 0 : -1;
      assert.deepEqual(v.center, center);
      close(dot(sub(p, center), v.n), -sign * (1.35 - Math.sqrt(1.35 ** 2 - 0.045 ** 2)));
      close(dot(reflected, v.u), ((sign * 2 * 0.045) / 1.35) * dot(n, v.n));
      if (v.side) assert.equal(ray(v, 0.498 * v.width, 0.498 * v.height).open, false);
    }
  }
});
test('Concave glass preserves ray reciprocity, including inverted and folded images', () => {
  const s = defaults();
  let paths = 0;
  for (const i of [0, 1, 2])
    for (const radius of [0.55, 1.35, 1.85, 3])
      for (const angle of [-9, 0, 11]) {
        Object.assign(s.mirrors[i], { type: 'Concave', angle, radius });
        const m = mirror(s, i);
        for (const u of [-0.45, -0.2, 0, 0.25, 0.45])
          for (const v of [-0.4, 0, 0.29]) {
            const q = ray(m, m.width * u, m.height * v);
            if (!q.open) continue;
            paths++;
            const source = add(q.p, q.d, 8.5),
              hit = specular(m, source);
            assert.ok(hit);
            const check = ray(m, hit.u, hit.v);
            close(len(sub(check.d, hit.d)), 0, 1e-7);
            close(len(sub(check.p, hit.p)), 0, 1e-7);
          }
      }
  assert.ok(paths > 200);
});
test('Concave plan sections follow inverse optical paths at 37,800 stations', () => {
  const s = defaults();
  let n = 0;
  for (let i of [0, 1, 2])
    for (let radius of [0.55, 1.35, 1.8, 2.5, 3])
      for (let z of [0.8, 1.1, 1.4]) {
        Object.assign(s.mirrors[i], { type: 'Concave', radius });
        const m = mirror(s, i);
        const b = T.section(m, z, 25);
        for (let y = 1; y <= 24; y++)
          for (let x = -4.25; x <= 4.25; x += 0.25) {
            const expected = O.sees(m, x, y, z);
            n++;
            assert.equal(
              b.some((a) => a.some((q) => q.y === y && q.lo < x && q.hi > x)),
              expected,
            );
          }
      }
  assert.equal(n, 37800);
});
test('Finite lamp integration near focus matches a separate dense solid angle sum', () => {
  const s = defaults();
  for (const [i, radius] of [
    [0, 1.35],
    [1, 1.35],
    [2, 2.8],
  ]) {
    Object.assign(s.mirrors[i], { type: 'Concave', radius });
    const m = mirror(s, i),
      axis = ray(m, 0, 0);
    const lamp = { ...emitters(s)[0], ...add(axis.p, axis.d, 9) };
    const N = 400;
    let sum = 0;
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        const { open, p, n, d } = ray(
          m,
          ((k + 0.5) / N - 0.5) * m.width,
          ((j + 0.5) / N - 0.5) * m.height,
        );
        if (!open) continue;
        const dist = (lamp.y - p.y) / d.y;
        if (
          dist <= 0 ||
          Math.abs(p.x + dist * d.x - lamp.x) > O.lampW / 2 ||
          Math.abs(p.z + dist * d.z - lamp.z) > O.lampH / 2
        )
          continue;
        const e = sub(m.eye, p);
        const L = (O.candela(lamp, -d.x, -d.y, -d.z) * m.rho * m.tau) / (O.lampW * O.lampH * d.y);
        sum += (((L * dot(e, n) * e.y) / (dot(e, e) ** 2 * dot(m.n, n))) * m.width * m.height) / (N * N);
      }
    const result = integrate(m, lamp, 48, 24);
    assert.ok(sum > 0 && Number.isFinite(result.lux));
    close(result.lux, sum, sum * 0.007);
  }
});
test('Each eye map sums to the displayed exposure, including zero and unsupported beams', () => {
  const s = defaults();
  s.layers.reflections = s.layers.eyeLight = true;
  Object.assign(s.mirrors[0], { type: 'Concave', radius: 0.55 });
  for (const pitch of [0, 10]) {
    s.pitch = pitch;
    for (const beam of [0, 1, 2]) {
      s.beam = beam;
      const r = evaluate(s);
      for (const view of r.views) {
        const total = O.eyeMap(view).cells.reduce((a, b) => a + b, 0);
        if (view.lux === null) assert.ok(Number.isNaN(total));
        else close(total, view.lux, 1e-8);
      }
      if (beam && pitch === 0) assert.ok(r.views[0].lux > 0);
    }
  }
});
