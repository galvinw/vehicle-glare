// A parked reference alignment. A lean changes only the eye, never the pivot.
const Fit = ((O, T) => {
  const { mirror, ray, vehicles, clamp, rad, sub, len } = O;
  function posture(s, i, lean = true) {
    const eyeX = lean && i !== 1 ? (i === 0 ? -vehicles[s.vehicle].w / 2 + 0.1 : 0) : s.eyeX;
    return { ...s, eyeX };
  }
  function aperture(m) {
    const { p, d } = ray(m, 0, 0);
    const t = (m.car.window - p.y) / d.y;
    return { x: p.x + t * d.x, z: p.z + t * d.z - (m.car.windowTop + m.car.sill) / 2 };
  }
  // Fraction of the horizontal centerline occupied by the car, from the inboard edge.
  function strip(m) {
    let a = 0,
      b = 1;
    const blocked = (t) => ray(m, m.side * (t - 0.5) * m.width, 0).body;
    if (m.radius < 0) {
      // Concave images may invert or split, so a strip is not necessarily
      // contiguous or on the inboard edge.
      let visible = 0;
      for (let j = 0; j < 256; j++) if (blocked((j + 0.5) / 256)) visible++;
      return visible / 256;
    }
    if (!blocked(0)) return 0;
    if (blocked(1)) return 1;
    for (let i = 0; i < 15; i++) {
      const t = (a + b) / 2;
      if (blocked(t)) a = t;
      else b = t;
    }
    return (a + b) / 2;
  }
  function align(s, i) {
    const p = posture(s, i);
    const settings = { ...s.mirrors[i] };
    p.mirrors = s.mirrors.slice();
    p.mirrors[i] = settings;
    // Center the window, or put a small strip of the vehicle at the inside
    // edge with the observer leaning. 3% is a visual target, not a safety limit.
    const limit = i === 1 ? 25 : 23;
    if (i === 1) {
      const m = mirror(p, i),
        c = m.car;
      const target = O.V(0, c.window, (c.windowTop + c.sill) / 2);
      const incoming = sub(target, m.center),
        outgoing = sub(m.eye, m.center);
      const normal = O.add(
        O.V(incoming.x / len(incoming), incoming.y / len(incoming), incoming.z / len(incoming)),
        outgoing,
        1 / len(outgoing),
      );
      settings.angle = clamp(
        settings.angle + (Math.atan2(normal.x, normal.y) - Math.atan2(m.n.x, m.n.y)) / rad,
        -limit,
        limit,
      );
      settings.tilt = clamp(
        settings.tilt + (Math.asin(normal.z / len(normal)) - Math.asin(m.n.z)) / rad,
        -15,
        15,
      );
    } else {
      // Preserve a small downward component with the driver seated, independent of glass curvature.
      for (let pass = 0; pass < 3; pass++) {
        let a = -limit,
          b = limit;
        for (let k = 0; k < 14; k++) {
          settings.angle = (a + b) / 2;
          const m = mirror(p, i);
          if (m.radius < 0 ? strip(m) > 0.03 : ray(m, -m.side * 0.47 * m.width, 0).body)
            a = settings.angle;
          else b = settings.angle;
        }
        a = -15;
        b = 15;
        for (let k = 0; k < 14; k++) {
          settings.tilt = (a + b) / 2;
          const m = mirror({ ...p, eyeX: s.eyeX }, i);
          if (ray(m, 0, 0).d.z < Math.sin(-3 * rad)) a = settings.tilt;
          else b = settings.tilt;
        }
      }
    }
    settings.angle = Math.round(settings.angle * 10) / 10;
    settings.tilt = Math.round(settings.tilt * 10) / 10;
    return settings;
  }
  // Relative angular image size for a small distant target, along the horizontal
  // glass tangent, compared with a plane mirror with the same eye and pivot.
  function scale(m) {
    const span = (q) => len(sub(ray(q, -0.00001, 0).d, ray(q, 0.00001, 0).d));
    return span({ ...m, origin: null, radius: Infinity }) / span(m);
  }
  function pass(s, side) {
    const views = [mirror(s, 1), mirror(s, side + 1)];
    const samples = views.map((m) => {
      const rays = [];
      for (let j = 0; j <= 18; j++)
        for (let i = 0; i <= 36; i++) {
          const q = ray(m, (i / 36 - 0.5) * m.width, (0.5 - j / 18) * m.height);
          if (q.open) rays.push(q);
        }
      return rays;
    });
    const steps = [];
    for (let y = 25; y >= 0; y -= 0.25) {
      const p = { ...s, offset: side * 3.6, behind: y },
        boxes = T.geometry(p);
      const [rear, wing] = samples.map((rays) => rays.some((q) => T.hitCar(q, boxes, p)));
      steps.push({ y, rear, wing });
    }
    return steps;
  }
  // Prefer a continuous handoff. Then minimize additional eye illuminance in
  // this scene and departure from the visual starting adjustment.
  function balance(s) {
    const p = { ...s, mirrors: s.mirrors.map((m) => ({ ...m })) };
    p.mirrors[1] = align(p, 1);
    const lamps = O.emitters(p);
    const rear = mirror(p, 1);
    for (const side of [-1, 1]) {
      const i = side + 1,
        base = align(p, i);
      let best = null;
      for (let j = -46; j <= 46; j++) {
        const candidate = { ...base, angle: j / 2 };
        p.mirrors[i] = candidate;
        const rows = pass(p, side);
        const seen = rows.filter((q) => q.rear || q.wing).length;
        const overlap = rows.filter((q) => q.rear && q.wing).length;
        const m = mirror(p, i);
        const lux = O.exposure(m, lamps) ?? Infinity;
        const centered = rows.filter(
          (q) => O.sees(m, side * 3.6, q.y, 1) || O.sees(rear, side * 3.6, q.y, 1),
        ).length;
        const score = [
          seen,
          Math.min(3, overlap),
          centered,
          -lux,
          -Math.abs(candidate.angle - base.angle),
        ];
        if (
          !best ||
          score.some(
            (n, k) => n > best.score[k] && score.slice(0, k).every((a, b) => a === best.score[b]),
          )
        )
          best = { candidate, score };
      }
      p.mirrors[i] = best.candidate;
    }
    return p;
  }
  return { posture, aperture, strip, align, scale, pass, balance };
})(
  typeof module !== 'undefined' ? require('./model.js') : Optics,
  typeof module !== 'undefined' ? require('./trace.js') : Trace,
);
if (typeof module !== 'undefined') module.exports = Fit;
