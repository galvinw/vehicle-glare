(() => {
  const dialog = $('#solver'),
    floor = $('#retention'),
    undo = $('#undoSolve');
  const goals = {
    current: 'Current',
    wide: 'Fewest blind spots',
    low: 'Low glare',
    back: 'Best rear view',
  };
  const percent = (a, b) => ((100 * a) / b).toFixed(1) + '%';
  let run, base, result, selectedGoal, prior, cached;
  for (const n of Optimizer.retention) floor.add(new Option(n + '%', n));
  floor.value = '95';
  const rowFor = (key) => (key === 'low' ? result.low[floor.value] : result[key]);
  const direction = (x, i) =>
    !x ? '0°' : Math.abs(x) + '° ' + (i === 1 ? (x > 0 ? 'right' : 'left') : x > 0 ? 'out' : 'in');
  function lanes(trial, views) {
    const points = Optimizer.targets(trial).lanes;
    $('#sampleHeight').textContent = 'Coverage at ' + trial.slice.toFixed(2) + ' m';
    const strip = $('#laneGrid');
    strip.replaceChildren();
    let j = 0;
    for (const label of ['Left', 'Center', 'Right']) {
      const line = document.createElement('div');
      line.className = 'laneSample';
      const start = label === 'Center' ? 3 : 0;
      const total = (25 - start) * 5;
      line.innerHTML =
        '<span>' + label + '</span><canvas width="500" height="25"></canvas><span></span>';
      const ctx = line.querySelector('canvas').getContext('2d');
      ctx.fillStyle = '#38414c';
      ctx.fillRect(0, 0, 500, 25);
      let seen = 0;
      for (let x = start; x < 25; x++)
        for (let y = 0; y < 5; y++) {
          const target = points[j++];
          const visible = views.some((m) => Optics.specular(m, target));
          if (visible) seen++;
          ctx.fillStyle = visible ? '#57e2cf' : '#ff8c83';
          ctx.fillRect(x * 20, 5 * y, 19, 5);
        }
      const text = label + ' lane, ' + seen + ' of ' + total + ' points covered';
      line.querySelector('canvas').setAttribute('aria-label', text);
      line.lastElementChild.textContent = Math.round((100 * seen) / total) + '%';
      strip.append(line);
    }
  }
  function preview() {
    const row = rowFor(selectedGoal),
      trial = Optimizer.apply(base, row);
    const r = Optics.evaluate(trial);
    $$('#scores button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.goal === selectedGoal));
    const same = row.angles.every(
      (a, i) => a.angle === base.mirrors[i].angle && a.tilt === base.mirrors[i].tilt,
    );
    $('#useSolution').disabled = same;
    const note = $('#solverNote');
    const moreBlind = row.missed - result.current.missed;
    note.classList.toggle(
      'warn',
      moreBlind > 0 ||
        !rowFor('low') ||
        row.lux === null ||
        (result.current.lux !== null && row.lux > result.current.lux),
    );
    const notes = [];
    if (!rowFor('low'))
      notes.push(
        'No known glare result met this target without more blind spots. Try a lower percentage.',
      );
    if (selectedGoal === 'current') notes.push('Select a goal to preview its mirror angles.');
    else if (same) notes.push('Your current angles already match this result.');
    else {
      notes.push(
        moreBlind === 0
          ? 'Same blind-spot count.'
          : Math.abs(moreBlind) +
              (moreBlind > 0 ? ' more' : ' fewer') +
              ' unseen points out of ' +
              result.laneTotal +
              '.',
      );
      if (row.lux === null || result.current.lux === null)
        notes.push('Glare unavailable for unmeasured beam angles or unresolved lamp edges.');
      else if (row.lux === result.current.lux) notes.push('Light at eye stays at ' + lx(row.lux) + '.');
      else
        notes.push('Light at eye changes from ' + lx(result.current.lux) + ' to ' + lx(row.lux) + '.');
    }
    note.textContent = notes.join(' ');
    const group = $('#trialViews');
    group.replaceChildren();
    row.angles.forEach(({ angle, tilt }, i) => {
      const cell = document.createElement('div');
      cell.innerHTML =
        '<strong>' +
        ['Left mirror', 'Rearview', 'Right mirror'][i] +
        '</strong><canvas></canvas>' +
        '<small><span>Swivel <b>' +
        direction(angle, i) +
        '</b></span> <span>Tilt <b>' +
        (tilt > 0 ? '+' : '') +
        tilt +
        '°</b></span></small>';
      const canvas = cell.querySelector('canvas');
      canvas.setAttribute('aria-label', names[i] + ' mirror preview');
      Render.preview(canvas, trial, r, r.views[i]);
      group.append(cell);
    });
    lanes(trial, r.views);
  }
  function compare() {
    const target = Math.ceil((result.back.rear * Number(floor.value)) / 100);
    $('#targetValue').textContent =
      'of best rear coverage (' + percent(target, result.rearTotal) + ' overall).';
    const scores = $('#scores');
    scores.replaceChildren();
    for (const [key, name] of Object.entries(goals)) {
      const row = rowFor(key),
        b = document.createElement('button');
      b.dataset.goal = key;
      b.className = 'scoreRow';
      const values = row
        ? [percent(row.missed, result.laneTotal), percent(row.rear, result.rearTotal), lx(row.lux)]
        : ['—', '—', '—'];
      b.disabled = !row;
      b.innerHTML = [name, ...values].map((v) => '<span>' + v + '</span>').join('');
      b.setAttribute(
        'aria-label',
        row
          ? name +
              ', ' +
              values[0] +
              ' blind spots, ' +
              values[1] +
              ' rear view, ' +
              values[2] +
              ' at eye'
          : name + ' unavailable',
      );
      b.onclick = () => {
        selectedGoal = key;
        preview();
      };
      scores.append(b);
    }
    if (!rowFor(selectedGoal)) selectedGoal = 'current';
    preview();
  }
  floor.onchange = () => {
    selectedGoal = 'low';
    compare();
  };
  function done(data) {
    if (!dialog.open) return;
    result = data;
    cached = { key: JSON.stringify(base), result };
    selectedGoal = rowFor('low') ? 'low' : 'wide';
    $('#searching').hidden = true;
    $('#solutions').hidden = false;
    $('#searchCount').textContent =
      'Compared ' +
      result.positions.toLocaleString() +
      ' individual mirror positions using ' +
      result.laneTotal +
      ' lane points and ' +
      result.rearTotal +
      ' rear points. This sampled search can miss better angles and small obstacles. Results apply only to this simulated setup.';
    compare();
  }
  function stop() {
    run?.terminate();
    run = null;
  }
  function fallback() {
    stop();
    if (!dialog.open) return;
    try {
      done(Optimizer.solve(base));
    } catch (error) {
      console.error(error);
      $('#searching span').textContent = 'The angle search failed. Close the dialog and retry.';
      $('#searching progress').hidden = true;
    }
  }
  $('#optimize').onclick = () => {
    base = structuredClone(s);
    $('#scenario').textContent = [
      s.vehicle,
      s.behind + ' m behind',
      s.offset === 0 ? 'Centered' : Math.abs(s.offset) + ' m ' + (s.offset < 0 ? 'left' : 'right'),
      ['Lights off', 'Low beam', 'High beam'][s.beam],
    ].join(' · ');
    $('#searching').hidden = false;
    $('#searching span').textContent = 'Testing swivel and tilt across all three mirrors…';
    $('#searching progress').hidden = false;
    $('#searching progress').value = 0;
    $('#scoreHelp').open = false;
    $('#solutions').hidden = true;
    dialog.showModal();
    dialog.scrollTop = 0;
    if (cached?.key === JSON.stringify(base)) return done(cached.result);
    if (location.protocol === 'file:' || !window.Worker) return setTimeout(fallback, 40);
    try {
      run = new Worker('solve-worker.js?v=solver1');
      run.onmessage = ({ data }) => {
        if (data.result) {
          stop();
          done(data.result);
        } else $('#searching progress').value = data.progress;
      };
      run.onerror = fallback;
      run.postMessage(base);
    } catch {
      fallback();
    }
  };
  dialog.onclose = stop;
  $('#leaveSolver').onclick = () => dialog.close();
  $('#useSolution').onclick = () => {
    prior = { angles: s.mirrors.map(({ angle, tilt }) => ({ angle, tilt })) };
    s.mirrors = Optimizer.apply(s, rowFor(selectedGoal)).mirrors;
    undo.hidden = false;
    dialog.close();
    update();
  };
  undo.onclick = () => {
    s.mirrors = Optimizer.apply(s, prior).mirrors;
    undo.hidden = true;
    update();
  };
  for (const el of $$('#angle,#tilt,#reset,#nextGuide'))
    el.addEventListener(el.matches('input') ? 'input' : 'click', () => {
      if (el.id !== 'nextGuide' || !$('#guide').open) undo.hidden = true;
    });
})();
