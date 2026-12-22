(() => {
  const dialog = $('#guide'),
    glass = $('#aimCanvas'),
    order = [1, 0, 2];
  const hints = [
    'From your normal seated position, center the rear window in the glass. The cross marks the middle of the mirror.',
    'Lean toward the left window. Swivel the left mirror until you can just see a sliver of your car at the right edge.',
    'Move your head to the middle of the car. Swivel the right mirror until a sliver of your car appears at the left edge.',
  ];
  let stage = 0,
    trial,
    lean = true,
    holding = null,
    lane = -1;
  function sample() {
    const behind = +$('#sampleSlider').value;
    const p = { ...trial, behind, offset: lane * 3.6 },
      r = Optics.evaluate(p);
    $('#chooseLane').textContent = lane < 0 ? 'Passing on left ⇄' : 'Passing on right ⇄';
    $('#pair').classList.toggle('onRight', lane > 0);
    $('#pair small').textContent = lane < 0 ? 'Left mirror' : 'Right mirror';
    $('#sampleDistance').textContent = behind ? behind + ' m behind' : 'Alongside';
    $$('#pair canvas').forEach((el, i) => Render.preview(el, p, r, r.views[i === 0 ? lane + 1 : 1]));
  }
  $('#sampleSlider').oninput = sample;
  $('#chooseLane').onclick = () => {
    lane = -lane;
    sample();
  };
  const percent = (v) => (v * 100).toFixed(1) + '%';
  function check() {
    const r = Optics.evaluate(trial);
    $('#guideDim').checked = trial.mirrors[1].dim;
    $('#runs').innerHTML = [-1, 1]
      .map((side) => {
        const rows = Fit.pass(trial, side);
        const missing = rows.filter((q) => !q.wing && !q.rear);
        const common = rows.filter((q) => q.wing && q.rear);
        const coverage = missing.length
          ? missing.length + ' of 101 positions unseen'
          : common.length
            ? 'Overlap detected'
            : 'No overlap';
        const cells = rows
          .map((q) => '<span class="pass' + (+q.rear + 2 * q.wing) + '" title="' + q.y + ' m"></span>')
          .join('');
        return (
          '<div class="row"><strong>' +
          (side < 0 ? 'Left' : 'Right') +
          ' lane</strong><span>' +
          coverage +
          '</span></div><div class="passbar">' +
          cells +
          '</div>'
        );
      })
      .join('');
    $$('.passbar').forEach(
      (bar, j) =>
        (bar.onclick = (e) => {
          lane = j ? 1 : -1;
          const rect = bar.getBoundingClientRect();
          $('#sampleSlider').value =
            25 -
            Math.min(100, Math.max(0, Math.floor(((e.clientX - rect.left) * 101) / rect.width))) * 0.25;
          sample();
        }),
    );
    sample();
    $('#review').textContent =
      'Seated eye · ' +
      lx(r.lux) +
      ' (before setup ' +
      lx(Optics.evaluate(s).lux) +
      '). Left swivel ' +
      trial.mirrors[0].angle +
      '°, right ' +
      trial.mirrors[2].angle +
      '°. These angles are relative to the simulated mounts.';
  }
  function show() {
    $$('#steps button').forEach((el, i) => el.setAttribute('aria-pressed', i === stage));
    $('#aimStep').hidden = stage === 3;
    $('#checkStep').hidden = stage !== 3;
    $('#nextGuide').textContent = ['Next · Left', 'Next · Right', 'Check coverage', 'Use settings'][
      stage
    ];
    if (stage === 3) {
      check();
      return;
    }
    const i = order[stage],
      p = Fit.posture(trial, i, lean),
      r = Optics.evaluate(p),
      m = r.views[i],
      settings = trial.mirrors[i];
    $('#cue').textContent =
      m.radius < 0 && m.side
        ? 'Experimental concave glass can reverse the view. The cue looks for a small visible strip of your car anywhere along the horizontal centerline.'
        : hints[stage];
    $('#pose').hidden = i === 1;
    $('#pose').textContent = lean ? 'Compare seated' : 'Return to lean';
    $('#poseLabel').textContent =
      i === 1 || !lean ? 'Normal seat' : i === 0 ? 'At left window' : 'At car center';
    Render.preview(glass, p, r, m);
    const ctx = glass.getContext('2d');
    ctx.strokeStyle = '#e2fffa';
    ctx.lineWidth = 1.1;
    const x = glass.width / 2,
      y = glass.height / 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y);
    ctx.lineTo(x + 7, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y + 7);
    ctx.stroke();
    const offset = Fit.aperture(m);
    const text =
      i === 1
        ? 'Window center offset · ' + Math.round(100 * Math.hypot(offset.x, offset.z)) + ' cm'
        : 'Body at midline · ' + percent(Fit.strip(m));
    $('#readout').textContent = text + '   /   Distant image scale ' + Fit.scale(m).toFixed(2) + '×';
    $('#angles').textContent = 'Swivel ' + settings.angle + '° · Tilt ' + settings.tilt + '°';
  }
  function go(j) {
    stage = j;
    lean = true;
    show();
    dialog.scrollTop = 0;
  }
  $('#setup').onclick = () => {
    trial = structuredClone(s);
    if (trial.eyeX >= 0) trial.eyeX = -0.38;
    dialog.showModal();
    go(0);
  };
  $('#cancelGuide').onclick = () => dialog.close();
  $$('#steps button').forEach((el, i) => (el.onclick = () => go(i)));
  $('#nextGuide').onclick = () => {
    if (stage < 3) {
      go(stage + 1);
      return;
    }
    s.mirrors = trial.mirrors;
    s.eyeX = trial.eyeX;
    dialog.close();
    update();
  };
  $('#pose').onclick = () => {
    lean = !lean;
    show();
  };
  $('#guideDim').onchange = (e) => {
    trial.mirrors[1].dim = e.target.checked;
    show();
  };
  $('#match').onclick = () => {
    const i = order[stage];
    trial.mirrors[i] = Fit.align(trial, i);
    lean = true;
    show();
  };
  $('#balance').onclick = () => {
    trial = Fit.balance(trial);
    show();
  };
  function swivel(a, t) {
    const m = trial.mirrors[order[stage]];
    m.angle = Optics.clamp(Math.round(a * 10) / 10, -25, 25);
    m.tilt = Optics.clamp(Math.round(t * 10) / 10, -15, 15);
    show();
  }
  glass.onpointerdown = (e) => {
    if (e.button) return;
    const m = trial.mirrors[order[stage]];
    holding = { x: e.clientX, y: e.clientY, a: m.angle, t: m.tilt, id: e.pointerId };
    glass.setPointerCapture(e.pointerId);
  };
  glass.onpointermove = (e) => {
    if (!holding || holding.id !== e.pointerId) return;
    const sign = order[stage] === 0 ? -1 : 1;
    swivel(
      holding.a + sign * (e.clientX - holding.x) * 0.07,
      holding.t - (e.clientY - holding.y) * 0.055,
    );
  };
  glass.onlostpointercapture = () => (holding = null);
  glass.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const m = trial.mirrors[order[stage]],
      inc = e.shiftKey ? 1 : 0.1,
      sign = order[stage] === 0 ? -1 : 1;
    swivel(
      m.angle + sign * inc * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')),
      m.tilt + inc * ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')),
    );
  };
})();
