// Coordinates in metres. +x is to the driver's right, +y toward the rear.
const Optics = (() => {
  const rad = Math.PI / 180,
    clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const vehicles = {
    Sedan: { w: 1.82, l: 4.68, eye: 1.17, window: 1.57, aperture: 0.76 },
    SUV: { w: 1.94, l: 4.9, eye: 1.48, window: 1.94, aperture: 0.82 },
    Pickup: { w: 2.02, l: 5.55, eye: 1.56, window: 1.08, aperture: 0.69 },
  };
  const target = { w: 1.84, l: 4.52 };
  function defaults() {
    return {
      vehicle: 'Sedan',
      active: 1,
      behind: 10,
      offset: 0,
      beam: 1,
      aim: 0,
      height: 0.8,
      pitch: 0,
      mirrors: ['Convex', 'Flat', 'Convex'].map((type) => ({ type, angle: 0, dim: false })),
      layers: { coverage: true, blind: true, paths: true, distance: true },
    };
  }
  function place(s, behind, offset, preferDistance = false) {
    const v = vehicles[s.vehicle],
      minD = (v.l + target.l) / 2 + 0.15,
      minX = (v.w + target.w) / 2 + 0.25;
    behind = clamp(behind, 0, 25);
    offset = clamp(offset, -4.35, 4.35);
    if (behind < minD && Math.abs(offset) < minX) {
      if (preferDistance && Math.abs(offset) >= 1)
        offset = (Math.sign(offset) * Math.ceil(minX * 20)) / 20;
      else behind = Math.ceil(minD * 10) / 10;
    }
    s.behind = +behind.toFixed(2);
    s.offset = +offset.toFixed(2);
  }
  function mirror(s, i) {
    const v = vehicles[s.vehicle],
      settings = s.mirrors[i],
      side = i - 1;
    const x = side * (v.w / 2 + 0.13),
      y = -v.l * (side ? 0.189 : 0.225),
      z = v.eye + (side ? -0.12 : 0.12);
    const eye = { x: -v.w * 0.21, y: -0.23, z: v.eye };
    const d = Math.hypot(x - eye.x, y - eye.y),
      bearing = Math.atan2(eye.x - x, eye.y - y);
    // Reflection around the surface normal doubles a horizontal rotation.
    const axis = (side * 16 + 2 * settings.angle * (side || 1)) * rad;
    const width = side ? 0.195 : 0.255,
      height = side ? 0.125 : 0.072;
    const radius = { Flat: Infinity, Convex: 1.35, 'Wide angle': 0.78 }[settings.type];
    const curve = (w) => 2 * Math.asin(w / (2 * radius));
    const half = Math.atan(((width / 2) * Math.cos((axis - bearing) / 2)) / d) + curve(width);
    const vertical = Math.atan(height / 2 / d) + curve(height);
    const origin = (dist) => ({ x: x - dist * Math.sin(axis), y: y - dist * Math.cos(axis) });
    // Effective viewpoint reproduces the angular extent of the aperture at short range.
    const depth = ((width / 2) * Math.cos((axis - bearing) / 2)) / Math.tan(half);
    const o = origin(depth);
    let lo = axis - half,
      hi = axis + half;
    if (side === 0) {
      lo = Math.max(lo, Math.atan2(-v.aperture - o.x, v.window - o.y));
      hi = Math.min(hi, Math.atan2(v.aperture - o.x, v.window - o.y));
    } else {
      // Clip rays on the body side of each wing mirror.
      const edge = Math.atan2((side * v.w) / 2 - o.x, v.l / 2 - o.y);
      if (side < 0) hi = Math.min(hi, edge);
      else lo = Math.max(lo, edge);
    }
    return { i, x, y, z, eye, axis, half, lo, hi, vertical, o, depth, ...settings };
  }
  function sees(m, x, y) {
    const a = Math.atan2(x - m.o.x, y - m.o.y);
    return y >= m.y && a >= m.lo && a <= m.hi;
  }
  function evaluate(s) {
    const car = vehicles[s.vehicle];
    const lamps = [-0.69, 0.69].map((dx) => ({ x: s.offset + dx, y: s.behind - target.l / 2 + 0.06 }));
    const views = s.mirrors.map((_, i) => {
      const m = mirror(s, i),
        front = s.behind - target.l / 2;
      // Test intersection of the mirror wedge and the other vehicle's footprint.
      let y0 = Math.max(front, m.y),
        y1 = front + target.l;
      const left = s.offset - target.w / 2,
        right = s.offset + target.w / 2;
      const edge = (y, a) => m.o.x + (y - m.o.y) * Math.tan(a);
      const overlaps = (y) => edge(y, m.lo) <= right && edge(y, m.hi) >= left;
      const inside = (x, a) => {
        const y = m.o.y + (x - m.o.x) / Math.tan(a);
        return y >= y0 && y <= y1;
      };
      m.visible =
        m.hi > m.lo &&
        y1 >= y0 &&
        (overlaps(y0) || overlaps(y1) || [left, right].some((x) => inside(x, m.lo) || inside(x, m.hi)));
      m.rays = lamps.map((l) => {
        if (!s.beam || !sees(m, l.x, l.y) || l.y <= m.y) return 0;
        const range = Math.hypot(l.x - m.x, l.y - m.y);
        const elevation = Math.atan2(m.z - s.height, range) / rad;
        const inGlass = Math.atan2(s.height - m.z, range + m.depth) / rad;
        if (Math.abs(inGlass + 3) > m.vertical / rad) return 0;
        const az = Math.atan2(m.x - l.x, l.y - m.y) / rad - s.aim;
        const high = s.beam === 2,
          dy = elevation - s.pitch;
        const pattern =
          Math.exp(-0.5 * (az / (high ? 9 : 12)) ** 2) *
          (high ? Math.exp(-0.5 * (dy / 4.5) ** 2) : 0.035 + 0.965 / (1 + Math.exp((dy + 0.45) * 2.4)));
        // Relative exposure units only. No human visual threshold is implied.
        return ((high ? 3 : 1) * pattern * (m.dim ? 0.05 : 1) * 100) / Math.max(1, range + m.depth) ** 2;
      });
      m.strength = m.rays.reduce((a, b) => a + b, 0);
      return m;
    });
    const peak = views.reduce((a, b) => (a.strength > b.strength ? a : b));
    const score = peak.strength;
    const level = !s.beam
      ? 'Off'
      : !score
        ? 'None'
        : score < 0.035
          ? 'Low'
          : score < 0.45
            ? 'Moderate'
            : 'High';
    return { car, lamps, views, peak, level, score, visible: views.some((m) => m.visible) };
  }
  return { defaults, vehicles, target, place, evaluate, sees, rad, clamp };
})();
if (typeof module !== 'undefined') module.exports = Optics;
