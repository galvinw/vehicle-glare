const Render = (() => {
  const { glow, poly, gradient, cars } = Art,
    { rad, clamp } = Optics;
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
    const sections = r.views.map((m) => Trace.section(m, s.slice, Math.ceil(end)));
    function makeSection(band) {
      c.beginPath();
      for (const { lo, y } of band) c.lineTo(X(y), Y(lo));
      for (let j = band.length - 1; j >= 0; j--) c.lineTo(X(band[j].y), Y(band[j].hi));
      c.closePath();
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
      for (const bands of sections)
        for (const band of bands) {
          makeSection(band);
          c.rect(0, 0, w, h);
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
    if (s.layers.coverage)
      sections.forEach((bands, i) => {
        for (const band of bands) {
          makeSection(band);
          c.fillStyle = colors[i] + '38';
          c.fill();
          c.strokeStyle = colors[i] + 'cb';
          c.lineWidth = 1.4;
          c.stroke();
        }
      });
    if (s.beam && s.layers.light) {
      // Vertical test plane at the chosen height. Color is log-scaled only for display.
      const map = document.createElement('canvas'),
        a = (map.width = Math.ceil(w / 3)),
        b = (map.height = Math.ceil((10.8 * u) / 3));
      const ctx = map.getContext('2d'),
        im = ctx.createImageData(a, b);
      for (let i = 0; i < a; i++)
        for (let j = 0; j < b; j++) {
          const x = ((j + 0.5) / b) * 10.8 - 5.4,
            y = (cx - ((i + 0.5) / a) * w) / u;
          if (y >= r.lamps[0].y) continue;
          const { total, missing } = Trace.illuminance(r, x, y, s.slice, false);
          const k = 4 * (j * a + i);
          if (missing) {
            if (i % 4 === 0 && j % 4 === 0) {
              im.data[k] = 219;
              im.data[k + 1] = 168;
              im.data[k + 2] = 247;
              im.data[k + 3] = 78;
            }
          } else if (total > 0) {
            im.data[k] = 255;
            im.data[k + 1] = 199;
            im.data[k + 2] = 89;
            im.data[k + 3] = Math.min(220, Math.log1p(total) * 29);
          }
        }
      ctx.putImageData(im, 0, 0);
      c.globalCompositeOperation = 'screen';
      c.drawImage(map, 0, Y(-5.4), w, 10.8 * u);
      c.globalCompositeOperation = 'source-over';
    }
    if (s.layers.blind)
      for (const k of [-1, 1]) {
        const xx = 3.86 * k,
          yy = 1.42;
        if (
          !r.views.some((m) => Optics.sees(m, xx, yy, s.slice) || Optics.sees(m, xx, yy + 1, s.slice)) &&
          (Math.abs(s.offset - xx) > 1.4 || Math.abs(s.behind - yy) > 3.4) &&
          u > 16
        )
          label(c, 'Blind spot', X(yy), Y(xx), '#ffaaaa', vertical ? 10 : 12, '#431e23cf');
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
        if (kind.startsWith('orange') && s.beam) {
          const lx = length / 2,
            ly = ((sign * v.lampGap) / 2) * u;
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
    car(tx, ty, 'orange' + s.following, r.following);
    if (s.layers.paths) {
      for (const m of r.views) {
        if (!s.beam) continue;
        for (const { hit, lux } of m.paths) {
          if (!hit) continue;
          c.save();
          if (lux === null) c.setLineDash([5, 4]);
          poly(
            c,
            lux === null ? '#e8b7ff' : '#ffda83',
            [
              [X(hit.source.y), Y(hit.source.x)],
              [X(hit.p.y), Y(hit.p.x)],
              [X(m.eye.y), Y(m.eye.x)],
            ],
            1.65,
          );
          c.restore();
        }
      }
    }
    for (const m of r.views) {
      const x = X(m.y),
        y = Y(m.x);
      if (m.reflection) {
        const flux = m.recordEye ? m.reflection.lux : m.reflection.flux;
        if (flux === null) glow(c, x, y, 15, '211,149,255', 0.85);
        else if (flux > 0)
          glow(c, x, y, 10 + 16 * Math.min(1, Math.log1p(flux * 80) / 5), '255,185,65', 0.95);
      }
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
    if (s.layers.paths) {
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
    const { width, height, data, visible } = Trace.image(s, r, m, BodyReflection.view(s, r, m));
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
    return visible;
  }
  function bounds(s) {
    const { cx, cy, u, vertical, w } = frame;
    const v = Optics.vehicles[s.following];
    const x = cx - s.behind * u,
      y = cy + s.offset * u;
    return vertical
      ? [y, w - x, Math.max(u * v.span, 44), u * v.l]
      : [x, y, u * v.l, Math.max(u * v.span, 44)];
  }
  return { road, preview, position, bounds };
})();
