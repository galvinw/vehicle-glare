'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const icons = {
  cube: 'M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
  focus: 'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 1 0 0 18M9.5 9a2.6 2.6 0 1 1 3.6 2.4Q12 12 12 13.5M12 16h.01',
  undo: 'M3 5v6h6M3.5 11a8.5 8.5 0 1 1 1.7 6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4.3 4.3l2 2m11.4 11.4 2 2M4.3 19.7l2-2M17.7 6.3l2-2',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M2 12h20M16 6l6 6-6 6',
  move: 'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
  car: 'M3 11l3-6h12l3 6v8h-3v-2H6v2H3zM3 11h18M6 14h2m8 0h2',
  mirror: 'M3 7Q3 5 5 5H15Q18 5 19 8L22 15Q22 17 20 17H9Q3 17 3 11ZM14 17l3 3h5M7 11l2-2m2 3 3-3',
  beam: 'M12 4Q21 4 22 12Q21 20 12 20Q8 12 12 4ZM2 6h5M1 10h6m-6 4h6m-5 4h5',
  low: 'M12 4Q21 4 22 12Q21 20 12 20Q8 12 12 4ZM2 9l5-3m-6 7 6-3m-6 7 6-3m-5 7 5-3',
};
$$('i').forEach((el) => {
  const name = el.dataset.icon,
    size = name === 'sun' ? 24 : el.closest('h2') ? 20 : 17;
  el.innerHTML = `<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`;
});
let s = Optics.defaults(),
  pending = false;
const road = $('#scene'),
  names = ['Left', 'Rearview', 'Right'];
const selected = () => s.mirrors[s.active];
const localSettings = ['glassWidth', 'glassHeight', 'radius', 'angle', 'tilt', 'reflectance', 'night'];
function decimal(v) {
  return v === null ? 'Unknown' : v === 0 ? '0' : Number(v.toPrecision(3)).toString();
}
function lx(v) {
  return v === null ? 'Unknown' : decimal(v) + ' lx';
}
function vehicleInfo(role, car, views) {
  const box = $('#' + role + 'Specs'),
    own = role === 'vehicle';
  const key = [s[role], own ? s.eyeHeight : s.height, own ? s.eyeX : 0].join('/');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.querySelector('summary span').textContent = car.name + ' · Specs';
  const link = (url, title) => `<a href="${url}" target="_blank" rel="noopener">${title} ↗</a>`;
  const measure = (n) => n.toFixed(3) + ' m';
  const rows = (entries) =>
    '<dl>' + entries.map(([k, n]) => `<dt>${k}</dt><dd>${measure(n)}</dd>`).join('') + '</dl>';
  const data = own
    ? [
        ['Side mirror height', car.sideHeight],
        ['Interior mirror height', car.insideHeight],
        ['Side mirrors ahead of eye', car.sideAhead],
        ['Default eye height', car.eye],
      ]
    : [['Default lamp height', car.lampHeight]];
  const calculated = own
    ? [
        ['Between side glass centers', car.pivotX * 2],
        ['Interior mirror ahead of eye', car.l * car.insideFraction - 0.23],
        ...views.map((m, i) => [
          'Eye to ' + ['left', 'center', 'right'][i] + ' mirror',
          Optics.len(Optics.sub(m.eye, m.center)),
        ]),
      ]
    : [
        ['Lamp spacing', car.lampGap],
        ['Current lamp height', s.height],
      ];
  const report03 = link(
    'https://deepblue.lib.umich.edu/bitstream/handle/2027.42/55185/UMTRI-2003-18.pdf#page=23',
    'UMTRI 2003, tables 3–4',
  );
  const report05 = link(
    'https://deepblue.lib.umich.edu/bitstream/handle/2027.42/57449/99205.pdf?sequence=1#page=17',
    'UMTRI 2005, table 11',
  );
  box.querySelector('div').innerHTML = `<b>Reference dimensions</b>${rows([
    ['Length', car.l],
    ['Body width', car.w],
    ['Height', car.roof],
    ['Width including mirrors', car.span],
  ])}
 ${link(car.source, s[role] === 'Sedan' ? 'Tesla owner’s manual' : s[role] === 'Pickup' ? 'Ford preproduction estimates' : 'Ford specifications')}
 <b>${s[role] === 'Sedan' ? 'Passenger car' : 'Light truck'} averages</b>${rows(data)}
 ${own ? report03 + '<br>' : ''}${report05}
 <b>Simulation estimates</b>${rows(calculated)}
 <p>${own ? 'Each side pivot sits halfway between the body edge and mirror tip. The interior mount is estimated to fit the windshield. Eye distances run to the glass centers and update with your seat position.' : 'Lamp spacing is 75% of body width, rounded to a centimeter. All presets use the same sample beam. Changing vehicle resets lamp height.'}</p>
 <p>The class averages and modeled positions are approximate. Use measurements from your vehicle when available.</p>`;
}
function reflectionLayer(r) {
  const panel = $('#reflectionKey');
  const eye = s.layers.eyeLight;
  panel.hidden = $('#reflectionMode').hidden = !s.layers.reflections;
  $$('[data-measure]').forEach((btn) =>
    btn.setAttribute('aria-pressed', btn.dataset.measure === (eye ? 'eye' : 'glass')),
  );
  $('#reflectionKey strong span').textContent = eye ? '· at your eye' : '· all directions';
  if (panel.hidden) return;
  $$('#reflectionKey div').forEach((el, i) => {
    const m = r.views[i],
      canvas = el.querySelector('canvas');
    const map = (m.reflection = eye ? Optics.eyeMap(m) : Optics.reflectionMap(m, r.lamps));
    map.canvas = canvas;
    const { width, height, cells, flux } = map;
    el.querySelector('b').textContent = eye
      ? lx(m.lux)
      : flux === null
        ? 'Unknown'
        : flux > 0 && flux < 0.001
          ? '<0.001 lm'
          : flux.toFixed(3) + ' lm';
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d'),
      frame = ctx.createImageData(width, height);
    for (const [j, v] of cells.entries()) {
      const t = Math.min(1, Math.log1p((eye ? 4000 : 4) * v) / Math.log1p(400));
      frame.data.set(
        Number.isNaN(v) ? [193, 129, 245, 255] : [Math.min(255, 485 * t), 255 * t, 230 * t ** 3, 255],
        4 * j,
      );
    }
    ctx.putImageData(frame, 0, 0);
  });
}

