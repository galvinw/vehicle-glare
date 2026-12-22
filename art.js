// Original vector vehicle artwork. Each body is drawn in local, nose-right coordinates.
const Art = (() => {
  const profile = (name) => {
    const pickup = name === 'Pickup',
      suv = name === 'SUV';
    const shape = pickup
      ? 'M4 18H36L39 7Q41 5 45 5H72L86 16L107 19L115 24V32H3Z'
      : suv
        ? 'M6 28L8 16L14 6Q38 2 69 6L88 17L106 20L112 25V32H5Z'
        : 'M5 28L8 20L24 17L45 8Q58 5 72 9L91 19L108 22L114 27V32H5Z';
    const glass = pickup
      ? 'M41 17L43 8H55V17ZM58 8H71L82 17H58Z'
      : suv
        ? 'M14 15L18 8L35 7V16ZM38 7H52V16H38ZM55 7L68 8L83 17L55 16Z'
        : 'M31 17L47 10L55 9L53 18ZM58 9L70 11L85 19L56 18Z';
    return `<svg viewBox="0 0 120 42" aria-hidden="true"><path d="${shape}" fill="currentColor"/><path d="${glass}" fill="#222932"/><path d="M8 25L109 24L108 28H8" opacity=".22"/><path stroke="#fff" stroke-width="2" d="M104 23L111 25"/><path stroke="#fa7252" stroke-width="2.5" d="M7 22L12 22"/>${[26, 93].map((x) => `<circle cx="${x}" cy="31" r="9" fill="#12161d"/><circle cx="${x}" cy="31" r="5.6" fill="currentColor"/><circle cx="${x}" cy="31" r="2.7" fill="#505762"/>`).join('')}</svg>`;
  };
  function plan(name, orange = false) {
    const suv = name === 'SUV',
      truck = name === 'Pickup';
    const colors = orange
      ? [
          '#6b1e09',
          '#ff7222',
          '#ffb15c',
          '#e84609',
          '#ff7525',
          '#ff8737',
          '#ff6117',
          '#dc4307',
          '#ff8c31',
          '#8c2405',
        ]
      : [
          '#505864',
          '#cbd3dd',
          '#fff',
          '#9ea9b7',
          '#f1f5fa',
          '#fff',
          '#e2e8ef',
          '#a3afbe',
          '#f7faff',
          '#596473',
        ];
    const back = truck ? 185 : suv ? 42 : 88,
      start = truck ? 223 : suv ? 95 : 157;
    const body = truck
      ? 'M6 5H310Q384 3 433 15Q456 19 458 43V141Q456 165 433 169Q386 181 310 179H6Z'
      : 'M4 49Q5 22 22 16Q54 3 95 4L148 8H308Q369 0 400 8Q434 11 448 28Q460 47 459 92Q460 137 448 156Q434 173 400 176Q369 184 308 176H148L95 180Q54 181 22 168Q5 162 4 135Z';
    const details = `<path d="M347 38Q406 24 437 40Q412 27 347 30Z" fill="white" opacity=".58"/>
  <path d="M335 38L400 30L437 42L393 35Z" fill="#0005" opacity=".34"/>
  <path d="M443 33Q432 14 400 14L420 27L448 48Z" fill="#111821"/>
  <path d="M443 35Q432 19 413 18L425 26L446 41Z" fill="#edfcff"/>
  <path d="M419 19Q437 23 445 39" stroke="white" fill="none" stroke-width="3"/>
  <path d="M452 56Q456 42 445 24" stroke="#18222d" stroke-width="4" fill="none"/>
  <path d="M10 29Q19 17 49 14L28 22L13 51Z" fill="#420811"/>
  <path d="M10 51Q12 18 39 18L25 22L13 52Z" fill="#ff2535" stroke="#ff3440" stroke-width="3"/>
  <path d="M13 39L18 27L29 22" stroke="#ffab7b" stroke-width="3" fill="none"/>
  <path d="M${back} 21L${start - 4} 32L273 33L352 18L306 12L${start - 20} 13Z" fill="#151c25" stroke="#505862" stroke-width="2"/>
  <path d="M${back + 16} 20L${start} 28L267 30L324 18L256 16L${start} 16Z" fill="url(#glass)"/>
  <path d="M${truck ? 235 : 205} 13v18" stroke="#0b1017" stroke-width="8"/>
  <path d="M${back} 6H360" stroke="white" opacity=".9" stroke-width="2"/>
  <rect x="213" y="6" width="26" height="4" rx="2" fill="#10151c" opacity=".65"/>
  ${truck ? '' : '<rect x="127" y="6" width="26" height="4" rx="2" fill="#10151c" opacity=".65"/>'}
  <path d="M316 18L314 1Q313 -6 308 -12L295 -16L291 -10L304 -2L308 17Z" fill="#10141a"/>
  <path d="M313 1Q316 -17 296 -20L295 -15L304 -5L306 2Z" fill="url(#paint)" stroke="${colors[3]}" stroke-width="2"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1380" height="696" viewBox="0 -24 460 232">
  <defs><linearGradient id="paint" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${[0, 0.038, 0.074, 0.145, 0.23, 0.42, 0.7, 0.88, 0.95, 1][i]}" stop-color="${c}"/>`).join('')}</linearGradient>
  <linearGradient id="glass" x1="0" x2="1" y1=".8" y2=".1"><stop stop-color="#070b10"/><stop offset=".48" stop-color="#202b36"/><stop offset=".75" stop-color="#455361"/><stop offset="1" stop-color="#111820"/></linearGradient></defs>
  <path d="${body}" fill="url(#paint)" stroke="#131923" stroke-width="2"/>
  <path d="M456 53Q462 92 456 131L451 126Q455 90 451 58Z" fill="#161e26"/>
  <path d="M${back + 12} 24Q${back - 19} 92 ${back + 12} 160L${start} 145Q${start - 15} 92 ${start} 39Z" fill="url(#glass)" stroke="#161a20" stroke-width="5"/>
  ${truck ? `<rect x="14" y="18" width="159" height="148" rx="5" fill="#101419"/><rect x="23" y="26" width="143" height="132" rx="4" fill="#252c35"/>${Array.from({ length: 12 }, (_, j) => `<path d="M30 ${33 + 10.5 * j}h127" stroke="#151a20" stroke-width="5"/>`).join('')}` : ''}
  <g>${details}</g><g transform="translate(0 184) scale(1 -1)">${details}</g>
  <path d="M278 37L347 21Q379 92 347 163L278 147Q288 92 278 37Z" fill="url(#glass)" stroke="#0b1117" stroke-width="5"/>
  <path d="M283 44L344 26Q356 47 357 70L347 37Z" fill="#d5eaff" opacity=".17"/>
  <path d="M284 145L347 155Q358 133 357 122L346 146Z" fill="#02050a" opacity=".75"/>
  <path d="M${start + 2} 38Q${start - 12} 92 ${start + 2} 146H272Q281 92 272 38Z" fill="url(#paint)" stroke="${colors[3]}" stroke-width="2"/>
  ${truck ? '' : `<rect x="${suv ? 124 : 197}" y="48" width="${suv ? 129 : 57}" height="88" rx="8" fill="url(#glass)" stroke="#101820" stroke-width="3"/><path d="M${start + 2} 92l20 -4v8Z" fill="${colors[3]}"/>`}
  ${suv ? '<path d="M72 27H279M72 157H279" stroke="#404956" stroke-width="6"/>' : ''}
  <path d="M8 57V127" stroke="#202733" stroke-width="4"/><rect x="10" y="75" width="5" height="34" rx="2" fill="#b4c5d2"/>
  </svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return img;
  }
  const cars = Object.fromEntries(
    Object.keys(Optics.vehicles).flatMap((name) => [
      [name, plan(name)],
      ['orange' + name, plan(name, true)],
    ]),
  );
  function glow(c, x, y, r, rgb, amount = 1) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    [0, 0.12, 0.31, 0.6, 1].forEach((v, i) =>
      g.addColorStop(v, `rgba(${rgb},${amount * [1, 0.7, 0.32, 0.1, 0][i]})`),
    );
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function poly(c, color, pts, stroke = 0) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (stroke) {
      c.strokeStyle = color;
      c.lineWidth = stroke;
      c.stroke();
    } else {
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
  }
  function gradient(c, y1, y2, colors) {
    const g = c.createLinearGradient(0, y1, 0, y2);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  return { cars, profile, glow, poly, gradient };
})();
