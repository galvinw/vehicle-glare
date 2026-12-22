const Render = (() => {
  const { glow, poly, gradient, cars } = Art,
    { rad, target, clamp } = Optics;
  const colors = ['#4fe0ce', '#69aaff', '#bc94ff'];
  let frame, grain;
  function random(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  function texture(c) {
    if (!grain) {
      grain = document.createElement('canvas');
      grain.width = grain.height = 250;
      const gc = grain.getContext('2d'),
        rand = random(15);
      for (let i = 0; i < 40000; i++) {
        gc.fillStyle = rand() > 0.5 ? '#ffffff0b' : '#00000025';
        gc.fillRect(rand() * 250, rand() * 250, 1, 1);
      }
    }
    return c.createPattern(grain, 'repeat');
  }
  function surface(canvas) {
    const { width: w, height: h } = canvas.getBoundingClientRect(),
      dpr = Math.min(3, devicePixelRatio || 1);
    const a = Math.round(w * dpr),
      b = Math.round(h * dpr);
    if (canvas.width !== a || canvas.height !== b) {
      canvas.width = a;
      canvas.height = b;
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  function label(c, text, x, y, color, size = 12, box) {
    c.save();
    c.translate(x, y);
    if (frame.vertical) c.rotate(Math.PI / 2);
    c.font = '560 ' + size + 'px Inter, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (box) {
      const ww = c.measureText(text).width + 18;
      c.fillStyle = box;
      c.beginPath();
      c.roundRect(-ww / 2, -11, ww, 22, 5);
      c.fill();
    }
    c.fillStyle = color;
    c.fillText(text, 0, 0.5);
    c.restore();
  }
  function paintRoad(c, w, h, u) {
    c.fillStyle = '#111519';
    c.fillRect(0, 0, w, h);
    const edge = 5.4 * u,
      mid = h / 2;
    for (let y = mid % 23; y < h; y += 23)
      for (let x = 10; x < w; x += 23) {
        c.fillStyle = '#8393a638';
        c.fillRect(x, y, 1.3, 1.3);
      }
    c.fillStyle = '#22282e';
    c.fillRect(0, mid - edge - 7, w, 2 * edge + 14);
    c.fillStyle = '#101215';
    c.fillRect(0, mid - edge - 4, w, 2 * edge + 8);
    c.fillStyle = gradient(c, mid - edge, mid + edge, ['#252a31', '#2a3038', '#272d34']);
    c.fillRect(0, mid - edge, w, 2 * edge);
    c.fillStyle = texture(c);
    c.fillRect(0, mid - edge, w, 2 * edge);
    for (let lane = -1; lane <= 1; lane++) {
      for (let t of [-0.8, 0.8]) {
        const y = mid + (lane * 3.6 + t) * u;
        c.fillStyle = gradient(c, y - 0.55 * u, y + 0.55 * u, ['#080d1200', '#080d122b', '#080d1200']);
        c.fillRect(0, y - 0.55 * u, w, 1.1 * u);
      }
    }
    for (let sign of [-1, 1]) {
      const y = mid + sign * edge;
      c.fillStyle = '#d4dbe298';
      c.fillRect(0, y - 1.4, w, 2.8);
      const yy = mid + sign * 1.8 * u;
      c.fillStyle = '#d8dce198';
      for (let x = (frame.cx % (3.4 * u)) - 3.4 * u; x < w; x += 3.4 * u)
        c.fillRect(x, yy - 1.5, 1.6 * u, 3);
    }
  }
  function road(canvas, s, r, fixed) {
    const surfaceInfo = surface(canvas),
      { c } = surfaceInfo;
    const vertical = window.innerWidth <= 640;
    let { w, h } = surfaceInfo;
    c.save();
    if (vertical) {
      c.translate(0, h);
      c.rotate(-Math.PI / 2);
      [w, h] = [h, w];
    }
    const u =
      fixed?.u ??
      Math.min(h / (vertical ? 11.9 : 14.3), w / (Math.max(10, s.behind) + (vertical ? 9 : 10.2)));
    const cx = fixed?.cx ?? w / 2 + (Math.max(9, s.behind) * u) / 2,
      cy = h / 2;
    frame = { u, cx, cy, w, h, vertical };
    const X = (y) => cx - y * u,
      Y = (x) => cy + x * u;
    const tx = X(s.behind),
      ty = Y(s.offset);
    paintRoad(c, w, h, u);
    const end = cx / u + 1;
    function wedge(m) {
      const point = (y, a) => [X(y), Y(m.o.x + (y - m.o.y) * Math.tan(a))];
      return [point(m.y, m.lo), point(end, m.lo), point(end, m.hi), point(m.y, m.hi)];
    }
    c.save();
    c.beginPath();
    c.rect(0, Y(-5.4), w, u * 10.8);
    c.clip();
    if (s.layers.blind) {
      c.save();
      c.beginPath();
      c.rect(0, Y(-5.4), X(-0.23), u * 10.8);
      c.clip();
      for (let m of r.views) {
        if (m.hi <= m.lo) continue;
        c.beginPath();
        c.rect(0, 0, w, h);
        wedge(m).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.clip('evenodd');
      }
      c.fillStyle = '#ff585823';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ff72724a';
      c.lineWidth = 1.1;
      c.beginPath();
      for (let x = -h; x < w; x += 10) {
        c.moveTo(x, 0);
        c.lineTo(x + h, h);
      }
      c.stroke();
      c.restore();
    }
    if (s.layers.coverage) {
      for (let m of r.views) {
        if (m.hi <= m.lo) continue;
        const [a, b, d, e] = wedge(m),
          color = colors[m.i],
          g = c.createLinearGradient(a[0], 0, 0, 0);
        g.addColorStop(0, color + '61');
        g.addColorStop(1, color + '26');
        poly(c, g, [a, b, d, e]);
        poly(c, color + 'ce', [a, b], 1.4);
        poly(c, color + 'ce', [d, e], 1.4);
      }
    }
    if (s.beam) {
      c.save();
      c.globalCompositeOperation = 'screen';
      r.lamps.forEach((l) => {
        c.save();
        // The plan-view beam stops at the opaque vehicle footprint. Reflected paths
        // are drawn separately to illustrate light entering through the windows.
        if (l.y > r.car.l / 2) {
          const bx = X(r.car.l / 2),
            lx = X(l.y),
            ly = Y(l.x);
          const top = Y(-r.car.w / 2),
            bottom = Y(r.car.w / 2);
          const ratio = (w - lx) / (bx - lx);
          c.beginPath();
          c.rect(0, 0, w, h);
          c.moveTo(bx, top);
          c.lineTo(w, ly + (top - ly) * ratio);
          c.lineTo(w, ly + (bottom - ly) * ratio);
          c.lineTo(bx, bottom);
          c.closePath();
          c.clip('evenodd');
        }
        c.translate(X(l.y), Y(l.x));
        c.rotate(s.aim * rad);
        const far = (s.beam === 2 ? 17 : 10) * u,
          spread = s.beam === 2 ? 0.18 : 0.24;
        for (let j = 1; j <= 15; j++) {
          const width = (spread * far * j) / 10;
          const g = c.createLinearGradient(0, 0, far, 0);
          g.addColorStop(0, s.beam === 2 ? '#fff3c92b' : '#ffdf9e21');
          g.addColorStop(0.48, '#ffde9a09');
          g.addColorStop(1, '#ffedbd00');
          poly(c, g, [
            [0, -0.105 * u],
            [far, -width],
            [far, width],
            [0, 0.105 * u],
          ]);
        }
        c.restore();
      });
      c.restore();
    }
    if (s.layers.blind) {
      for (let k of [-1, 1]) {
        const xx = 3.86 * k,
          yy = 1.42;
        if (
          !r.views.some((m) => Optics.sees(m, xx, yy) || Optics.sees(m, xx, yy + 1)) &&
          (Math.abs(s.offset - xx) > 1.4 || Math.abs(s.behind - yy) > 3.4) &&
          u > 16
        ) {
          label(c, 'Blind spot', X(yy), Y(xx), '#ffaaaa', vertical ? 10 : 12, '#431e23cf');
        }
      }
    }
    function car(x, y, kind, v) {
      const length = v.l * u,
        width = v.w * u;
      const image = cars[kind];
      c.save();
      c.translate(x, y);
      c.shadowColor = '#02060ad9';
      c.shadowOffsetY = 4;
      c.shadowBlur = u * 0.32;
      c.fillStyle = '#0a0d11';
      c.beginPath();
      c.roundRect(-length * 0.49, -width * 0.47, length * 0.98, width * 0.96, width * 0.23);
      c.fill();
      c.shadowColor = 'transparent';
      if (image.naturalWidth)
        c.drawImage(image, -length / 2, (-width * 116) / 184, length, (width * 232) / 184);
      for (let sign of [-1, 1]) {
        glow(c, -length * 0.47, sign * width * 0.35, 0.5 * u, '255,42,19', 0.53);
        if (kind === 'orange' && s.beam) {
          const lx = length / 2 - 0.07 * u,
            ly = sign * 0.69 * u;
          c.globalCompositeOperation = 'screen';
          glow(c, lx, ly, u * 0.85, '255,202,110', 0.84);
          glow(c, lx, ly, 0.34 * u, '255,252,216');
          c.fillStyle = '#ffffec';
          c.beginPath();
          c.ellipse(lx, ly, 0.07 * u, 0.14 * u, -sign * 0.6, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    }
    car(cx, cy, s.vehicle, r.car);
    car(tx, ty, 'orange', target);
    if (s.layers.paths) {
      for (const m of r.views) {
        m.rays.forEach((strength, i) => {
          if (strength <= 0) return;
          const l = r.lamps[i];
          c.save();
          c.shadowColor = '#ffb223';
          c.shadowBlur = 5;
          c.globalAlpha = 0.58 + Math.min(0.42, 2 * strength);
          poly(
            c,
            '#ffda83',
            [
              [X(l.y), Y(l.x)],
              [X(m.y), Y(m.x)],
              [X(m.eye.y), Y(m.eye.x)],
            ],
            1.65,
          );
          c.restore();
        });
      }
    }
    for (const m of r.views) {
      const x = X(m.y),
        y = Y(m.x);
      if (s.active === m.i) {
        c.beginPath();
        c.arc(x, y, 9, 0, Math.PI * 2);
        c.fillStyle = colors[m.i] + '4d';
        c.fill();
      }
      c.beginPath();
      c.arc(x, y, 4.5, 0, Math.PI * 2);
      c.fillStyle = colors[m.i];
      c.fill();
      c.strokeStyle = '#111923';
      c.lineWidth = 1.5;
      c.stroke();
    }
    if (s.layers.paths && r.score) {
      const eye = r.views[0].eye;
      c.beginPath();
      c.arc(X(eye.y), Y(eye.x), 3, 0, 2 * Math.PI);
      c.fillStyle = '#ffe08f';
      c.fill();
      c.strokeStyle = '#6c4a15';
      c.stroke();
    }
    c.restore();
    if (s.layers.distance && s.behind * u > 95) {
      let sign = s.offset > 1 ? -1 : 1;
      const gy = Y(sign * 1.43),
        color = '#e6edf7b3';
      poly(
        c,
        color,
        [
          [tx, gy - 5],
          [tx, gy + 5],
        ],
        1.2,
      );
      poly(
        c,
        color,
        [
          [cx, gy - 5],
          [cx, gy + 5],
        ],
        1.2,
      );
      c.setLineDash([3, 3]);
      poly(
        c,
        color,
        [
          [tx, gy],
          [cx, gy],
        ],
        1,
      );
      c.setLineDash([]);
      label(
        c,
        s.behind.toFixed(1) + ' m',
        (tx + cx) / 2,
        gy,
        '#f1f5fb',
        vertical ? 10 : 12,
        '#171c23ef',
      );
    }
    c.restore();
  }
  function position(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    let x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    if (frame.vertical) [x, y] = [frame.w - y, x];
    return {
      offset: (y - frame.cy) / frame.u,
      behind: (frame.cx - x) / frame.u,
      u: frame.u,
      cx: frame.cx,
    };
  }
  function preview(canvas, s, r, m) {
    const { c, w, h } = surface(canvas),
      rand = random(97 + m.i);
    const horizon = h * 0.33,
      f = w / (2 * Math.tan(m.half)),
      fy = Math.min(f, h * 4.45);
    const project = (x, y) => w / 2 + f * Math.tan(Math.atan2(x - m.o.x, y - m.o.y) - m.axis);

    c.fillStyle = gradient(c, 0, horizon, ['#17233e', '#465c80', '#9b9eb7', '#fcb982']);
    c.fillRect(0, 0, w, horizon + 1);
    for (let i = 0; i < 66; i++) {
      c.fillStyle = '#ffe6ce16';
      c.fillRect(w * rand(), rand() * horizon, (rand() * w) / 3, 0.7);
    }
    for (let i = 0; i < 2; i++) {
      const points = [[0, horizon]];
      for (let x = 0; x < w + 8; x += 6)
        points.push([
          x,
          horizon - h * (0.04 + rand() * 0.032 + Math.abs(Math.sin(0.02 * x + 1.7 * i)) * 0.12),
        ]);
      poly(c, i ? '#33394b' : '#535669', [...points, [w, horizon]]);
    }
    for (let x = -4; x < w;) {
      const bh = (rand() ** 3 * 0.23 + 0.02) * h,
        bw = rand() * 10 + 4;
      c.fillStyle = rand() > 0.5 ? '#202739' : '#181f2d';
      c.fillRect(x, horizon - bh, bw, bh + 1);
      for (let xx = 1; xx < bw - 1; xx += 2.7)
        for (let yy = 2; yy < bh; yy += 3)
          if (rand() > 0.55) {
            c.fillStyle = rand() > 0.45 ? '#f3c28aab' : '#abc9f990';
            c.fillRect(x + xx, horizon - yy, 1, 0.9);
          }
      x += bw - 0.2;
    }
    c.fillStyle = gradient(c, horizon, h, ['#3f4453', '#262d3b', '#151b26']);
    c.fillRect(0, horizon, w, h - horizon);
    c.fillStyle = texture(c);
    c.fillRect(0, horizon, w, h - horizon);
    function ground(x, y, z = 0) {
      const a = x - m.o.x,
        b = y - m.o.y,
        cos = Math.cos(m.axis),
        sin = Math.sin(m.axis);
      const depth = Math.max(0.01, b * cos + a * sin);
      return [w / 2 + (f * (a * cos - b * sin)) / depth, horizon + ((m.z - z) * fy) / depth];
    }
    for (const k of [-1, 1]) {
      const shoulder = k * 5.4;
      const outside = k === 1 ? w : 0;
      const line = ground(shoulder, 2);
      const vanish = ground(shoulder, 2000);
      const base = vanish[0] + ((line[0] - vanish[0]) * (h - horizon)) / (line[1] - vanish[1]);
      poly(c, '#1b2130', [vanish, [base, h], [outside, h], [outside, horizon]]);
      for (let y = 170; y > 1; y -= 5.2) {
        poly(c, '#c4cad2', [
          ground(k * 1.74, y),
          ground(k * 1.86, y),
          ground(k * 1.86, y + 2.6),
          ground(k * 1.74, y + 2.6),
        ]);
        poly(c, '#515969', [
          ground(shoulder, y, 0.5),
          ground(shoulder, y),
          ground(shoulder + k * 0.13, y),
          ground(shoulder + k * 0.13, y, 0.5),
        ]);
      }
      for (let [z1, z2, color] of [
        [0.32, 0.57, '#5b6272'],
        [0.57, 0.62, '#c1b4a5'],
        [0.26, 0.32, '#131925'],
      ])
        poly(c, color, [
          ground(shoulder, 2, z1),
          ground(shoulder, 2, z2),
          ground(shoulder, 2000, z2),
          ground(shoulder, 2000, z1),
        ]);
      poly(c, '#e9d6ab', [
        ground(k * 5.02, 2),
        ground(k * 5.14, 2),
        ground(k * 5.14, 2000),
        ground(k * 5.02, 2000),
      ]);
      for (let y = 260; y > 5; y -= 18) {
        const [x1, y1] = ground(k * 6.4, y),
          [x2, y2] = ground(k * 6.4, y, 4.8),
          [x3, y3] = ground(k * 5.2, y, 5.2);
        poly(
          c,
          '#171821',
          [
            [x1, y1],
            [x2, y2],
            [x3, y3],
          ],
          Math.max(0.6, (f * 0.08) / y),
        );
        glow(c, x3, y3, Math.min(20, 300 / y), '255,182,90', 0.95);
        c.fillStyle = '#fff7d9';
        c.fillRect(x3 - 1, y3 - 1, 3, 1.5);
      }
    }
    // A perspective sketch of the visible face and flank, clipped to the same horizontal rays.
    if (m.visible) {
      const x = s.offset,
        front = s.behind - target.l / 2,
        back = front + target.l;
      const d = Math.max(front, m.y + 0.01),
        l = project(x - 0.92, d),
        right = project(x + 0.92, d);
      const side = x < m.o.x ? 1 : -1;
      const near = x + side * 0.92;
      const ch = (1.48 * fy) / (d - m.o.y),
        bottom = horizon + Math.min((m.z * fy) / (d - m.o.y), h * 0.4 + ch * 0.39);
      if (Math.abs(x - m.o.x) > 0.92) {
        const p = (y, z) => [
          project(near, y),
          horizon + ((bottom - horizon - (z * ch) / 1.48) * (d - m.o.y)) / (y - m.o.y),
        ];
        const nose = side > 0 ? right : l,
          roof = nose - side * (right - l) * 0.23;
        const top = bottom - ch;
        poly(c, '#a73f13', [
          p(d, 0.14),
          p(d, 0.69),
          [roof, top + 0.03 * ch],
          p(back - 0.87, 1.38),
          p(back, 0.85),
          p(back, 0.17),
        ]);
        poly(c, '#cb5319', [[roof, top + 0.03 * ch], p(back - 0.87, 1.38), p(back, 0.85), p(d, 0.69)]);
        poly(c, '#131c2b', [
          [roof + side * 4, top + 0.08 * ch],
          p(back - 0.96, 1.3),
          p(back - 0.45, 0.89),
          p(d + 0.12, 0.85),
        ]);
        poly(c, '#301f1a', [p(d + 1.5, 0.84), p(d + 1.35, 1.3)], 2);
        poly(c, '#ff975b', [p(d, 0.75), p(back, 0.8)], 1);
        poly(c, '#602408', [p(d, 0.16), p(back, 0.18)], 2);
        for (let y of [d + 0.65, back - 0.78]) {
          const [xx, yy] = p(y, 0.29),
            rh = (0.3 * fy) / (y - m.o.y);
          const rw = Math.max(1, Math.abs(p(y + 0.31, 0.29)[0] - xx));
          for (const [scale, color] of [
            [1, '#0f121b'],
            [0.6, '#6e7380'],
            [0.38, '#272c38'],
          ]) {
            c.fillStyle = color;
            c.beginPath();
            c.ellipse(xx, yy, rw * scale, rh * scale, 0.05 * side, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      if (front > m.y) {
        c.save();
        c.translate(l, bottom - ch);
        c.scale((right - l) / 200, ch / 140);
        function shape(path, fill) {
          c.fillStyle = fill;
          c.fill(new Path2D(path));
        }
        c.fillStyle = '#06090f';
        c.fillRect(9, 92, 29, 48);
        c.fillRect(162, 92, 29, 48);
        shape('M1 49L32 54H168L199 49V59L177 65H23L1 59Z', '#e46224');
        shape(
          'M4 123L2 78L14 59L32 14Q37 1 65 1H135Q163 1 168 14L186 59L198 78L196 123L175 132H25Z',
          gradient(c, 0, 125, ['#ffa45f', '#de591d', '#ff8830', '#ac350b', '#521e0e']),
        );
        shape(
          'M20 55L37 14Q42 7 64 7H136Q158 7 163 14L180 55Q100 46 20 55Z',
          gradient(c, 7, 55, ['#121921', '#394458', '#10141c']),
        );
        shape('M8 74Q100 59 192 74L173 57Q100 50 27 57Z', '#f78139');
        shape(
          'M9 76L191 76L149 91H51ZM38 117L56 95H144L162 117ZM7 96H33L28 114H8ZM193 96H167L172 114H192Z',
          '#0e141d',
        );
        shape('M9 123Q100 129 191 123L180 133H20Z', '#0c1018');
        c.fillStyle = '#93979c';
        c.fillRect(82, 100, 36, 11);
        for (let k of [-1, 1]) {
          c.save();
          c.translate(100, 0);
          c.scale(k, 1);
          shape(
            'M37 77L91 73L85 85L52 86Z',
            s.beam ? (m.rays[k < 0 ? 0 : 1] ? '#fff7d2' : '#b0b3b7') : '#667283',
          );
          shape('M46 89L81 88L67 91Z', '#ffb068');
          c.restore();
        }
        c.restore();
        if (s.beam) {
          r.lamps.forEach((lamp, i) => {
            const x = project(lamp.x, lamp.y),
              y = bottom - ch * 0.43;
            if (!m.rays[i]) return;
            const energy = m.rays[i],
              power = Math.min(1, Math.sqrt(energy) * 2.15);
            c.save();
            c.globalCompositeOperation = 'screen';
            glow(c, x, y, h * (0.18 + power * 0.95), '255,182,78', 0.55 + power * 0.45);
            glow(c, x, y, h * (0.08 + power * 0.48), '255,246,199', 0.96);
            c.translate(x, y);
            c.scale(1, 0.035);
            glow(c, 0, 0, h * (0.28 + power * 0.85), '255,235,164', 0.86);
            c.restore();
          });
        }
      }
    }
    // A cropped window or the body edge can hide part of the nominal mirror.
    const x0 = clamp(w / 2 + f * Math.tan(m.lo - m.axis), 0, w),
      x1 = clamp(w / 2 + f * Math.tan(m.hi - m.axis), 0, w);
    c.fillStyle = '#242933';
    c.fillRect(0, 0, x0, h);
    c.fillRect(x1, 0, w - x1, h);
    const shade = c.createRadialGradient(w / 2, h / 2, h * 0.23, w / 2, h / 2, w * 0.61);
    shade.addColorStop(0, '#00000000');
    shade.addColorStop(1, '#03081296');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    if (m.dim) {
      c.fillStyle = '#02161ab5';
      c.fillRect(0, 0, w, h);
    }
  }
  function bounds(s) {
    const { cx, cy, u, vertical, w } = frame;
    const x = cx - s.behind * u,
      y = cy + s.offset * u;
    return vertical
      ? [y, w - x, Math.max(u * 2.3, 44), u * 4.7]
      : [x, y, u * 4.7, Math.max(u * 2.3, 44)];
  }
  return { road, preview, position, bounds };
})();