// A parallel test beam in the horizontal cross section of the selected
// glass. Exaggerate the surface depth for readability only. The reflected
// slopes are computed from the local normals in an isolated optical frame.
function showCurve(m, lamps) {
  const flat = !Number.isFinite(m.radius),
    concave = m.radius < 0;
  const panel = $('#curvature');
  panel.hidden = flat && !m.side;
  if (panel.hidden) return;
  const plane = flat ? m : { ...m, radius: Infinity, origin: null };
  $('#flatLux').textContent = lx(flat ? m.lux : Optics.exposure(plane, lamps));
  $('#curveLux').textContent = lx(m.lux);
  $('#concaveNote').hidden = !concave;
  const scale = Fit.scale(m);
  $('#glassScale').textContent = (scale > 100 ? '>100' : scale.toFixed(2)) + '× distant scale';
  $('#bend').textContent = flat ? 'Parallel rays' : concave ? 'Converging' : 'Diverging';
  const point = (u) => {
    const { n, p } = Optics.surface(m, (u * m.width) / 2, 0);
    const du = Optics.dot(Optics.sub(p, m.center), m.n);
    const slope = Optics.dot(n, m.u),
      c = Optics.dot(n, m.n);
    return { x: 80 - 680 * du, y: 27 - 21 * u, k: (2 * c * slope) / (2 * c * c - 1) };
  };
  const pts = Array.from({ length: 33 }, (_, i) => point(i / 16 - 1));
  const paths = [-0.78, 0, 0.78]
    .map((u) => {
      const { x, y, k } = point(u);
      return `<path stroke="#8f9faf" stroke-dasharray="3 3" d="M3 ${y}H${x}"/><path stroke="#ffca72" d="M${x} ${y}L3 ${y - k * (x - 3) * 2.4}"/>`;
    })
    .join('');
  $('#profile').innerHTML =
    `<g fill="none" stroke-width="1.4">${paths}<polyline points="${pts.map((p) => p.x + ',' + p.y).join(' ')}" stroke="#65e4d7" stroke-width="3.3" stroke-linecap="round"/></g>`;
}

