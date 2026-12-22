// Geometry shared by the mirror panels, plan sections and object visibility tests.
const Trace = ((Optics) => {
  const { ray, clamp, target, lampW, lampH, candela } = Optics;
  const fields = [],
    screens = [];
  function section(m, z, far) {
    const key = [m.key, z, far].join('/');
    if (fields[m.i]?.key === key) return fields[m.i].bands;
    // Intersect the reflected beam with stations along the road. Each station
    // cuts the sampled aperture into a cross section in the x,z plane.
    const columns = [],
      nu = 100,
      nv = 68;
    for (let i = 0; i <= nu; i++) {
      const rays = [];
      for (let j = 0; j <= nv; j++) {
        const { p, d, open } = ray(m, (i / nu - 0.5) * m.width, (j / nv - 0.5) * m.height);
        if (open) rays.push({ x: p.x, y: p.y, z: p.z, dx: d.x / d.y, dz: d.z / d.y });
      }
      if (rays.length) columns.push(rays);
    }
    const bands = [];
    let band = [];
    for (let k = Math.ceil(m.y * 10); k <= far * 10; k++) {
      const y = k / 10;
      let lo = Infinity,
        hi = -Infinity;
      for (const col of columns) {
        let a = 0,
          b = col.length - 1;
        while (b - a > 1) {
          const h = (a + b) >> 1,
            r = col[h];
          if (r.z + (y - r.y) * r.dz < z) a = h;
          else b = h;
        }
        const s = col[a],
          t = col[b],
          z0 = s.z + (y - s.y) * s.dz,
          z1 = t.z + (y - t.y) * t.dz;
        if (y < s.y || y < t.y || z < z0 || z > z1 || z1 <= z0) continue;
        const f = (z - z0) / (z1 - z0);
        const x = (1 - f) * (s.x + (y - s.y) * s.dx) + f * (t.x + (y - t.y) * t.dx);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      // Refine both edges against the inverse specular solution. A finite
      // aperture grid can otherwise leave bands of false occlusion at long range.
      const visible = (x) => Optics.sees(m, x, y, z);
      const mid = (lo + hi) * 0.5;
      if (lo <= hi && visible(mid)) {
        function refine(seed, sign) {
          let inside = mid,
            outside = seed,
            step = 0.01;
          if (visible(seed)) {
            inside = seed;
            while (visible(inside + sign * step) && step < 64) step *= 2;
            outside = inside + sign * step;
          }
          for (let k = 0; k < 24 && Math.abs(inside - outside) > 0.000002; k++) {
            const candidate = (inside + outside) / 2;
            if (visible(candidate)) inside = candidate;
            else outside = candidate;
          }
          return (inside + outside) / 2;
        }
        band.push({ lo: refine(lo, -1), hi: refine(hi, 1), y });
      } else if (band.length) {
        bands.push(band);
        band = [];
      }
    }
    if (band.length) bands.push(band);
    fields[m.i] = { key, bands };
    return bands;
  }
  // Opaque vehicle for direct light to a test surface. The cabin openings
  // used for mirror paths are modeled separately in model.js.
  function shadow(l, x, y, car) {
    const w = car.w / 2,
      h = car.l / 2;
    if (y > h || l.y < -h) return false;
    const a = Math.max(0, (l.y - h) / (l.y - y)),
      b = Math.min(1, (l.y + h) / (l.y - y));
    const x1 = l.x + (x - l.x) * a,
      x2 = l.x + (x - l.x) * b;
    return Math.min(x1, x2) <= w && Math.max(x1, x2) >= -w;
  }
  function illuminance(r, x, y, z, ground) {
    let total = 0,
      missing = false;
    for (const l of r.lamps) {
      const dx = x - l.x,
        dy = y - l.y,
        dz = z - l.z;
      if (dy >= 0 || shadow(l, x, y, r.car)) continue;
      const cd = candela(l, dx, dy, dz);
      if (cd === null) {
        missing = true;
        continue;
      }
      const d2 = dx * dx + dy * dy + dz * dz;
      total += (cd * (ground ? -dz : -dy)) / (d2 * Math.sqrt(d2));
    }
    return { total, missing };
  }
  // A ray-box intersection, returning the first surface along a reflected ray.
  function box(q, x0, x1, y0, y1, z0, z1, planes) {
    const { p, d } = q;
    const a = (x0 - p.x) / d.x,
      b = (x1 - p.x) / d.x,
      c = (z0 - p.z) / d.z,
      e = (z1 - p.z) / d.z;
    let near = Math.max(0, Math.min(a, b), (y0 - p.y) / d.y, Math.min(c, e));
    let far = Math.min(Math.max(a, b), (y1 - p.y) / d.y, Math.max(c, e));
    if (near > far) return Infinity;
    for (const [x, y, z, bound] of planes) {
      const slope = x * d.x + y * d.y + z * d.z;
      const delta = bound - x * (p.x - (x0 + x1) / 2) - y * (p.y - y0) - z * p.z;
      if (slope === 0) {
        if (delta < 0) return Infinity;
        continue;
      }
      if (slope > 0) far = Math.min(far, delta / slope);
      else near = Math.max(near, delta / slope);
      if (near > far) return Infinity;
    }
    return near;
  }
  function geometry(s) {
    const x = s.offset,
      y = s.behind - target.l / 2;
    // Intersections of half spaces for the bumper, sloped hood, cabin and roof.
    return [
      [
        x - 0.92,
        x + 0.92,
        y,
        y + 4.52,
        0.14,
        0.84,
        [
          [1, -0.36, 0, 0.83],
          [-1, -0.36, 0, 0.83],
          [0, -1, 1, 0.84],
        ],
      ],
      [
        x - 0.89,
        x + 0.89,
        y + 0.03,
        y + 4.28,
        0.84,
        0.98,
        [
          [0, -0.19, 1, 0.84],
          [1, 0, 0.55, 1.345],
          [-1, 0, 0.55, 1.345],
        ],
      ],
      [
        x - 0.83,
        x + 0.83,
        y + 0.79,
        y + 3.9,
        0.98,
        1.415,
        [
          [0, -0.62, 1, 0.98],
          [0, 0.6, 1, 2.846],
          [1, 0, 0.41, 1.23],
          [-1, 0, 0.41, 1.23],
        ],
      ],
      [
        x - 0.65,
        x + 0.65,
        y + 1.49,
        y + 3.14,
        1.415,
        1.46,
        [
          [0, -0.21, 1, 1.415],
          [1, 0, 2, 3.48],
          [-1, 0, 2, 3.48],
        ],
      ],
    ];
  }
  function hitCar(q, boxes, s) {
    const { p, d } = q,
      front = boxes[0][2];
    if (front + target.l < p.y) return null;
    const a = p.x + (Math.max(0, front - p.y) * d.x) / d.y,
      b = p.x + ((front + target.l - p.y) * d.x) / d.y;
    if (Math.min(a, b) > s.offset + 0.92 || Math.max(a, b) < s.offset - 0.92) return null;
    let depth = Infinity,
      face = -1;
    for (let i = 0; i < boxes.length; i++) {
      const h = box(q, ...boxes[i]);
      if (h < depth) {
        face = i;
        depth = h;
      }
    }
    const t = (front - p.y) / d.y;
    if (t > 0 && t <= depth + 1e-8 && Math.abs(p.z + t * d.z - s.height) < lampH / 2) {
      const x = p.x + t * d.x - s.offset;
      if (Math.abs(Math.abs(x) - 0.69) < lampW / 2) return { face: 4, depth: t, lamp: x < 0 ? 0 : 1 };
    }
    if (face === -1) return null;
    return {
      face,
      depth,
      x: p.x + depth * d.x - s.offset,
      y: p.y + depth * d.y - front,
      z: p.z + depth * d.z,
    };
  }
  // Rays that meet our own car terminate on its painted side or the cabin frame.
  // y and z are world positions, so door seams and glass move with the reflection.
  function ownSurface(q, m) {
    const { p, d } = q,
      c = m.car;
    if (q.body) {
      const t = ((m.side * c.w) / 2 - p.x) / d.x;
      const y = p.y + t * d.y,
        z = p.z + t * d.z,
        rel = z - c.eye;
      const seam = Math.min(Math.abs(y - 0.25), Math.abs(y - c.window + 0.14));
      const end = Math.min(c.window - 0.15, c.l / 2 - 0.56);
      if (
        rel > -0.265 &&
        rel < 0.17 &&
        y < end &&
        y > -0.9 &&
        rel < 0.15 - 0.37 * Math.max(y - end + 0.55, 0)
      ) {
        if (seam < 0.055 || y > end - 0.06) return [15, 20, 28];
        const tint = 35 + 105 * (rel + 0.27) + 17 * Math.sin(4 * y + rel * 3);
        return [tint * 0.72, tint * 0.9, tint + 18];
      }
      if (y > c.l / 2 - 0.19 && rel < -0.16 && rel > -0.36) return [229, 49, 36];
      if (seam < 0.009) return [48, 56, 69];
      if (Math.abs(rel + 0.29) < 0.012 && y < end) return [242, 248, 255];
      if (
        Math.abs(rel + 0.39) < 0.027 &&
        ((y > -0.06 && y < 0.14) || (y > end - 0.28 && y < end - 0.08))
      )
        return rel > -0.395 ? [245, 249, 255] : [41, 50, 66];
      if (rel > -0.27 && y >= end) {
        const k = 185 + 38 * Math.cos(10 * (y - end));
        return [k, k + 7, k + 14];
      }
      const paint = 166 + 53 * Math.cos(10 * (rel + 0.31)) + 12 * Math.cos(y * 3);
      return [paint, paint + 7, paint + 17];
    }
    if (!m.side) {
      const t = (c.window - p.y) / d.y,
        x = p.x + t * d.x,
        z = p.z + t * d.z;
      const edge = Math.min(c.aperture - Math.abs(x), z - c.sill, c.roof - z);
      if (edge > 0) return [112, 128, 145];
      if (edge > -0.035) return [15, 17, 22];
      const k = 48 + 22 * Math.cos(5 * x + z);
      return [k, k + 6, k + 15];
    }
    return [16, 19, 24];
  }
  function cache(m) {
    if (screens[m.i]?.key === m.key) return screens[m.i];
    const width = m.side ? 288 : 464,
      height = Math.min(300, Math.round((width * m.height) / m.width)),
      rays = [];
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const q = ray(m, ((i + 0.5) / width - 0.5) * m.width, (0.5 - (j + 0.5) / height) * m.height);
        if (q.open) {
          const { p, d } = q;
          const road = d.z < 0 ? -p.z / d.z : Infinity;
          const fence = ((d.x > 0 ? 5.5 : -5.5) - p.x) / d.x;
          q.road = road;
          if (fence > 0 && fence < road && p.z + fence * d.z < 0.76) {
            q.rail = p.z + fence * d.z;
            q.fy = p.y + fence * d.y;
          } else if (road < Infinity) {
            q.x = p.x + road * d.x;
            q.y = p.y + road * d.y;
          }
        }
        rays.push(q);
      }
    return (screens[m.i] = { key: m.key, rays, width, height });
  }
  // A material-color display of the first hit. Only light measurements are in SI units.
  // Geometry sampling is independent of screen DPI and canvas size.
  function image(s, r, m) {
    const { width, height, rays } = cache(m),
      boxes = geometry(s);
    const data = new Uint8ClampedArray(width * height * 4);
    const scale = Math.sqrt((m.rho * m.tau) / 0.64);
    let count = 0;
    for (let i = 0; i < rays.length; i++) {
      const q = rays[i],
        k = 4 * i;
      data[k + 3] = 255;
      if (!q.open) {
        const rgb = ownSurface(q, m);
        data[k] = rgb[0] * scale;
        data[k + 1] = rgb[1] * scale;
        data[k + 2] = rgb[2] * scale;
        continue;
      }
      const { d } = q,
        obj = hitCar(q, boxes, s);
      let red = 0,
        green = 0,
        blue = 0;
      if (obj) {
        count++;
        const { face, x, y, z } = obj;
        if (face === 4) {
          const l = r.lamps[obj.lamp],
            cd = candela(l, -d.x, -d.y, -d.z);
          if (cd === null) {
            red = 231;
            green = 116;
            blue = 245;
          } else if (!cd) {
            red = 90;
            green = 96;
            blue = 104;
          } else {
            const L = cd / (lampW * lampH * d.y);
            const value = 255 * (1 - Math.exp(-Math.sqrt((L * m.rho * m.tau) / 3000)));
            data[k] = value;
            data[k + 1] = value * 0.97;
            data[k + 2] = value * 0.86;
            continue;
          }
        } else if (face === 2) {
          const pillar =
            (Math.abs(x) + 0.41 * z > 1.18 && y < 0.79 + (z - 0.98) / 0.62 + 0.09) ||
            Math.abs(y - 2.15) < 0.06;
          const sky = 15 + 62 * (z - 0.98) + 7 * Math.cos(6 * x);
          red = pillar ? 173 : sky;
          green = pillar ? 66 : sky + 10;
          blue = pillar ? 18 : sky + 22;
        } else if (face === 0 && y < 0.02 && Math.abs(x) > 0.52 && z > 0.715 && z < 0.83) {
          red = 56;
          green = 62;
          blue = 67;
        } else if (face === 0 && y < 0.02 && Math.abs(x) < 0.47 && z > 0.676 && z < 0.793) {
          red = 27;
          green = 33;
          blue = 41;
        } else if (
          face === 0 &&
          Math.abs(x) > 0.89 &&
          Math.min(Math.abs(y - 0.78), Math.abs(y - 3.71)) ** 2 + (z - 0.33) ** 2 < 0.34 ** 2
        ) {
          red = 24;
          green = 28;
          blue = 35;
        } else if (
          face === 0 &&
          (z < 0.22 || (Math.abs(x) < 0.48 && z < 0.63 && z > 0.29) || (Math.abs(x) > 0.65 && z < 0.4))
        ) {
          const plate = z > 0.31 && z < 0.45 && Math.abs(x) < 0.21;
          red = plate ? 169 : 15;
          green = plate ? 177 : 20;
          blue = plate ? 186 : 26;
        } else {
          const f =
            face === 3
              ? 1
              : face === 1
                ? 0.97 + 0.09 * Math.sin(5 * y)
                : y < 0.01
                  ? 0.55 + 0.48 * z
                  : 0.54 + 0.18 * (z - 0.25);
          red = 250 * f;
          green = 103 * f;
          blue = 34 * f;
        }
      } else if (q.rail !== undefined) {
        const lit = q.rail > 0.67 || q.fy % 4 < 0.12;
        red = lit ? 182 : 50;
        green = lit ? 167 : 57;
        blue = lit ? 136 : 69;
      } else if (q.road < Infinity) {
        const x = Math.abs(q.x);
        const paint =
          Math.abs(x - 5.25) < 0.065 || (Math.abs(x - 1.8) < 0.065 && ((q.y % 3.4) + 3.4) % 3.4 < 1.6);
        const E = s.beam && q.y < r.lamps[0].y ? illuminance(r, q.x, q.y, 0, true) : null;
        const light = E && !E.missing ? E.total : 0;
        const y = Math.max(0, q.y);
        const f = paint ? 142 : x > 5.4 ? 16 : 32 + Math.min(18, y * 0.55);
        const extra = 20 * Math.log1p(light);
        red = f + extra;
        green = f + 6 + extra * 0.88;
        blue = f + 16 + extra * 0.63;
      } else {
        const horizon = 1 - clamp(d.z * 5, 0, 1);
        red = 32 + 114 * horizon;
        green = 53 + 105 * horizon;
        blue = 90 + 85 * horizon;
      }
      data[k] = red * scale;
      data[k + 1] = green * scale;
      data[k + 2] = blue * scale;
    }
    return { data, width, height, visible: count > 0 || m.paths.some((p) => p.hit) };
  }
  return { image, section, illuminance, geometry, hitCar };
})(typeof module !== 'undefined' ? require('./model.js') : Optics);
if (typeof module !== 'undefined') module.exports = Trace;
