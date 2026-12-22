// Search all three swivel / tilt pairs with fixed eyes, glass and lamp settings.
const Optimizer = ((O, F) => {
  const retention = [75, 85, 90, 95, 100];
  function targets(s) {
    const lanes = [],
      rear = [];
    for (const side of [-1, 0, 1]) {
      for (let y = side ? 0.5 : 3.5; y < 25; y++)
        for (let j = -2; j <= 2; j++) lanes.push(O.V(side * 3.6 + j * 0.6, y, s.slice));
    }
    for (const z of [0.75, 1.1, 1.4])
      for (let y = 4; y <= 25; y++) for (let j = -2; j <= 2; j++) rear.push(O.V(j * 0.6, y, z));
    return { lanes, rear };
  }
  // Bitsets count a target only once even when two mirrors see it.
  function mask(m, points) {
    const bits = new Uint32Array(Math.ceil(points.length / 32));
    for (let j = 0; j < points.length; j++) if (O.specular(m, points[j])) bits[j >>> 5] |= 1 << (j & 31);
    return bits;
  }
  function count(a, b, c) {
    let n = 0;
    for (let k = 0; k < a.length; k++) {
      let w = a[k] | b[k] | c[k];
      w -= (w >>> 1) & 0x55555555;
      w = (w & 0x33333333) + ((w >>> 2) & 0x33333333);
      n += (((w + (w >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
    }
    return n;
  }
  function solve(s, progress = () => {}) {
    const p = structuredClone(s),
      lamps = O.emitters(s),
      { lanes, rear } = targets(s);
    const cache = [new Map(), new Map(), new Map()];
    function candidate(i, angle, tilt) {
      angle = O.clamp(Math.round(angle * 10) / 10, -25, 25);
      tilt = O.clamp(Math.round(tilt * 10) / 10, -15, 15);
      const key = angle + '/' + tilt;
      if (cache[i].has(key)) return cache[i].get(key);
      const prev = s.mirrors[i];
      p.mirrors[i] = { ...prev, angle, tilt };
      const m = O.mirror(p, i);
      const c = {
        angle,
        tilt,
        lanes: mask(m, lanes),
        rear: mask(m, rear),
        change: Math.abs(angle - prev.angle) + Math.abs(tilt - prev.tilt),
        cost: O.exposure(m, lamps) ?? Infinity,
      };
      cache[i].set(key, c);
      return c;
    }
    // Keep the lowest known exposure at every achieved rear-coverage count.
    const frontier = [];
    let wide,
      back,
      minimumSeen = 0;
    function better(a, b, first, second) {
      if (!b) return true;
      if (a[first] !== b[first]) return a[first] > b[first];
      if (a[second] !== b[second]) return a[second] > b[second];
      if (a.cost !== b.cost) return a.cost < b.cost;
      return a.change < b.change;
    }
    function lower(a, b) {
      if (!b || a.cost !== b.cost) return !b || a.cost < b.cost;
      return better(a, b, 'rear', 'seen');
    }
    function record(parts) {
      const [a, b, c] = parts;
      const row = {
        parts,
        seen: count(a.lanes, b.lanes, c.lanes),
        rear: count(a.rear, b.rear, c.rear),
        cost: a.cost + b.cost + c.cost,
        change: a.change + b.change + c.change,
      };
      if (better(row, wide, 'seen', 'rear')) wide = row;
      if (better(row, back, 'rear', 'seen')) back = row;
      if (row.seen >= minimumSeen && Number.isFinite(row.cost) && lower(row, frontier[row.rear]))
        frontier[row.rear] = row;
      return row;
    }
    function low(percent) {
      let result;
      if (!back.rear) return null;
      for (let k = Math.ceil((back.rear * percent) / 100); k <= back.rear; k++)
        if (frontier[k] && lower(frontier[k], result)) result = frontier[k];
      return result;
    }
    const current = record(s.mirrors.map((m, i) => candidate(i, m.angle, m.tilt)));
    minimumSeen = current.seen;
    const aligned = record(
      s.mirrors.map((_, i) => {
        const m = F.align(s, i);
        return candidate(i, m.angle, m.tilt);
      }),
    );
    progress(3);
    for (let i = 0; i < 3; i++) {
      for (let a = -25; a <= 25; a += 2.5) for (let t = -15; t <= 15; t += 3) candidate(i, a, t);
      progress(20 + 20 * i);
    }
    // Coordinate sweeps from different seeds compare full three-mirror unions.
    function sweep(seed, goal, fine = 0) {
      let row = seed;
      const limit = typeof goal === 'number' ? Math.ceil((back.rear * goal) / 100) : null;
      for (const i of [1, 0, 2]) {
        const center = row.parts[i];
        const visit = (choice) => {
          const parts = row.parts.slice();
          parts[i] = choice;
          const trial = record(parts);
          if (limit !== null) {
            if (
              trial.rear >= limit &&
              trial.seen >= minimumSeen &&
              (row.seen < minimumSeen || row.rear < limit || lower(trial, row))
            )
              row = trial;
          } else if (better(trial, row, goal, goal === 'seen' ? 'rear' : 'seen')) row = trial;
        };
        if (!fine) cache[i].forEach(visit);
        else
          for (const u of [-fine, 0, fine])
            for (const v of [-fine, 0, fine]) {
              if (u || v) visit(candidate(i, center.angle + u, center.tilt + v));
            }
      }
      return row;
    }
    for (const goal of ['seen', 'rear']) {
      for (const seed of [current, aligned]) sweep(sweep(seed, goal), goal);
    }
    for (const step of [1.2, 0.6, 0.3, 0.1]) {
      sweep(wide, 'seen', step);
      sweep(back, 'rear', step);
    }
    progress(78);
    for (const goal of retention) {
      const seed = low(goal) || back;
      let row = sweep(seed, goal);
      for (const step of [1.2, 0.6, 0.3, 0.1]) row = sweep(row, goal, step);
    }
    progress(94);
    // Give discoveries from all objectives a final chance to improve one another.
    sweep(wide, 'seen');
    sweep(back, 'rear');
    for (const goal of retention) sweep(low(goal) || back, goal);
    // A placement can be discarded only if another placement of the same
    // mirror covers every one of its points at no higher cost or tie-break.
    function covers(a, b) {
      for (let k = 0; k < a.length; k++) if ((b[k] & ~a[k]) !== 0) return false;
      return true;
    }
    function viable(pool) {
      const keep = [];
      const list = Array.from(pool.values()).sort((a, b) => a.cost - b.cost || a.change - b.change);
      for (const c of list) {
        if (!keep.some((other) => covers(other.lanes, c.lanes) && covers(other.rear, c.rear)))
          keep.push(c);
      }
      return keep;
    }
    // Compare the surviving triplets jointly, including trades that require
    // two or three simultaneous moves.
    function combine() {
      const [left, middle, right] = cache.map(viable);
      for (const a of left) for (const b of middle) for (const c of right) record([a, b, c]);
    }
    combine();
    for (const step of [0.5, 0.2, 0.1]) {
      sweep(wide, 'seen', step);
      sweep(back, 'rear', step);
      sweep(low(95) || back, 95, step);
    }
    combine();
    function summary(row) {
      if (!row) return null;
      return {
        angles: row.parts.map(({ angle, tilt }) => ({ angle, tilt })),
        missed: lanes.length - row.seen,
        rear: row.rear,
        lux: Number.isFinite(row.cost) ? row.cost : null,
      };
    }
    return {
      current: summary(current),
      wide: summary(wide),
      back: summary(back),
      low: Object.fromEntries(retention.map((goal) => [goal, summary(low(goal))])),
      laneTotal: lanes.length,
      rearTotal: rear.length,
      positions: cache.reduce((n, m) => n + m.size, 0),
    };
  }
  function apply(s, row) {
    return { ...s, mirrors: s.mirrors.map((m, i) => ({ ...m, ...row.angles[i] })) };
  }
  return { targets, solve, apply, retention };
})(
  typeof module !== 'undefined' ? require('./model.js') : Optics,
  typeof module !== 'undefined' ? require('./fit.js') : Fit,
);
if (typeof module !== 'undefined') module.exports = Optimizer;