function render() {
  pending = false;
  const r = Optics.evaluate(s),
    m = selected();

  current = r;
  vehicleInfo('vehicle', r.car, r.views);
  vehicleInfo('following', r.following, r.views);
  reflectionLayer(r);
  $('#probe').hidden = true;
  if (Spatial.isMap()) {
    Render.road(road, s, r, drag);
    const [left, top, width, height] = Render.bounds(s);
    Object.assign($('#handle').style, {
      left: left + 'px',
      top: top + 'px',
      width: width + 'px',
      height: height + 'px',
    });
  }
  $$('#previews button').forEach((el, i) => {
    const view = r.views[i],
      label = el.querySelector('small');
    view.visible = Render.preview(el.querySelector('canvas'), s, r, view);
    label.textContent =
      view.lux === null ? 'Unknown' : view.lux ? lx(view.lux) : view.visible ? 'In view' : 'Out of view';
    label.classList.toggle('lit', view.lux > 0);
  });
  if (!Spatial.isMap()) Spatial.sync(s, r);
  for (const [group, value] of [
    ['vehicle', s.vehicle],
    ['following', s.following],
    ['beam', s.beam],
    ['view', s.active],
  ]) {
    $$('[data-' + group + ']').forEach((b) => b.setAttribute('aria-pressed', b.dataset[group] == value));
  }
  $('#dim').checked = m.dim;
  $('#type').value = m.type;
  $$('#angleEnds span').forEach(
    (el, i) => (el.textContent = (s.active === 1 ? ['Left', 'Right'] : ['Inward', 'Outward'])[i]),
  );
  $$('[data-layer]').forEach((el) => (el.checked = s.layers[el.dataset.layer]));
  $('#eyeHeight').min = (r.car.eye - 0.25).toFixed(3);
  $('#eyeHeight').max = (r.car.roof - 0.04).toFixed(2);
  $('#glassWidth').max = s.active === 1 ? 340 : 235;
  $('#radius').closest('.slider').hidden = m.type === 'Flat';
  $$('aside input[type=range]').forEach((el) => {
    const id = el.id,
      v = localSettings.includes(id) ? m[id] : s[id];
    el.value = v;
    el.style.setProperty('--p', (100 * (v - el.min)) / (el.max - el.min) + '%');
    const sign = v > 0 ? '+' : '';
    const label = ['glassWidth', 'glassHeight'].includes(id)
      ? v + ' mm'
      : id === 'age'
        ? v + ' years'
        : id === 'pigment'
          ? v.toFixed(1)
          : id === 'background'
            ? v.toFixed(2) + ' cd/m²'
            : ['angle', 'tilt', 'pitch', 'aim'].includes(id)
              ? sign + v + '°'
              : ['reflectance', 'night', 'glass', 'outputScale'].includes(id)
                ? v + '%'
                : (id === 'offset' || id === 'eyeX' ? sign : '') +
                  v.toFixed(id === 'behind' ? 1 : id === 'eyeHeight' ? 3 : 2) +
                  ' m';
    $('output[for=' + id + ']').textContent = label;
  });
  const active = r.views[s.active];
  showCurve(active, r.lamps);
  $('#dimensions').textContent =
    m.glassWidth +
    ' × ' +
    m.glassHeight +
    ' mm · ' +
    (isFinite(active.radius) ? 'Radius ' + Math.abs(active.radius) + ' m' : 'Plane mirror');
  $('#sliceLink').textContent = 'Map height  ' + s.slice.toFixed(2) + ' m';
  $('#level').textContent = lx(r.lux);
  const loss = r.loss === null ? 'Unknown' : (100 * r.loss).toFixed(1) + '%';
  $('#contrast').textContent = 'Est. contrast loss · ' + loss;
  $('#effect').textContent =
    r.loss === null
      ? 'Unknown because an input falls outside the model range.'
      : 'Estimated veiling luminance is ' +
        decimal(r.veil) +
        ' cd/m². With a ' +
        s.background.toFixed(2) +
        ' cd/m² background, estimated contrast loss is ' +
        loss +
        ' (age ' +
        s.age +
        ', pigmentation factor ' +
        s.pigment +
        ').';
  $('#status').style.setProperty('--level', r.lux === null ? '#e8b7ff' : r.lux ? '#ffcf7c' : '#57e2cf');
  const seen = r.views.filter((v) => v.visible).map((v) => names[v.i].toLowerCase());
  const centered = r.views.some((v) => v.centered);
  $('#blindWarning').hidden = centered;
  $('#blindWarning').textContent = seen.length ? 'Center hidden · Part visible' : 'In mirror blind spot';
  const visibility = seen.length
    ? 'Seen in ' + new Intl.ListFormat('en').format(seen) + '.'
    : 'Outside all mirrors.';
  const note =
    r.lux === null
      ? r.views.some((m) => m.paths.some((p) => p.unresolved))
        ? 'A lamp edge is too narrow to resolve.'
        : 'Outside measured beam angles.'
      : !s.beam
        ? 'Headlights off.'
        : r.lux
          ? 'Reflected illuminance is ' + lx(r.lux) + '.'
          : 'No reflected light at the eye.';
  $('#result').textContent = visibility + ' ' + note + ' Lux alone cannot predict vision loss.';
  $('#explain').textContent = visibility + ' ' + note;
  let rows = '';
  for (const view of r.views)
    view.paths.forEach(({ hit, lux, fraction, glassFraction, unresolved }, j) => {
      rows +=
        '<tr><td>' +
        names[view.i] +
        ' · ' +
        (j ? 'R' : 'L') +
        '</td><td>' +
        (unresolved
          ? 'Unknown'
          : Number((100 * (fraction ?? glassFraction)).toPrecision(3)) +
            (glassFraction === undefined ? '% lamp' : '% glass')) +
        '</td><td>' +
        (hit ? decimal(hit.I) : '—') +
        '</td><td>' +
        decimal(lux) +
        '</td></tr>';
    });
  $('#audit').innerHTML =
    '<table><thead><tr><th>Mirror · lamp</th><th>Visible</th><th>cd</th><th>lx</th></tr></thead><tbody>' +
    rows +
    '</tbody></table>';
}
function update() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(render);
  }
}
for (const role of ['vehicle', 'following']) {
  $$('[data-' + role + ']').forEach((b) => {
    b.insertAdjacentHTML('afterbegin', Art.profile(b.dataset[role]));
    b.onclick = () => {
      Optics.selectVehicle(s, role, b.dataset[role]);
      update();
    };
  });
}
$$('[data-view]').forEach(
  (b) =>
    (b.onclick = () => {
      s.active = +b.dataset.view;
      Spatial.faceMirror();
      update();
    }),
);
$$('[data-beam]').forEach(
  (b) =>
    (b.onclick = () => {
      s.beam = +b.dataset.beam;
      update();
    }),
);
$$('[data-layer]').forEach(
  (el) =>
    (el.onchange = () => {
      s.layers[el.dataset.layer] = el.checked;
      update();
    }),
);
$('#dim').onchange = (e) => {
  selected().dim = e.target.checked;
  update();
};
$$('[data-measure]').forEach(
  (b) =>
    (b.onclick = () => {
      s.layers.eyeLight = b.dataset.measure === 'eye';
      update();
    }),
);
$('#type').onchange = (e) => {
  selected().type = e.target.value;
  if (selected().type === 'Convex') selected().radius = 1.35;
  if (selected().type === 'Wide angle') selected().radius = 0.78;
  update();
};
$$('aside input[type=range]').forEach(
  (el) =>
    (el.oninput = () => {
      const v = +el.value;
      if (localSettings.includes(el.id)) selected()[el.id] = v;
      else if (el.id === 'behind') Optics.place(s, v, s.offset, true);
      else if (el.id === 'offset') Optics.place(s, s.behind, v);
      else s[el.id] = v;
      if (el.id === 'radius' && selected().type !== 'Concave')
        selected().type = v === 1.35 ? 'Convex' : v === 0.78 ? 'Wide angle' : 'Custom';
      update();
    }),
);
function layers(open) {
  $('#layers').hidden = !open;
  $('#layerButton').setAttribute('aria-expanded', open);
}
$('#layerButton').onclick = () => layers($('#layers').hidden);
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#layerButton,#layers')) layers(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#layers').hidden) {
    layers(false);
    $('#layerButton').focus();
  }
});
$('#reset').onclick = () => {
  s = Optics.defaults();
  Spatial.reset();
  $$('details').forEach((el) => (el.open = false));
  layers(false);
  $('aside').scrollTop = 0;
  update();
};
$('#help').onclick = $('#status').onclick = () => {
  const total = Optics.totalFlux(s);
  $('#reflectionReading').textContent = total === null ? 'Unknown' : decimal(total) + ' lm';
  $('#info').showModal();
  $('#info').scrollTop = 0;
};
$('#info').onclick = (e) => {
  if (e.target === $('#info') && !inside(e, $('#info').getBoundingClientRect())) $('#info').close();
};
function inside(e, r) {
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
let drag = null,
  current = null;
function onCar(p) {
  return (
    Math.abs(s.behind - p.behind) < current.following.l / 2 + 0.05 &&
    Math.abs(s.offset - p.offset) < Math.max(current.following.span / 2, 22 / p.u)
  );
}
road.onpointerdown = (e) => {
  const p = Render.position(road, e);
  if (e.button || drag) return;
  if (!onCar(p)) {
    const m = Optics.evaluate(s).views.find(
      (v) => Math.hypot(v.x - p.offset, v.y - p.behind) * p.u < 13,
    );
    if (m) {
      s.active = m.i;
      update();
    }
    return;
  }
  road.focus({ preventScroll: true });
  drag = { id: e.pointerId, x: s.offset - p.offset, y: s.behind - p.behind, u: p.u, cx: p.cx };
  road.setPointerCapture(e.pointerId);
  road.style.cursor = 'grabbing';
};
$('#handle').onpointerdown = road.onpointerdown;
function probe(p, e) {
  const box = $('#probe');
  box.hidden = true;
  if (
    !s.beam ||
    !s.layers.light ||
    e.pointerType === 'touch' ||
    Math.abs(p.offset) > 5.4 ||
    p.behind >= current.lamps[0].y ||
    onCar(p)
  )
    return;
  if (Math.abs(p.offset) < current.car.w / 2 && Math.abs(p.behind) < current.car.l / 2) return;
  const { total, missing } = Trace.illuminance(current, p.offset, p.behind, s.slice, false);
  box.textContent = missing ? 'Outside data range' : lx(total) + ' · Direct';
  box.hidden = false;
  box.style.left = Math.max(0, Math.min(e.offsetX + 12, road.clientWidth - box.offsetWidth - 6)) + 'px';
  box.style.top = Math.max(6, e.offsetY - 36) + 'px';
}
road.onpointerleave = () => ($('#probe').hidden = true);
road.onpointermove = (e) => {
  const p = Render.position(road, e);
  if (!drag) {
    probe(p, e);
    road.style.cursor = onCar(p) ? 'grab' : 'default';
    return;
  }
  if (e.pointerId !== drag.id) return;
  // Freeze the map's scale while dragging so the pointer stays over the car.
  const offset = Math.round((p.offset + drag.x) * 20) / 20;
  const distance = Math.min(
    Math.round((p.behind + drag.y) * 10) / 10,
    Math.floor((drag.cx / drag.u - current.following.l / 2 - 0.05) * 10) / 10,
  );
  Optics.place(s, distance, offset, false);
  update();
};
road.onlostpointercapture = () => {
  drag = null;
  road.style.cursor = 'grab';
  update();
};
road.onkeydown = (e) => {
  const dirs =
    innerWidth <= 640
      ? { Left: [0, -1], Right: [0, 1], Up: [-1, 0], Down: [1, 0] }
      : { Left: [1, 0], Right: [-1, 0], Up: [0, -1], Down: [0, 1] };
  if (!e.key.startsWith('Arrow')) return;
  const [d, x] = dirs[e.key.slice(5)],
    inc = e.shiftKey ? 1 : 0.25;
  e.preventDefault();
  Optics.place(s, Math.round((s.behind + d * inc) * 10) / 10, s.offset + x * inc);
  update();
};
$$('details').forEach(
  (el) =>
    (el.ontoggle = () => {
      if (el.open) el.scrollIntoView({ block: 'nearest' });
    }),
);
$('#sliceLink').onclick = () => {
  $('#slice').closest('details').open = true;
  $('#slice').focus();
};
new ResizeObserver(update).observe($('#visual'));
new ResizeObserver(update).observe($('#road'));
document.fonts.ready.then(update);
Object.values(Art.cars).forEach((image) => (image.onload = update));
Spatial.init(update);
render();
