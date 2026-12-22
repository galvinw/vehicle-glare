'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const icons = {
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
function render() {
  pending = false;
  const r = Optics.evaluate(s),
    m = selected();
  Render.road(road, s, r, drag);
  const [left, top, width, height] = Render.bounds(s);
  Object.assign($('#handle').style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
  });
  $$('#previews button').forEach((el, i) => {
    const view = r.views[i],
      label = el.querySelector('small');
    Render.preview(el.querySelector('canvas'), s, r, view);
    label.textContent = view.strength ? 'Glare path' : view.visible ? 'In view' : 'Out of view';
    label.classList.toggle('lit', view.strength > 0);
  });
  for (const [group, value] of [
    ['vehicle', s.vehicle],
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
  $$('input[type=range]').forEach((el) => {
    const id = el.id,
      v = id === 'angle' ? m.angle : s[id];
    el.value = v;
    el.style.setProperty('--p', (100 * (v - el.min)) / (el.max - el.min) + '%');
    const sign = v > 0 ? '+' : '';
    const label =
      id === 'behind'
        ? v.toFixed(1) + ' m'
        : id === 'height'
          ? v.toFixed(2) + ' m'
          : id === 'offset'
            ? sign + Number(v.toFixed(2)) + ' m'
            : sign + v + '°';
    $('output[for=' + id + ']').textContent = label;
  });
  const level = r.level;
  $('#level').textContent = level === 'None' ? 'No path' : level;
  const [color, n] = {
    Off: ['#a5afbc', 0],
    None: ['#70d9c9', 0],
    Low: ['#70d9c9', 1],
    Moderate: ['#ffc368', 3],
    High: ['#ff876f', 5],
  }[level];
  $('#status').style.setProperty('--level', color);
  $$('.meter b').forEach((b, i) => {
    b.style.height = 8 + 4 * i + 'px';
    b.classList.toggle('on', i < n);
  });
  const seen = r.views.filter((v) => v.visible).map((v) => names[v.i].toLowerCase());
  const centered = r.views.some((v) => Optics.sees(v, s.offset, s.behind));
  $('#blindWarning').hidden = centered;
  $('#blindWarning').textContent = seen.length
    ? 'Center in blind spot · Edge visible'
    : 'In mirror blind spot';
  const visibility = seen.length
    ? (centered ? 'Visible in the ' : 'Partly visible in the ') +
      seen.join(' and ') +
      (seen.length > 1 ? ' mirrors.' : ' mirror.')
    : 'Outside all three mirror views.';
  const glare = !s.beam
    ? 'Headlights are off.'
    : r.score
      ? level +
        ' glare potential' +
        (seen.length > 1 ? ' in the ' + names[r.peak.i].toLowerCase() + ' mirror' : '') +
        '.'
      : 'No reflected headlight path reaches the eye in this model.';
  $('#result').textContent = visibility + ' ' + glare + ' Actual vision loss cannot be predicted.';
  $('#explain').textContent = visibility + ' ' + glare;
}
function update() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(render);
  }
}
$$('[data-vehicle]').forEach((b) => {
  b.insertAdjacentHTML('afterbegin', Art.profile(b.dataset.vehicle));
  b.onclick = () => {
    s.vehicle = b.dataset.vehicle;
    Optics.place(s, s.behind, s.offset);
    update();
  };
});
$$('[data-view]').forEach(
  (b) =>
    (b.onclick = () => {
      s.active = +b.dataset.view;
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
$('#type').onchange = (e) => {
  selected().type = e.target.value;
  update();
};
$$('input[type=range]').forEach(
  (el) =>
    (el.oninput = () => {
      const v = +el.value;
      if (el.id === 'angle') selected().angle = v;
      else if (el.id === 'behind') Optics.place(s, v, s.offset, true);
      else if (el.id === 'offset') Optics.place(s, s.behind, v);
      else s[el.id] = v;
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
  $('#aimPanel').open = false;
  layers(false);
  $('aside').scrollTop = 0;
  update();
};
$('#help').onclick = $('#status').onclick = () => {
  $('#info').showModal();
  $('#info').scrollTop = 0;
};
$('#info').onclick = (e) => {
  if (e.target === $('#info') && !inside(e, $('#info').getBoundingClientRect())) $('#info').close();
};
function inside(e, r) {
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
let drag = null;
function onCar(p) {
  return (
    Math.abs(s.behind - p.behind) < 2.45 && Math.abs(s.offset - p.offset) < Math.max(1.13, 22 / p.u)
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
road.onpointermove = (e) => {
  const p = Render.position(road, e);
  if (!drag) {
    road.style.cursor = onCar(p) ? 'grab' : 'default';
    return;
  }
  if (e.pointerId !== drag.id) return;
  // Freeze the map's scale while dragging so the pointer stays over the car.
  const offset = Math.round((p.offset + drag.x) * 20) / 20;
  const distance = Math.min(
    Math.round((p.behind + drag.y) * 10) / 10,
    Math.floor((drag.cx / drag.u - 2.31) * 10) / 10,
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
$('#aimPanel').ontoggle = () => {
  if ($('#aimPanel').open && innerWidth > 900) $('aside').scrollTop = $('aside').scrollHeight;
};
new ResizeObserver(update).observe($('#visual'));
new ResizeObserver(update).observe($('#road'));
document.fonts.ready.then(update);
Object.values(Art.cars).forEach((image) => (image.onload = update));
render();
