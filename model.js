// SI units. x to driver's right, y rearward, z upward. All vectors in vehicle coordinates.
const Optics = (() => {
  const table = typeof module !== 'undefined' ? require('./photometry.js') : Photometry;
  const rad = Math.PI / 180,
    clamp = (n, l, h) => Math.max(l, Math.min(n, h));
  const V = (x, y, z) => ({ x, y, z }),
    add = (a, b, f = 1) => V(a.x + b.x * f, a.y + b.y * f, a.z + b.z * f),
    sub = (a, b) => add(a, b, -1),
    dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x),
    len = (a) => Math.sqrt(dot(a, a)),
    unit = (a) => {
      const d = len(a);
      return V(a.x / d, a.y / d, a.z / d);
    };
  const up = V(0, 0, 1);
  // Manufacturer body dimensions, class-average optics and modeled details
  // are kept separate. The same profile is used on either side of the scene.
  const carClass = {
    eye: 1.084,
    sideHeight: 0.939,
    sideAhead: 0.553,
    insideHeight: 1.19,
    lampHeight: 0.66,
  };
  const truckClass = {
    eye: 1.4,
    sideHeight: 1.183,
    sideAhead: 0.595,
    insideHeight: 1.48,
    lampHeight: 0.89,
  };
  const inch = 0.0254;
  const vehicles = {
    Sedan: {
      ...carClass,
      name: 'Tesla Model 3 RWD',
      insideFraction: 0.12,
      w: 1.85,
      l: 4.72,
      roof: 1.44,
      span: 2.089,
      source:
        'https://www.tesla.com/ownersmanual/model3/en_us/GUID-56562137-FC31-4110-A13C-9A9FC6657BF0.html',
      window: 1.57,
      aperture: 0.76,
      sill: 0.91,
      deck: 0.8,
      hood: 0.91,
      cabinEnd: 0.88,
      roofEnd: 0.7,
      roofRatio: 0.744,
    },
    SUV: {
      ...truckClass,
      name: '2025 Ford Explorer Active',
      insideFraction: 0.14,
      w: 78.9 * inch,
      l: 198.7 * inch,
      roof: 69.6 * inch,
      span: 89.3 * inch,
      source:
        'https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025-Ford-Explorer-Technical-Specs.pdf#page=2',
      window: 1.94,
      aperture: 0.82,
      sill: 1.02,
      deck: 1.02,
      hood: 1.1,
      cabinEnd: 0.945,
      roofEnd: 0.91,
      roofRatio: 0.808,
    },
    Pickup: {
      ...truckClass,
      name: '2025 Ford F-150 Lightning',
      insideFraction: 0.15,
      w: 80 * inch,
      l: 232.7 * inch,
      roof: 78.5 * inch,
      windowTop: 1.85,
      span: 96 * inch,
      source:
        'https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025-Ford-F-150-Lightning-Technical-Specifications.pdf#page=2',
      window: 1.08,
      aperture: 0.69,
      sill: 1.14,
      deck: 1.12,
      hood: 1.18,
      cabinEnd: 0.683,
      roofEnd: 0.671,
      roofRatio: 0.808,
    },
  };
  for (const v of Object.values(vehicles)) {
    // Approximate glass center halfway between the door and housing tip.
    v.windowTop ??= v.roof;
    v.pivotX = (v.w + v.span) / 4;
    v.lampGap = Math.round(0.75 * v.w * 100) / 100;
  }
  const lampW = 0.16,
    lampH = 0.07;
  function selectVehicle(s, role, type) {
    if (!Object.hasOwn(vehicles, type) || !['vehicle', 'following'].includes(role)) return;
    if (s[role] === type) return;
    s[role] = type;
    if (role === 'following') s.height = vehicles[type].lampHeight;
    else s.eyeHeight = vehicles[type].eye;
    place(s, s.behind, s.offset);
  }
  function defaults() {
    return {
      vehicle: 'Sedan',
      following: 'Sedan',
      active: 1,
      behind: 10,
      offset: 0,
      beam: 1,
      aim: 0,
      height: vehicles.Sedan.lampHeight,
      pitch: 0,
      age: 40,
      pigment: 0.5,
      background: 1,
      eyeHeight: vehicles.Sedan.eye,
      eyeX: -0.38,
      slice: 1.1,
      glass: 80,
      outputScale: 100,
      mirrors: ['Convex', 'Flat', 'Convex'].map((type, i) => ({
        type,
        glassWidth: i === 1 ? 255 : 195,
        glassHeight: i === 1 ? 72 : 125,
        radius: 1.35,
        angle: [-3.5, 0, -4.5][i],
        tilt: 0,
        dim: false,
        reflectance: 80,
        night: 4,
      })),
      layers: {
        reflections: false,
        eyeLight: false,
        coverage: true,
        blind: true,
        paths: true,
        distance: true,
        light: true,
      },
    };
  }
  function place(s, behind, offset) {
    const v = vehicles[s.vehicle],
      target = vehicles[s.following];
    s.offset = clamp(+offset.toFixed(2), -4.35, 4.35);
    const min =
      Math.abs(s.offset) < (v.span + target.span) / 2 + 0.02
        ? Math.ceil(((v.l + target.l) / 2 + 0.15) * 10) / 10
        : 0;
    s.behind = clamp(+behind.toFixed(2), min, 25);
  }
  function intensity(beam, h, v) {
    if (!beam) return 0;
    const xs = table.horizontal,
      grid = beam === 1 ? table.low : table.high;
    if (h < -45 || h > 45 || v < -5 || v > 7) return null;
    let a = 0,
      b = xs.length - 1;
    while (b - a > 1) {
      const k = (a + b) >> 1;
      if (h < xs[k]) b = k;
      else a = k;
    }
    const t = (h - xs[a]) / (xs[b] - xs[a]),
      y = (v + 5) * 2,
      j = Math.min(23, Math.floor(y));
    const row = grid[j],
      next = grid[j + 1];
    return ((1 - t) * row[a] + t * row[b]) * (1 - (y - j)) + ((1 - t) * next[a] + t * next[b]) * (y - j);
  }
  function emitters(s) {
    const h = s.aim * rad,
      v = s.pitch * rad;
    const axis = V(Math.sin(h) * Math.cos(v), -Math.cos(h) * Math.cos(v), Math.sin(v)),
      east = V(Math.cos(h), Math.sin(h), 0),
      vert = cross(axis, east);
    const target = vehicles[s.following];
    return [-target.lampGap / 2, target.lampGap / 2].map((dx) => ({
      ...V(s.offset + dx, s.behind - target.l / 2, s.height),
      axis,
      east,
      vert,
      beam: s.beam,
      gain: s.outputScale / 100,
    }));
  }
  function candela(l, dx, dy, dz) {
    if (!l.beam) return 0;
    if (dy >= 0) return 0; // Opaque housing on the back of the emitter
    const a = l.axis.x * dx + l.axis.y * dy + l.axis.z * dz,
      b = l.east.x * dx + l.east.y * dy,
      c = l.vert.x * dx + l.vert.y * dy + l.vert.z * dz;
    const value = intensity(
      l.beam,
      Math.atan2(b, a) / rad,
      Math.atan2(c, Math.sqrt(a * a + b * b)) / rad,
    );
    return value === null ? null : value * l.gain;
  }
  function mirror(s, i) {
    const car = vehicles[s.vehicle],
      settings = s.mirrors[i],
      side = i - 1;
    const center = V(
      side * car.pivotX,
      side ? -0.23 - car.sideAhead : -car.l * car.insideFraction,
      side ? car.sideHeight : car.insideHeight,
    );
    const eye = V(s.eyeX, -0.23, s.eyeHeight);
    // Keep the mechanical zero fixed when moving the driver.
    const designEye = V(-0.38, -0.23, car.eye),
      h = side * 16 * rad,
      v = -3 * rad;
    const aim = V(Math.sin(h) * Math.cos(v), Math.cos(h) * Math.cos(v), Math.sin(v));
    const zero = unit(add(unit(sub(designEye, center)), aim));
    const yaw = Math.atan2(zero.x, zero.y) + (side || 1) * settings.angle * rad;
    const pitch = Math.asin(zero.z) + settings.tilt * rad;
    const n = V(Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch));
    const u = unit(cross(n, up)),
      w = cross(u, n);
    const radius =
      settings.type === 'Flat'
        ? Infinity
        : settings.type === 'Concave'
          ? -settings.radius
          : settings.radius;
    const m = {
      ...center,
      age: s.age,
      pigment: s.pigment,
      i,
      car,
      eye,
      n,
      u,
      w,
      radius,
      center,
      side,
      width: settings.glassWidth / 1000,
      height: settings.glassHeight / 1000,
      rho: (settings.dim ? settings.night : settings.reflectance) / 100,
      tau: s.glass / 100,
      key: [
        s.vehicle,
        i,
        settings.type,
        settings.glassWidth,
        settings.glassHeight,
        settings.radius,
        settings.angle,
        settings.tilt,
        s.eyeX,
        s.eyeHeight,
      ].join('/'),
    };
    if (isFinite(radius)) m.origin = add(center, n, -radius);
    return m;
  }
  // Intersection with the rectangular side window and the rear aperture / deck.
  function throughWindow(m, p) {
    const c = m.car;
    if (m.side) {
      const t = (m.side * c.w * 0.46 - m.eye.x) / (p.x - m.eye.x);
      const y = m.eye.y + t * (p.y - m.eye.y),
        z = m.eye.z + t * (p.z - m.eye.z);
      if (t < 0 || t > 1 || y < -c.l * 0.22 || y > 0.32 || z < c.eye - 0.33 || z > c.roof) return false;
    }
    return true;
  }
  function opening(m, p, d) {
    if (m.side) return 0;
    const c = m.car;
    const sideT = (((d.x > 0 ? 1 : -1) * c.w) / 2 - p.x) / d.x;
    const y = p.y + sideT * d.y;
    return y >= c.window ? 0 : (d.x > 0 ? 1 : -1) * (y < 0.25 ? 1 : 2);
  }
  function clear(m, p, d) {
    return (!m.side || throughWindow(m, p)) && sourceClear(m, p, d);
  }
  // Only the incoming segment matters for flux at the glass.
  function sourceClear(m, p, d, endY = Infinity) {
    const c = m.car;
    if (m.side) {
      return (
        m.side * p.x + (Math.min(0, m.side * d.x) * (Math.min(c.l / 2, endY) - p.y)) / d.y >= c.w * 0.46
      );
    }
    // At large interior yaw angles the first exit may be side glass.
    const sideT = (((d.x > 0 ? 1 : -1) * c.w) / 2 - p.x) / d.x;
    const sideY = p.y + sideT * d.y;
    if (sideY < c.window) {
      const sideZ = p.z + sideT * d.z;
      return (
        sideY > -c.l * 0.22 &&
        sideY < c.window - 0.14 &&
        Math.abs(sideY - 0.25) > 0.065 &&
        sideZ > c.eye - 0.265 &&
        sideZ < c.roof - 0.065
      );
    }
    const t = (c.window - p.y) / d.y;
    return (
      Math.abs(p.x + t * d.x) <= c.aperture &&
      p.z + t * d.z >= c.sill &&
      p.z + t * d.z <= c.windowTop &&
      p.z + ((c.l / 2 - p.y) * d.z) / d.y >= c.deck
    );
  }
  // Side glass is a rounded rectangle (sixth-order superellipse) in the
  // tangent plane. Use this same mask for ray visibility and flux.
  function onGlass(m, u, v) {
    const a = Math.abs((2 * u) / m.width),
      b = Math.abs((2 * v) / m.height);
    return m.side ? a ** 6 + b ** 6 <= 1 + 1e-8 : Math.max(a, b) <= 1 + 1e-8;
  }
  function surface(m, u, v) {
    const r2 = u * u + v * v;
    const sag = m.origin
      ? (-Math.sign(m.radius) * r2) / (Math.abs(m.radius) + Math.sqrt(m.radius ** 2 - r2))
      : 0;
    const p = add(add(add(m.center, m.u, u), m.w, v), m.n, sag);
    const n = m.origin ? unit(m.radius < 0 ? sub(m.origin, p) : sub(p, m.origin)) : m.n;
    return { p, n };
  }
  // Backward ray from eye via a physical point on a flat or spherical mirror.
  function ray(m, u, v) {
    const { p, n } = surface(m, u, v);
    const e = unit(sub(m.eye, p)),
      cos = dot(e, n);
    const d = sub(V(2 * cos * n.x, 2 * cos * n.y, 2 * cos * n.z), e);
    const facing = cos > 0 && d.y > 0;
    const clipped = !onGlass(m, u, v);
    const open = !clipped && facing && clear(m, p, d);
    const body = !!(!clipped && m.side && !open && facing && throughWindow(m, p));
    return { p, d, n, open, body, clipped };
  }
  // Isolate every real zero on the cap, including tangent roots. The zeros of
  // the derivative split this low-degree polynomial into monotone intervals.
  function roots(a, lo, hi) {
    const degree = a.length - 1;
    if (degree === 1) {
      const t = -a[0] / a[1];
      return t >= lo && t <= hi ? [t] : [];
    }
    const at = (t) => {
      let sum = a[degree];
      for (let i = degree - 1; i >= 0; i--) sum = sum * t + a[i];
      return sum;
    };
    const cuts = [
      lo,
      ...roots(
        a.slice(1).map((v, i) => v * (i + 1)),
        lo,
        hi,
      ),
      hi,
    ];
    const tolerance = Math.max(...a.map(Math.abs)) * 1e-13;
    const result = [];
    for (let j = 0; j < cuts.length; j++) {
      let x = cuts[j],
        fx = at(x);
      if (Math.abs(fx) <= tolerance) result.push(x);
      if (j === 0 || fx * at(cuts[j - 1]) >= 0) continue;
      let left = cuts[j - 1],
        right = x;
      for (let i = 0; i < 39; i++) {
        const mid = (left + right) / 2;
        if (fx * at(mid) > 0) right = mid;
        else left = mid;
      }
      result.push((left + right) / 2);
    }
    return result;
  }
  function concaveHit(m, source, exit) {
    // The eye, source and sphere center define the plane of reflection.
    // Its great circle can intersect the glass in more than one valid path.
    const R = -m.radius,
      A = sub(m.eye, m.origin),
      B = sub(source, m.origin);
    let axis = cross(A, B);
    if (len(axis) < 1e-12) axis = cross(len(A) > 1e-10 ? A : B, m.n);
    axis = len(axis) > 1e-12 ? unit(axis) : m.u;
    const separation = dot(axis, m.n);
    const q = (m.width * m.width + m.height * m.height) / (4 * R * R);
    if (separation * separation > q + 1e-12) return null;
    const n0 = unit(add(m.n, axis, -separation)),
      t = cross(axis, n0);
    const ax = dot(A, n0),
      ay = dot(A, t),
      bx = dot(B, n0),
      by = dot(B, t);
    // Zero sum of the signed incidence and reflection tangents, in
    // tan(theta/2) coordinates measured from the closest cap normal.
    const a = R * (ay + by),
      b = -R * (ax + bx),
      c = ay * bx + ax * by,
      d = ay * by - ax * bx;
    const bound =
      Math.sqrt(Math.max(0, q - separation ** 2)) / (Math.sqrt(1 - separation ** 2) + Math.sqrt(1 - q)) +
      1e-10;
    const eq = [a + c, 2 * b + 4 * d, -6 * c, 2 * b - 4 * d, c - a];
    for (const x of roots(eq, -bound, bound)) {
      const n = add(V(0, 0, 0), n0, (1 - x * x) / (1 + x * x));
      const normal = add(n, t, (2 * x) / (1 + x * x)),
        p = add(m.origin, normal, -R);
      const hit = validatedHit(m, source, p, normal);
      if (hit && dot(hit.d, normal) > 0 && (exit === undefined || opening(m, p, hit.d) === exit))
        return hit;
    }
    return null;
  }
  // The specular point on a convex sphere lies in the plane through its center,
  // eye and source. Bisect the visible arc where tangential components cancel.
  function specular(m, source, exit) {
    if (m.radius < 0) return concaveHit(m, source, exit);
    let p,
      n = m.n;
    const eye = m.eye;
    if (!m.origin) {
      const a = dot(sub(eye, m.center), n),
        b = dot(sub(source, m.center), n);
      if (!(a > 0 && b > 0)) return null;
      const virtual = add(eye, n, -2 * a);
      p = add(virtual, sub(source, virtual), a / (a + b));
    } else {
      const A = sub(eye, m.origin),
        B = sub(source, m.origin),
        a = len(A),
        b = len(B),
        R = m.radius;
      if (Math.min(a, b) <= R) return null;
      const x = unit(A),
        proj = dot(x, B),
        off = sub(B, V(x.x * proj, x.y * proj, x.z * proj));
      const distance = len(off),
        alpha = Math.atan2(distance, proj);
      let lo = Math.max(0, alpha - Math.acos(R / b)),
        hi = Math.min(alpha, Math.acos(R / a));
      if (hi < lo) return null;
      if (distance < 1e-12) n = x;
      else {
        const y = unit(off);
        for (let j = 0; j < 33; j++) {
          const t = (lo + hi) * 0.5,
            k = alpha - t;
          const left = (a * Math.sin(t)) / Math.sqrt(a * a + R * R - 2 * a * R * Math.cos(t));
          const right = (b * Math.sin(k)) / Math.sqrt(b * b + R * R - 2 * b * R * Math.cos(k));
          if (left > right) hi = t;
          else lo = t;
        }
        const t = (lo + hi) * 0.5;
        n = add(V(x.x * Math.cos(t), x.y * Math.cos(t), x.z * Math.cos(t)), y, Math.sin(t));
      }
      if (dot(n, m.n) <= 0) return null;
      p = add(m.origin, n, R);
    }
    return validatedHit(m, source, p, n);
  }
  function validatedHit(m, source, p, n) {
    const eye = m.eye;
    const dp = sub(p, m.center),
      u = dot(dp, m.u),
      v = dot(dp, m.w);
    if (!onGlass(m, u, v)) return null;
    const e = unit(sub(eye, p)),
      d = unit(sub(source, p)),
      cos = dot(e, n);
    if (cos <= 0 || d.y <= 0 || !clear(m, p, d)) return null;
    return { p, n, e, d, cos, u, v, de: len(sub(eye, p)), ds: len(sub(source, p)) };
  }
  function sees(m, x, y, z) {
    return !!specular(m, V(x, y, z));
  }
  // Differential ray spreading. Principal curvatures of optical path length
  // for an external specular sphere (R = infinity for a plane).
  function spread(hit, R) {
    const { de, ds, cos } = hit,
      k = 1 / de + 1 / ds,
      q = (2 * cos) / R;
    return (cos * cos) / Math.abs(de * de * ds * ds * (k + q) * (k * cos * cos + q));
  }
  // CIE 146 general disability glare equation. Angle in degrees from the forward task.
  function scatter(angle, age, p) {
    if (angle <= 0.1 || angle >= 100) return null;
    return 10 / angle ** 3 + (5 / angle ** 2 + (0.1 * p) / angle) * (1 + (age / 62.5) ** 4) + 0.0025 * p;
  }
  // Bin contributions in glass coordinates using the same samples that
  // survive the final exposure refinement. Empty cells contribute no lux.
  function depositEye(bins, m, u, v, lux) {
    const i = clamp(Math.floor((u / m.width + 0.5) * 36), 0, 35);
    const j = clamp(Math.floor((0.5 - v / m.height) * 16), 0, 15);
    bins[j * 36 + i] += lux === null ? NaN : lux;
  }
  function eyeMap(m) {
    const cells = new Float64Array(36 * 16);
    for (const path of m.paths) {
      if (path.unresolved) {
        cells.fill(NaN);
        break;
      }
      if (path.bins) for (let i = 0; i < cells.length; i++) cells[i] += path.bins[i];
    }
    return { width: 36, height: 16, cells, lux: m.lux };
  }
  // Integrate radiance over the apparent solid angle of the illuminated
  // glass. This remains finite at a focus and includes every image of a lamp.
  // Project triangles to the finite emitting rectangle and clip in glass
  // coordinates, so a small lamp image need not contain a grid center.
  function apertureIntegral(m, l, nx, nz) {
    const bins = m.recordEye ? new Float64Array(36 * 16) : null;
    let lux = 0,
      veil = 0,
      area = 0,
      missing = false,
      valid = true,
      hit = null,
      nearest = Infinity;
    const hw = lampW / 2,
      hh = lampH / 2;
    const sample = (u, v) => {
      const { p, d, open } = ray(m, u, v),
        dy = l.y - p.y;
      const x = (p.x - l.x) * d.y + dy * d.x,
        z = (p.z - l.z) * d.y + dy * d.z;
      // Homogeneous half-planes avoid division by nearly horizontal depth.
      return { u, v, open, edges: [d.y * hw + x, d.y * hw - x, d.y * hh + z, d.y * hh - z, dy] };
    };
    function accumulate(u, v, weight) {
      const { p, d, n, open } = ray(m, u, v);
      if (!open || l.y <= p.y) return;
      const ds = (l.y - p.y) / d.y,
        source = add(p, d, ds);
      const x = source.x - l.x,
        z = source.z - l.z;
      if (Math.abs(x) > hw || Math.abs(z) > hh) return;
      const e = unit(sub(m.eye, p)),
        de = len(sub(m.eye, p)),
        cos = dot(e, n);
      const I = candela(l, -d.x, -d.y, -d.z);
      if (x * x + z * z < nearest) {
        nearest = x * x + z * z;
        hit = { p, n, e, d, cos, u, v, de, ds, source, I };
      }
      area += weight;
      if (I === null) {
        if (bins) depositEye(bins, m, u, v, null);
        missing = true;
        return;
      }
      const solidAngle = (weight * cos) / (dot(m.n, n) * de * de);
      const intensity = (I * m.rho * m.tau) / (lampW * lampH * d.y);
      const part = intensity * solidAngle * Math.max(0, e.y);
      lux += part;
      if (bins) depositEye(bins, m, u, v, part);
      if (part > 0) {
        const w = scatter(Math.acos(clamp(e.y, -1, 1)) / rad, m.age, m.pigment);
        if (w === null) valid = false;
        else veil += part * w;
      }
    }
    function triangle(a, b, c) {
      let vertices = [a, b, c];
      for (let k = 0; k < 5; k++) {
        const output = [];
        let prev = vertices.at(-1);
        for (const p of vertices) {
          const f = p.edges[k],
            g = prev.edges[k];
          if (f < 0 !== g < 0) {
            const t = g / (g - f);
            output.push({
              u: prev.u + t * (p.u - prev.u),
              v: prev.v + t * (p.v - prev.v),
              edges: prev.edges.map((v, i) => v + t * (p.edges[i] - v)),
            });
          }
          if (f >= 0) output.push(p);
          prev = p;
        }
        if (output.length < 3) return;
        vertices = output;
      }
      const origin = vertices[0];
      for (let k = 2; k < vertices.length; k++) {
        const p = vertices[k - 1],
          q = vertices[k];
        const da =
          Math.abs((p.u - origin.u) * (q.v - origin.v) - (p.v - origin.v) * (q.u - origin.u)) / 2;
        if (da > 0) accumulate((origin.u + p.u + q.u) / 3, (origin.v + p.v + q.v) / 3, da);
      }
    }
    function tile(a, b, c, d, level) {
      // Allow for curvature between the corners before discarding a tile.
      const span = (b.u - a.u) ** 2 + (d.v - a.v) ** 2;
      const margin = span * curvature;
      let inside = a.open && b.open && c.open && d.open;
      for (let k = 0; k < 5; k++) {
        const A = a.edges[k],
          B = b.edges[k],
          C = c.edges[k],
          D = d.edges[k];
        if (Math.max(A, B, C, D) < -margin) return;
        if (Math.min(A, B, C, D) < margin) inside = false;
      }
      const u = (a.u + b.u) / 2,
        v = (a.v + d.v) / 2;
      if (inside && level >= 1) {
        accumulate(u, v, (b.u - a.u) * (d.v - a.v));
        return;
      }
      if (level === depth) {
        triangle(a, b, c);
        triangle(a, c, d);
        return;
      }
      const ab = sample(u, a.v),
        bc = sample(b.u, v),
        cd = sample(u, d.v),
        da = sample(a.u, v),
        mid = sample(u, v);
      tile(a, ab, mid, da, level + 1);
      tile(ab, b, bc, mid, level + 1);
      tile(mid, bc, c, cd, level + 1);
      tile(da, mid, cd, d, level + 1);
    }
    const depth = Math.max(2, Math.ceil(Math.log2(Math.max(nx / 6, nz / 4))));
    const curvature =
      (1 + Math.abs(l.y - m.y)) * (1 / m.radius ** 2 + 1 / len(sub(m.eye, m.center)) ** 2);
    const row = (j) =>
      Array.from({ length: 13 }, (_, i) => sample((i / 12 - 0.5) * m.width, (j / 8 - 0.5) * m.height));
    let lower = row(0);
    for (let j = 1; j <= 8; j++) {
      const upper = row(j);
      for (let i = 0; i < 12; i++) tile(lower[i], lower[i + 1], upper[i + 1], upper[i], 0);
      lower = upper;
    }
    return {
      bins,
      lux: missing ? null : lux,
      veil: missing || !valid ? null : veil,
      hit,
      glassFraction: area / (m.width * m.height),
    };
  }
  function integrate(m, l, nx = 24, nz = 12) {
    if (m.radius < 0) return apertureIntegral(m, l, nx, nz);
    let sum = 0,
      veil = 0,
      valid = true,
      count = 0,
      unknown = 0,
      representative = null,
      nearest = Infinity;
    const bins = m.recordEye ? new Float64Array(36 * 16) : null;
    // Uniform aperture quadrature. Intensity is cd for the whole lamp.
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = ((i + 0.5) / nx - 0.5) * lampW,
          z = ((j + 0.5) / nz - 0.5) * lampH;
        const q = V(l.x + x, l.y, l.z + z),
          hit = specular(m, q);
        if (!hit) continue;
        count++;
        const I = candela(l, -hit.d.x, -hit.d.y, -hit.d.z);
        const lux = I === null ? null : I * spread(hit, m.radius) * Math.max(0, hit.e.y) * m.rho * m.tau;
        if (bins) depositEye(bins, m, hit.u, hit.v, lux === null ? null : lux / (nx * nz));
        if (lux === null) unknown++;
        else {
          sum += lux;
          if (lux > 0) {
            const weight = scatter(Math.acos(clamp(hit.e.y, -1, 1)) / rad, m.age, m.pigment);
            if (weight === null) valid = false;
            else veil += lux * weight;
          }
        }
        if (x * x + z * z < nearest) {
          representative = { ...hit, source: q, I };
          nearest = x * x + z * z;
        }
      }
    return {
      lux: unknown ? null : sum / (nx * nz),
      veil: unknown || !valid ? null : veil / (nx * nz),
      bins,
      fraction: count / (nx * nz),
      hit: representative,
    };
  }
  // A narrow emitter sliver can run between all quadrature centers.
  // Probe the perimeter before accepting a completely blocked or open result.
  function crossesEdge(m, l, open) {
    const check = (u, v) => !!specular(m, V(l.x + u * lampW, l.y, l.z + v * lampH)) !== open;
    for (const sign of [-0.5, 0.5]) {
      for (let j = 0; j <= 8; j++) if (check(j / 8 - 0.5, sign)) return true;
      for (let j = 1; j < 4; j++) if (check(sign, j / 4 - 0.5)) return true;
    }
    return false;
  }
  function exposure(m, lamps) {
    m.paths = lamps.map((l) => {
      if (m.radius < 0) return apertureIntegral(m, l, 48, 24);
      const initial = integrate(m, l);
      if (initial.fraction > 0 && initial.fraction < 1) return integrate(m, l, 48, 24);
      if (!crossesEdge(m, l, initial.fraction === 1)) return initial;
      const fine = integrate(m, l, 96, 48);
      if (fine.hit || !l.beam) return fine;
      // A perimeter hit without measurable sampled area is unresolved.
      return { ...fine, lux: null, veil: null, unresolved: true };
    });
    m.lux = m.paths.some((p) => p.lux === null) ? null : m.paths.reduce((sum, p) => sum + p.lux, 0);
    return m.lux;
  }
  // Luminous flux reflected across the entire aperture in all directions.
  // Integrate incident illuminance times true surface area and reflectance.
  // Only an interior mirror receives the light through a modeled window.
  function reflectedFlux(m, lamps, nu = 18, nv = 8, nx = 6, nz = 3, cells = null) {
    const sources = [];
    for (const lamp of lamps) {
      if (!lamp.beam || !lamp.gain) continue;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          sources.push({
            lamp,
            x: lamp.x + lampW * ((i + 0.5) / nx - 0.5),
            z: lamp.z + lampH * ((j + 0.5) / nz - 0.5),
          });
        }
    }
    if (!sources.length) {
      cells?.fill(0);
      return 0;
    }
    const factor = (m.rho * (m.side ? 1 : m.tau)) / (nx * nz);
    let sum = 0;
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const u = m.width * ((i + 0.5) / nu - 0.5),
          v = m.height * ((j + 0.5) / nv - 0.5);
        if (!onGlass(m, u, v)) continue;
        const { p, n } = surface(m, u, v);
        const areaFactor = 1 / dot(n, m.n);
        let local = 0;
        for (const { lamp, x, z } of sources) {
          if (lamp.y <= p.y) continue;
          const d = V(x - p.x, lamp.y - p.y, z - p.z);
          const projected = dot(n, d);
          if (projected <= 0 || !sourceClear(m, p, d, lamp.y)) continue;
          const cd = candela(lamp, -d.x, -d.y, -d.z);
          if (cd === null) {
            if (!cells) return null;
            local = NaN;
            break;
          }
          const r2 = dot(d, d);
          local += (cd * projected) / (r2 * Math.sqrt(r2));
        }
        if (cells) cells[(nv - 1 - j) * nu + i] = local * factor;
        sum += local * areaFactor;
      }
    return Number.isFinite(sum) ? (sum * factor * m.width * m.height) / (nu * nv) : null;
  }
  // Reflected luminous exitance at the glass. No recipient is assumed.
  function reflectionMap(m, lamps) {
    const width = 36,
      height = 16,
      cells = new Float32Array(width * height);
    const flux = reflectedFlux(m, lamps, width, height, 10, 6, cells);
    return { width, height, cells, flux };
  }
  function totalFlux(s) {
    const lamps = emitters(s);
    let sum = 0;
    for (let i = 0; i < s.mirrors.length; i++) {
      const value = reflectedFlux(mirror(s, i), lamps, 36, 16, 10, 6);
      if (value === null) return null;
      sum += value;
    }
    return sum;
  }
  function evaluate(s) {
    const lamps = emitters(s),
      car = vehicles[s.vehicle];
    const views = s.mirrors.map((_, i) => {
      const m = mirror(s, i);
      if (s.layers.reflections && s.layers.eyeLight) m.recordEye = true;
      exposure(m, lamps);
      m.centered = sees(m, s.offset, s.behind, s.slice);
      return m;
    });
    const lux = views.some((m) => m.lux === null) ? null : views.reduce((sum, m) => sum + m.lux, 0);
    const paths = views.flatMap((m) => m.paths);
    const veil = paths.some((p) => p.veil === null) ? null : paths.reduce((a, p) => a + p.veil, 0);
    const loss = veil === null ? null : veil / (s.background + veil);
    return { car, following: vehicles[s.following], lamps, views, lux, veil, loss };
  }
  return {
    rad,
    clamp,
    V,
    add,
    sub,
    dot,
    len,
    vehicles,
    selectVehicle,
    defaults,
    place,
    intensity,
    emitters,
    candela,
    mirror,
    opening,
    surface,
    ray,
    specular,
    sees,
    spread,
    scatter,
    integrate,
    exposure,
    reflectedFlux,
    reflectionMap,
    eyeMap,
    totalFlux,
    evaluate,
    lampW,
    lampH,
  };
})();
if (typeof module !== 'undefined') module.exports = Optics;
