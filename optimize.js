// Search the three swivel / tilt pairs. Only the optional dimming search can change reflectance.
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
        flux: O.reflectedFlux(m, lamps) ?? Infinity,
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
        flux: a.flux + b.flux + c.flux,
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
    function viable(pool, includeFlux = false) {
      const keep = [];
      const list = Array.from(pool.values()).sort((a, b) => a.cost - b.cost || a.change - b.change);
      for (const c of list) {
        if (
          !keep.some(
            (other) =>
              (!includeFlux || other.flux <= c.flux) &&
              covers(other.lanes, c.lanes) &&
              covers(other.rear, c.rear),
          )
        )
          keep.push(c);
      }
      return keep;
    }
    // Compare the surviving triplets jointly, including trades that require
    // two or three simultaneous moves.
    function combine() {
      const [left, middle, right] = cache.map((pool) => viable(pool));
      for (const a of left) for (const b of middle) for (const c of right) record([a, b, c]);
    }
    combine();
    for (const step of [0.5, 0.2, 0.1]) {
      sweep(wide, 'seen', step);
      sweep(back, 'rear', step);
      sweep(low(95) || back, 95, step);
    }
    combine();
    const baseline = O.totalFlux(s);
    const refined = new Map();
    function checkFlux(angles) {
      const key = JSON.stringify(angles);
      if (!refined.has(key)) refined.set(key, O.totalFlux(apply(s, { angles })));
      return refined.get(key);
    }
    // Minimize the mean fraction of the two starting readings, in their
    // own units. A starting zero must stay zero. No outgoing ray is targeted.
    function prevent(allowDim) {
      const best = [];
      if (
        baseline === null ||
        !Number.isFinite(current.flux) ||
        !Number.isFinite(current.cost) ||
        !back.rear
      )
        return best;
      const minimumRear = Math.ceil((back.rear * retention[0]) / 100);
      const [left, middle, right] = cache.map((pool, i) => {
        const m = s.mirrors[i];
        const options = [];
        for (const c of pool.values()) {
          if (!Number.isFinite(c.flux) || !Number.isFinite(c.cost)) continue;
          const dim = allowDim && !m.dim && m.night < m.reflectance && (c.flux > 0 || c.cost > 0);
          const f = dim ? m.night / m.reflectance : 1;
          // Dimming reduces both readings linearly without changing geometry.
          const choice = { ...c, cost: c.cost * f, flux: c.flux * f, dim: dim || m.dim };
          if (choice.cost <= current.cost && choice.flux <= current.flux) options.push(choice);
        }
        return viable(options, true);
      });
      for (const a of left)
        for (const b of middle)
          for (const c of right) {
            const cost = a.cost + b.cost + c.cost,
              flux = a.flux + b.flux + c.flux;
            if (cost > current.cost || flux > current.flux) continue;
            const covered = count(a.rear, b.rear, c.rear);
            if (covered < minimumRear) continue;
            const seen = count(a.lanes, b.lanes, c.lanes);
            if (seen < minimumSeen) continue;
            const score =
              ((current.cost ? cost / current.cost : 0) + (current.flux ? flux / current.flux : 0)) / 2;
            const row = {
              parts: [a, b, c],
              cost,
              flux,
              score,
              rear: covered,
              seen,
              change: a.change + b.change + c.change,
            };
            const old = best[covered];
            if (!old || score < old.score || (score === old.score && lower(row, old)))
              best[covered] = row;
          }
      return best;
    }
    function prevention(allowDim) {
      const best = prevent(allowDim);
      const ordered = best
        .filter(Boolean)
        .sort(
          (a, b) =>
            a.score - b.score ||
            a.cost - b.cost ||
            b.rear - a.rear ||
            b.seen - a.seen ||
            a.change - b.change,
        );
      return Object.fromEntries(
        retention.map((goal) => {
          for (const row of ordered) {
            if (row.rear < Math.ceil((back.rear * goal) / 100)) continue;
            const proposal = summary(row);
            // Confirm on a denser grid. Never claim an improvement from
            // unresolved angles or a coarse-grid reversal.
            if (proposal.flux !== null && proposal.flux <= baseline) return [goal, proposal];
          }
          return [goal, null];
        }),
      );
    }
    function summary(row) {
      if (!row) return null;
      const angles = row.parts.map(({ angle, tilt, dim }) =>
        dim === undefined ? { angle, tilt } : { angle, tilt, dim },
      );
      return {
        angles,
        flux: row === current ? baseline : checkFlux(angles),
        missed: lanes.length - row.seen,
        rear: row.rear,
        lux: Number.isFinite(row.cost) ? row.cost : null,
      };
    }
    return {
      current: summary(current),
      prevent: prevention(false),
      dimmed: prevention(true),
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
