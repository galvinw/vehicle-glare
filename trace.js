// Geometry shared by the mirror panels, plan sections and object visibility tests.
const Trace = ((Optics) => {
  const { ray, clamp, lampW, lampH, candela } = Optics;
  const fields = [],
    screens = [];
  function section(m, z, far) {
    const key = [m.key, z, far].join('/');
    if (fields[m.i]?.key === key) return fields[m.i].bands;
    // Intersect the reflected beam with stations along the road. Each station
    // cuts the sampled aperture into a cross section in the x,z plane.
    const groups = new Map(),
      nu = m.side ? 100 : 320,
      nv = 68;
    for (let i = 0; i <= nu; i++) {
      const byWindow = new Map();
      const at = (j) => ray(m, (i / nu - 0.5) * m.width, (j / nv - 0.5) * m.height);
      const windowId = (q) => (q.open ? Optics.opening(m, q.p, q.d) : null);
      const append = (id, { p, d }) => {
        if (!byWindow.has(id)) byWindow.set(id, []);
        byWindow.get(id).push({ x: p.x, y: p.y, z: p.z, dx: d.x / d.y, dz: d.z / d.y });
      };
      // A roof or sill can clip the aperture between adjacent samples.
      // Keep the last open ray at each such boundary.
      let last = null;
      for (let j = 0; j <= nv; j++) {
        const q = at(j),
          id = windowId(q);
        if (j && last !== id) {
          for (const k of [last, id]) {
            if (k === null) continue;
            let a = k === last ? j - 1 : j,
              b = k === last ? j : j - 1;
            for (let n = 0; n < 10; n++) {
              const mid = (a + b) / 2;
              if (windowId(at(mid)) === k) a = mid;
              else b = mid;
            }
            append(k, at(a));
          }
        }
        if (id !== null) append(id, q);
        last = id;
      }
      for (const [id, rays] of byWindow) {
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(rays);
      }
    }
    const bands = [];
    for (const [id, columns] of groups) {
      let band = [],
        secondary = [];
      for (let k = Math.ceil(m.y * 10); k <= far * 10; k++) {
        const y = k / 10;
        let lo = Infinity,
          hi = -Infinity;
        for (const col of columns) {
          if (m.radius < 0) {
            // After a fold the vertical ordering may reverse or cross the
            // requested height several times. Intersect every segment.
            let prev = col[0],
              z0 = prev.z + (y - prev.y) * prev.dz;
            for (let i = 1; i < col.length; i++) {
              const next = col[i],
                z1 = next.z + (y - next.y) * next.dz;
              if (z0 !== z1 && (z - z0) * (z - z1) <= 0 && y >= Math.max(prev.y, next.y)) {
                const f = (z - z0) / (z1 - z0),
                  x =
                    (1 - f) * (prev.x + (y - prev.y) * prev.dx) + f * (next.x + (y - next.y) * next.dx);
                lo = Math.min(lo, x);
                hi = Math.max(hi, x);
              }
              z0 = z1;
              prev = next;
            }
            continue;
          }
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
        const visible = (x) => {
          const hit = Optics.specular(m, { x, y, z }, id);
          return !!hit && Optics.opening(m, hit.p, hit.d) === id;
        };
        function boundary(inside, outside) {
          for (let k = 0; k < 24 && Math.abs(inside - outside) > 0.000002; k++) {
            const candidate = (inside + outside) / 2;
            if (visible(candidate)) inside = candidate;
            else outside = candidate;
          }
          return (inside + outside) / 2;
        }
        const mid = (lo + hi) / 2;
        function refine(seed, sign) {
          if (!visible(seed)) return boundary(mid, seed);
          let step = 0.01;
          while (visible(seed + sign * step) && step < 64) step *= 2;
          return boundary(seed, seed + sign * step);
        }
        let extra = null;
        if (lo <= hi && visible(mid)) {
          band.push({ lo: refine(lo, -1), hi: refine(hi, 1), y });
        } else if (lo <= hi && (visible(lo) || visible(hi))) {
          // A horizontal slice grazing the curved glass may cut two separate corners.
          // Keep the lobes distinct instead of filling the invisible center.
          const parts = [];
          if (visible(lo)) parts.push({ lo: refine(lo, -1), hi: boundary(lo, mid), y });
          if (visible(hi)) parts.push({ lo: boundary(hi, mid), hi: refine(hi, 1), y });
          parts.sort((a, b) => b.hi - b.lo - (a.hi - a.lo));
          band.push(parts[0]);
          extra = parts[1];
        } else if (band.length) {
          bands.push(band);
          band = [];
        }
        if (extra) secondary.push(extra);
        else if (secondary.length) {
          bands.push(secondary);
          secondary = [];
        }
      }
      if (secondary.length) bands.push(secondary);
      if (band.length) bands.push(band);
    }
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
    const v = Optics.vehicles[s.following],
      x = s.offset,
      y = s.behind - v.l / 2,
      a = v.w / 2;
    // Separate clipped solids for bumper, hood, cabin and roof. Cabin length
    // and rear slope distinguish a sedan trunk, SUV tail and pickup bed.
    const belt = v.hood,
      nose = belt * 0.89,
      roof = v.roof - 0.035;
    const front = 0.189 * v.l,
      start = 0.285 * v.l,
      end = v.cabinEnd * v.l,
      top = v.roofEnd * v.l;
    const slope = (roof - belt) / (start - front),
      rearSlope = (roof - belt) / (end - top);
    const taper = (a * (0.92 - v.roofRatio)) / (roof - belt);
    const block = (w, from, to, bottom, ceiling, planes) => [
      x - w,
      x + w,
      y + from,
      y + to,
      bottom,
      ceiling,
      planes,
    ];
    return [
      block(a, 0, v.l, 0.14, nose, [
        [1, -0.36, 0, a * 0.91],
        [-1, -0.36, 0, a * 0.91],
      ]),
      block(a * 0.985, 0.02, v.l - 0.06, nose, belt, [
        [0, -0.21, 1, nose],
        [1, 0, 0.45, a * 0.985 + 0.45 * nose],
        [-1, 0, 0.45, a * 0.985 + 0.45 * nose],
      ]),
      block(a * 0.92, front, end, belt, roof, [
        [0, -slope, 1, belt],
        [0, rearSlope, 1, belt + rearSlope * (end - front)],
        [1, 0, taper, a * 0.92 + taper * belt],
        [-1, 0, taper, a * 0.92 + taper * belt],
      ]),
      block(a * v.roofRatio, start, top, roof, v.roof, []),
    ];
  }
  function hitCar(q, boxes, s) {
    const { p, d } = q,
      target = Optics.vehicles[s.following],
      front = boxes[0][2];
    if (front + target.l < p.y) return null;
    const a = p.x + (Math.max(0, front - p.y) * d.x) / d.y,
      b = p.x + ((front + target.l - p.y) * d.x) / d.y;
    if (Math.min(a, b) > s.offset + target.w / 2 || Math.max(a, b) < s.offset - target.w / 2)
      return null;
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
      if (Math.abs(Math.abs(x) - target.lampGap / 2) < lampW / 2)
        return { face: 4, depth: t, lamp: x < 0 ? 0 : 1 };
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
  // World-locked procedural materials. They do not enter the illuminance integral.
  const fract = (x) => x - Math.floor(x);
  function grain(x, y) {
    let z = Math.imul(Math.floor(x), 197279) ^ Math.imul(Math.floor(y), 1577334677);
    z = Math.imul(z ^ (z >>> 16), 0x7feb352d);
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = fract(x),
      v = fract(y);
    const a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v);
    return (
      ((1 - a) * grain(i, j) + a * grain(i + 1, j)) * (1 - b) +
      ((1 - a) * grain(i, j + 1) + a * grain(i + 1, j + 1)) * b
    );
  }
  function sky(d) {
    const theta = Math.atan2(d.x, d.y),
      alt = Math.asin(clamp(d.z, -1, 1));
    const x = theta * 5,
      y = alt * 11,
      cloud =
        noise(x + 34, y + 1) * 0.52 +
        noise(x * 2, y * 2) * 0.24 +
        noise(5 * x, y * 5) * 0.15 +
        noise(10 * x, y * 10) * 0.09;
    const horizon = Math.exp(-Math.max(0, alt) * 6);
    const mist = clamp((cloud - 0.39) * 3, 0, 1) * (0.5 + 0.5 * cloud);
    const city = theta * 69,
      building = 0.01 + 0.05 * grain(city, 58);
    if (alt < building) {
      const lit = fract(city * 4) < 0.45 && fract(alt * 290) < 0.52 && grain(city * 4, alt * 290) > 0.72;
      if (lit) return [236, 186, 105];
      const k = 21 + 18 * grain(city, 43);
      return [k, k + 5, k + 16];
    }
    const star = grain(theta * 530, alt * 530) > 0.9991 ? 100 * (1 - mist) : 0;
    const edge = 6 * noise(22 * x, 28 * y);
    const base = mist * 65 + edge + star;
    return [19 + 186 * horizon + base, 38 + 122 * horizon + base, 75 + 70 * horizon + base];
  }
  function pavement(x, y, dist) {
    const detail = clamp(12 / dist, 0.1, 1);
    const grit = (grain(x * 145, y * 145) - 0.5) * 29 * detail;
    const track = Math.cos((2 * Math.PI * x) / 1.8);
    const seam = fract(y / 4.5) < 0.005 || Math.abs(fract(x / 3.6) - 0.5) < 0.002;
    return (
      37 + grit + track * 5 + 10 * noise(x * 4, y * 0.6) + Math.min(10, dist * 0.55) - (seam ? 16 : 0)
    );
  }
  function cabin(q, m) {
    const { p, d } = q,
      c = m.car;
    const tSide = (((d.x > 0 ? 1 : -1) * c.w) / 2 - p.x) / d.x;
    const tRear = (c.window - p.y) / d.y;
    const tTop = d.z > 0 ? (c.roof - p.z) / d.z : Infinity;
    const tSeat = d.z < 0 ? (c.eye - 0.64 - p.z) / d.z : Infinity;
    const t = Math.min(tSide, tRear, tTop, tSeat);
    const x = p.x + t * d.x,
      y = p.y + t * d.y,
      z = p.z + t * d.z;
    if (t === tTop) {
      // Roof lining, panoramic shade and overhead light console.
      const edge = Math.min(0.55 - Math.abs(x), y + 0.68, 0.69 - y);
      const fiber = 12 * grain(x * 550, y * 550);
      if (y < -0.45 && Math.abs(x) < 0.215) {
        const inside = Math.abs(x) < 0.178 && y > -0.71 && y < -0.502;
        if (inside && Math.abs(x) > 0.098) return [198 + fiber, 184 + fiber, 149 + fiber];
        if (inside && Math.abs(x) < 0.068 && y < -0.54) return [32 + fiber, 39 + fiber, 47 + fiber];
        return [91 + fiber, 102 + fiber, 111 + fiber];
      }
      if (Math.abs(edge) < 0.014) return [30, 37, 49];
      if (edge > 0.01) {
        const k = 24 + 28 * noise(x * 8 + 4, y * 8) + fiber * 0.5;
        return [k, k + 15, k + 30];
      }
      const k = 90 + fiber + 20 * Math.sin(y * 4) - Math.abs(x) * 41;
      return [k + 10, k + 6, k];
    }
    if (t === tSeat) {
      const central = Math.abs(x);
      if (central < 0.17) {
        const ring = Math.hypot(x, fract((y + 0.05) * 5) / 5 - 0.1);
        if (ring < 0.072) return ring > 0.06 ? [152, 159, 169] : [12, 18, 21];
        if (y < -0.45 && central < 0.08) return [129, 138, 143];
        const edge = central > 0.155 || Math.abs(y - 0.15) < 0.015;
        if (edge) return [185, 190, 193];
      }
      const stitch = Math.abs(fract((central + 0.03) * 8) - 0.5) < 0.025 && fract(y * 42) < 0.6;
      const k = stitch
        ? 150
        : 29 + 11 * Math.cos(51 * x) + 11 * grain(x * 250, y * 250) + 15 * noise(x * 4, y * 3);
      return [k + 8, k, k - 4];
    }
    if (t === tSide) {
      const h = z - c.eye;
      const seam = Math.abs(y - 0.25);
      const k = 30 + 25 * noise(y * 6, h * 8) + 10 * grain(y * 500, h * 500);
      if (h > -0.24 && h < 0.16 && seam > 0.085 && y < c.window - 0.2) {
        // Tinted cabin glass and the edge of the occupied seat, no invented traffic.
        const rim = Math.min(h + 0.24, 0.16 - h, seam - 0.085, c.window - 0.2 - y);
        if (rim < 0.018) return [12, 18, 30];
        const sun = 18 * Math.cos(y * 16) + 80 * (h + 0.25);
        return [k + sun * 0.5, k + sun * 0.7 + 12, k + sun + 22];
      }
      if (seam < 0.037) return [22, 25, 35];
      if (h < -0.26 && h > -0.29) return [159, 174, 185];
      if (h < -0.34 && h > -0.4 && y > -0.31 && y < -0.05) return [161, 170, 177];
      return [k, k + 4, k + 10];
    }
    const edge = Math.min(c.aperture - Math.abs(x), z - c.sill, c.roof - z);
    if (edge > 0) {
      const v = 126 + 30 * Math.cos(6 * x) + 10 * grain(x * 15, z * 320);
      return [v, v + 11, v + 25];
    }
    if (edge > -0.03) return [19, 24, 33];
    const k = 40 + 8 * grain(x * 150, z * 250) + 16 * Math.cos(16 * x);
    return [k + 7, k + 2, k];
  }
  function ownSurface(q, m) {
    const { p, d } = q,
      c = m.car;
    if (q.body) {
      const t = (m.side * c.w * 0.46 - p.x) / d.x;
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
        // The exterior glass also reflects the surrounding road and sky.
        const normal = Optics.V(m.side * 0.993, 0, 0.118);
        const reflected = Optics.add(d, normal, -2 * Optics.dot(normal, d));
        const tint = 12 + 12 * noise(y * 9, rel * 9) + 8 * Math.cos(19 * y);
        if (reflected.z > 0) {
          const rgb = sky(reflected);
          return [rgb[0] * 0.44 + tint, rgb[1] * 0.5 + tint, rgb[2] * 0.6 + tint];
        }
        const dist = -z / reflected.z,
          xx = m.side * c.w * 0.46 + reflected.x * dist,
          yy = y + reflected.y * dist;
        const line = Math.abs(Math.abs(xx) - 1.8) < 0.07 && fract(yy / 3.4) < 0.48;
        const k = tint + 0.42 * pavement(xx, yy, dist) + (line ? 55 : 0);
        return [k * 0.75, k, k + 16];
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
    if (!m.side) return cabin(q, m);
    const gutter = Math.sin(190 * q.p.x + 114 * q.p.y) + Math.cos(150 * q.p.z);
    return [39 + 8 * gutter, 46 + 10 * gutter, 58 + 11 * gutter];
  }
  function cache(m) {
    if (screens[m.i]?.key === m.key) return screens[m.i];
    const width = m.side ? 288 : 464,
      // Fixed preview raster. The physical aperture controls the ray interval
      // independently in each axis, never the frame or page layout.
      height = m.side ? 185 : 131,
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
        if (!q.open) q.rgb = q.clipped ? [18, 23, 31] : ownSurface(q, m);
        else if (q.road === Infinity && q.rail === undefined) q.sky = sky(q.d);
        rays.push(q);
      }
    return (screens[m.i] = { key: m.key, rays, width, height });
  }
  // The visible lamp mask is built from actual reflected ray hits, including
  // partial clipping. Accumulate luminance moments separately for each source.
  function emitter() {
    return { power: 0, x: 0, y: 0, xx: 0, yy: 0 };
  }
  function deposit(light, x, y, L) {
    light.power += L;
    light.x += L * x;
    light.y += L * y;
    light.xx += L * x * x;
    light.yy += L * y * y;
  }
  // Illustrative display bloom. Approximate the footprint of each visible
  // aperture by its moments, then convolve with three normalized Gaussian
  // lobes in apparent angle. This leaves photometry and visibility unchanged.
  function bloom(data, width, height, m, light) {
    if (!light.power) return;
    const { power } = light,
      cx = light.x / power,
      cy = light.y / power;
    const vx = Math.max(0, light.xx / power - cx * cx),
      vy = Math.max(0, light.yy / power - cy * cy);
    const { p } = ray(m, ((cx + 0.5) / width - 0.5) * m.width, (0.5 - (cy + 0.5) / height) * m.height);
    const toEye = Optics.sub(m.eye, p),
      distance = Optics.len(toEye);
    const pixelsPerDegree = (basis, pitch) =>
      (distance * Math.PI) /
      180 /
      (pitch * Math.sqrt(Math.max(0.01, 1 - (Optics.dot(basis, toEye) / distance) ** 2)));
    const px = pixelsPerDegree(m.u, m.width / width),
      py = pixelsPerDegree(m.w, m.height / height);
    for (const [degrees, weight, green, blue] of [
      [1.85, 3.6, 0.78, 0.46],
      [0.72, 5.3, 0.86, 0.6],
      [0.205, 6.4, 0.95, 0.81],
    ]) {
      const sx = Math.sqrt(vx + (px * degrees) ** 2),
        sy = Math.sqrt(vy + (py * degrees) ** 2);
      const peak = (weight * power) / (10000 * 2 * Math.PI * sx * sy);
      const lo = Math.max(0, Math.floor(cx - 4 * sx)),
        hi = Math.min(width - 1, Math.ceil(cx + 4 * sx));
      const horizontal = new Float32Array(hi - lo + 1);
      for (let x = lo; x <= hi; x++) horizontal[x - lo] = Math.exp(-0.5 * ((x - cx) / sx) ** 2);
      for (let y = Math.max(0, Math.floor(cy - 4 * sy)); y <= Math.min(height - 1, cy + 4 * sy); y++) {
        const row = peak * Math.exp(-0.5 * ((y - cy) / sy) ** 2);
        if (row < 0.001) continue;
        for (let x = lo; x <= hi; x++) {
          const k = (x + y * width) * 4;
          const e = row * horizontal[x - lo];
          if (e < 0.001) continue;
          const alpha = 1 - Math.exp(-e);
          data[k] += (255 - data[k]) * alpha;
          data[k + 1] += (255 - data[k + 1]) * alpha * green;
          data[k + 2] += (255 - data[k + 2]) * alpha * blue;
        }
      }
    }
  }
  // A material-color display of the first hit. Only light measurements are in SI units.
  // Geometry sampling is independent of screen DPI and canvas size.
  function image(s, r, m, appearance = null) {
    const { width, height, rays } = cache(m),
      boxes = geometry(s),
      body = Optics.vehicles[s.following];
    const data = new Uint8ClampedArray(width * height * 4);
    const lights = [emitter(), emitter()];
    const scale = Math.sqrt((m.rho * m.tau) / 0.64);
    let count = 0;
    for (let i = 0; i < rays.length; i++) {
      const q = rays[i],
        k = 4 * i;
      data[k + 3] = 255;
      if (!q.open) {
        const rgb = q.rgb;
        data[k] = rgb[0] * scale;
        data[k + 1] = rgb[1] * scale;
        data[k + 2] = rgb[2] * scale;
        continue;
      }
      const { d } = q;
      let obj = hitCar(q, boxes, s);
      if (appearance && obj?.face !== 4) {
        const near = Math.max(0, (boxes[0][2] - q.p.y) / d.y);
        const far = (boxes[0][3] - q.p.y) / d.y;
        const l = q.p.x + d.x * near - s.offset,
          h = q.p.x + d.x * far - s.offset;
        if (far > 0 && Math.min(l, h) < body.span / 2 + 0.06 && Math.max(l, h) > -body.span / 2 - 0.06) {
          const pixel = appearance.sample(q, obj ? obj.depth : near);
          if (pixel >= 0) {
            count++;
            for (let channel = 0; channel < 3; channel++)
              data[k + channel] = appearance.pixels[pixel + channel] * scale;
            continue;
          }
        }
        // Empty areas of the rendered silhouette reveal the road behind it.
        obj = null;
      }
      let red = 0,
        green = 0,
        blue = 0;
      if (obj) {
        count++;
        const { face } = obj;
        // Normalize trim to local body proportions while lamp hits remain in metres.
        const x = (obj.x * 1.84) / body.w,
          y = (obj.y * 4.52) / body.l,
          z = (obj.z * 0.94) / body.hood;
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
            const L = (cd * m.rho * m.tau) / (lampW * lampH * d.y);
            deposit(lights[obj.lamp], i % width, Math.floor(i / width), L);
            const value = 255 * (1 - Math.exp(-Math.sqrt(L / 650)));
            data[k] = value;
            data[k + 1] = value * 0.995;
            data[k + 2] = value * 0.96;
            continue;
          }
        } else if (face === 2) {
          const pillar =
            Math.abs(obj.x) >
              body.w *
                0.5 *
                (0.92 -
                  ((0.92 - body.roofRatio) * (obj.z - body.hood)) / (body.roof - 0.035 - body.hood)) -
                0.045 || Math.abs(obj.y - body.l * 0.54) < 0.055;
          const sky = 15 + 62 * (z - 0.98) + 7 * Math.cos(6 * x);
          red = pillar ? 173 : sky;
          green = pillar ? 66 : sky + 10;
          blue = pillar ? 18 : sky + 22;
        } else if (
          face === 0 &&
          obj.y < 0.02 &&
          Math.abs(Math.abs(obj.x) - body.lampGap / 2) < 0.138 &&
          Math.abs(obj.z - s.height) < 0.064
        ) {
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
        const lit = q.rail > 0.68 || fract(q.fy / 3.4) < 0.035;
        const flange = Math.sin(q.rail * 55) * 13 + grain(q.fy * 27, q.rail * 40) * 9;
        red = (lit ? 172 : 48) + flange;
        green = (lit ? 166 : 58) + flange;
        blue = (lit ? 152 : 70) + flange;
      } else if (q.road < Infinity) {
        const x = Math.abs(q.x);
        const paint =
          Math.abs(x - 5.25) < 0.065 || (Math.abs(x - 1.8) < 0.065 && ((q.y % 3.4) + 3.4) % 3.4 < 1.6);
        const E = s.beam && q.y < r.lamps[0].y ? illuminance(r, q.x, q.y, 0, true) : null;
        const light = E && !E.missing ? E.total : 0;
        const y = Math.max(0, q.y);
        const f = paint
          ? 148 + 14 * grain(q.x * 30, y * 30)
          : x > 5.4
            ? 23 + 15 * noise(q.x, y)
            : pavement(q.x, q.y, q.road);
        const extra = 20 * Math.log1p(light);
        // Soft contact shadow under the following vehicle, in road coordinates.
        const edge = Math.max(
          Math.abs(q.x - s.offset) - body.w / 2,
          Math.abs(q.y - s.behind) - body.l / 2,
        );
        const shade = 0.34 + 0.66 * clamp((edge + 0.1) / 0.3, 0, 1);
        red = (f + extra) * shade;
        green = (f + 6 + extra * 0.88) * shade;
        blue = (f + 16 + extra * 0.63) * shade;
      } else {
        [red, green, blue] = q.sky;
      }
      data[k] = red * scale;
      data[k + 1] = green * scale;
      data[k + 2] = blue * scale;
    }
    for (const light of lights) bloom(data, width, height, m, light);
    return { data, width, height, visible: count > 0 || m.paths.some((p) => p.hit) };
  }
  return { image, section, illuminance, geometry, hitCar };
})(typeof module !== 'undefined' ? require('./model.js') : Optics);
if (typeof module !== 'undefined') module.exports = Trace;
