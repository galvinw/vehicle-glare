// Procedural visual shells. Render coordinates = (right, up, rear), in metres.
const Vehicles = (() => {
  const T = Engine,
    pi = Math.PI;
  const paint = (color, props = {}) =>
    new T.MeshPhongMaterial({ color, specular: 0x526078, shininess: 42, side: T.DoubleSide, ...props });
  const solid = (color, props = {}) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...props });
  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const node = new T.Mesh(geometry, material);
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }
  function box(parent, m, x, y, z, w, h, l, r = 0) {
    return mesh(
      parent,
      r ? new T.RoundedBoxGeometry(w, h, l, 2, r) : new T.BoxGeometry(w, h, l),
      m,
      x,
      y,
      z,
    );
  }
  function bar(parent, m, a, b, r) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const node = mesh(parent, new T.CylinderGeometry(r, r, start.distanceTo(end), 10), m);
    node.position.lerpVectors(start, end, 0.5);
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize());
    return node;
  }
  function grid(parent, m, rows, uv = false) {
    const g = new T.BufferGeometry(),
      index = [],
      coords = [],
      n = rows[0].length;
    rows.forEach((row, j) =>
      row.forEach((p, i) => {
        const k = j * n + i;
        if (i && j) index.push(k - n - 1, k - n, k, k - n - 1, k, k - 1);
        if (uv) coords.push(i / (n - 1), j / (rows.length - 1));
      }),
    );
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
    if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return mesh(parent, g, m);
  }
  function texture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  function wheel(group, x, z, r) {
    const side = Math.sign(x),
      tire = paint(0x10131a, { specular: 0x171c22 }),
      alloy = paint(0xa2adbd),
      rim = paint(0x253142);
    const cyl = (offset, radius, depth, material) => {
      const o = mesh(
        group,
        new T.CylinderGeometry(radius, radius, depth, 48),
        material,
        x + side * offset,
        r,
        z,
      );
      o.rotation.z = pi / 2;
    };
    cyl(0, r * 0.96, 0.205, tire);
    mesh(
      group,
      new T.TorusGeometry(0.82 * r, 0.18 * r, 12, 48),
      tire,
      x + side * 0.065,
      r,
      z,
    ).rotation.y = pi / 2;
    cyl(0.1, r * 0.707, 0.04, rim);
    cyl(0.121, r * 0.51, 0.01, paint(0x59616b));
    mesh(
      group,
      new T.TorusGeometry(0.67 * r, 0.027 * r, 8, 48),
      alloy,
      x + side * 0.125,
      r,
      z,
    ).rotation.y = pi / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i * pi) / 5;
      box(
        group,
        i % 2 ? rim : alloy,
        x + side * 0.132,
        r + Math.cos(a) * r * 0.37,
        z + Math.sin(a) * r * 0.37,
        0.026,
        r * 0.57,
        r * 0.095,
      ).rotation.x = a + 0.13;
    }
    cyl(0.142, r * 0.18, 0.035, alloy);
    cyl(0.164, r * 0.125, 0.015, rim);
  }
  function car(c, type, following = false) {
    const group = new T.Group(),
      shell = new T.Group();
    group.add(shell);
    const a = c.w / 2,
      b = c.l / 2,
      truck = type === 'Pickup',
      sedan = type === 'Sedan',
      h = following ? c.hood : c.sideHeight - 0.135,
      top = c.roof;
    const enamel = paint(following ? 0xf86419 : 0xd6e2ed, { shininess: 72, specular: 0xa9bfd2 }),
      black = paint(0x111923),
      chrome = paint(0x889caf),
      trim = paint(0x36404c),
      seam = paint(following ? 0x91320c : 0x738192),
      glass = paint(0x172939, { specular: 0x6e8596, shininess: 16 }),
      red = solid(0xff3947),
      white = solid(0xd5f4ff);
    const shadow = texture(128, 128, (ctx) => {
      for (let i = 0; i < 32; i++) {
        ctx.fillStyle = 'rgba(0,0,0,.058)';
        ctx.beginPath();
        ctx.roundRect(i * 0.83, i * 0.53, 128 - i * 1.66, 128 - i * 1.06, 22);
        ctx.fill();
      }
    });
    mesh(
      group,
      new T.PlaneGeometry(c.w * 1.55, c.l * 1.28),
      solid(0xffffff, { map: shadow, depthWrite: false, transparent: true }),
      0,
      0.009,
      0,
    ).rotation.x = -pi / 2;
    const radius = sedan ? 0.344 : truck ? 0.412 : 0.395;
    // Cross sections run from the lower sill around the shoulders to the hood.
    const profile = [
      [0.84, 0.23],
      [0.96, 0.29],
      [0.997, 0.53],
      [1, 0.84],
      [0.985, 0.94],
      [0.91, 0.994],
      [0.76, 1],
      [0, 1.016],
    ];
    const rows = [
      [-1, 0.77, 0.79],
      [-0.982, 0.91, 0.85],
      [-0.93, 0.982, 0.9],
      [-0.8, 1, 0.947],
      [-0.58, 1, 0.99],
      [-0.43, 1, 1],
      [-0.08, 0.992, 1],
      [0.36, 1, 1.02],
      [0.66, 1, 1.04],
      [0.9, 0.983, 1.018],
      [0.98, 0.917, 0.97],
      [1, 0.83, 0.91],
    ].map(([z, w, k]) => {
      const pts = profile.map(([x, y]) => [x * w * a, h * y * k, z * b]);
      return [
        ...pts,
        ...pts
          .slice(0, -1)
          .reverse()
          .map(([x, y, z]) => [-x, y, z]),
      ];
    });
    const panelBody = grid(shell, enamel, rows);
    const cabin = new T.Group();
    shell.add(cabin);
    grid(cabin, enamel, rows.slice(0, 5));
    grid(cabin, enamel, rows.slice(-4));
    for (const sign of [-1, 1]) {
      box(cabin, black, sign * (a - 0.081), h * 0.54, 0.04, 0.136, h * 0.84, b * 1.32, 0.025);
      box(cabin, trim, sign * (a - 0.16), h - 0.19, -0.1, 0.075, 0.062, 0.98, 0.018);
    }
    box(cabin, black, 0, h * 0.51, b * 0.59, c.w * 0.95, h * 0.96, 0.24, 0.04);
    box(cabin, black, 0, h * 0.475, -b * 0.47, c.w * 0.94, h, 0.33, 0.05);
    box(cabin, trim, 0, h - 0.36, -0.2, 0.209, 0.321, 1.36, 0.04);
    cabin.visible = false;
    for (const sign of [-1, 1]) {
      box(shell, black, sign * (a - 0.097), h - 0.104, -0.17, 0.116, 0.2, 1.81, 0.03);
      box(shell, trim, sign * (a - 0.149), h - 0.06, -0.17, 0.021, 0.022, 1.74, 0.008);
    }
    for (const row of [rows[0], rows.at(-1)])
      grid(shell, enamel, [row, row.map(([, y, z]) => [0, y, z])]);
    box(shell, black, 0, h * 0.26, 0, c.w * 0.93, 0.15, c.l * 0.96, 0.06);
    box(shell, black, 0, h * 0.205, -b + 0.057, c.w * 0.83, 0.08, 0.137, 0.035);
    box(shell, trim, 0, h * 0.235, -b + 0.014, c.w * 0.65, 0.018, 0.06, 0.008);
    for (const side of [-1, 1]) {
      box(shell, black, side * 0.621, h * 0.413, -b + 0.034, 0.186, h * 0.18, 0.066, 0.021);
      box(shell, chrome, side * 0.621, h * 0.437, -b, 0.132, 0.012, 0.008);
    }
    const end = c.l * (c.cabinEnd - 0.5),
      endTop = c.l * (c.roofEnd - 0.5),
      start = -b * 0.622,
      startTop = -b * 0.43,
      roofWidth = c.roofRatio;
    const edge = (sign, roof, z) => [
      sign * a * (roof ? roofWidth : 0.92),
      roof ? top - 0.031 : h * (z > 0 ? 1.034 : 1),
      z,
    ];
    const panel = (z, z2) => {
      const rows = [false, true].map((up, i) => {
        const p = edge(1, up, i ? z2 : z);
        return [[-p[0], p[1], p[2]], [0, p[1] + 0.026, p[2] - 0.018], p];
      });
      grid(shell, glass, rows);
    };
    panel(start, startTop);
    panel(end, endTop);
    box(
      shell,
      enamel,
      0,
      top - 0.014,
      (endTop + startTop) / 2,
      2 * a * roofWidth + 0.045,
      0.028,
      endTop - startTop + 0.085,
      0.014,
    );
    box(
      shell,
      black,
      0,
      top - 0.028,
      (endTop + startTop) / 2,
      2 * a * roofWidth,
      0.004,
      endTop - startTop + 0.08,
    );
    box(
      shell,
      black,
      0,
      top - 0.001,
      (startTop + endTop) / 2,
      a * 1.22,
      0.015,
      (endTop - startTop) * 0.65,
      0.007,
    );
    for (const side of [-1, 1]) {
      const corners = [
        edge(side, false, start),
        edge(side, false, end),
        edge(side, true, endTop),
        edge(side, true, startTop),
      ];
      grid(shell, glass, [
        [corners[0], corners[1]],
        [corners[3], corners[2]],
      ]);
      for (let i = 0; i < 4; i++)
        bar(
          shell,
          [chrome, enamel, black, enamel][i],
          corners[i],
          corners[(i + 1) % 4],
          [0.014, sedan ? 0.064 : 0.047, 0.02, 0.034][i],
        );
      bar(shell, black, edge(side, false, 0.29), edge(side, true, 0.29), 0.05);
      if (sedan) bar(shell, black, edge(side, false, 1.2), edge(side, true, 0.78), 0.021);
      box(shell, black, side * (a - 0.035), 0.225, 0, 0.072, 0.078, b * 0.96, 0.02);
      for (const z of [-b * 0.45, 0.29, b * 0.442]) {
        bar(shell, seam, [side * (a - 0.01), 0.29, z], [side * a, h * 0.86, z], 0.006);
        bar(shell, seam, [side * a, h * 0.86, z], [side * a * 0.92, h * 1.02, z], 0.006);
      }
      for (const z of [0.13, b * 0.368])
        box(shell, trim, side * a, h * 0.844, z, 0.031, 0.043, 0.184, 0.014);
      for (const z of [-b * 0.648, b * 0.657]) {
        const arch = mesh(
          shell,
          new T.TorusGeometry(radius + 0.01, 0.03, 8, 36, pi),
          black,
          side * (a - 0.013),
          radius,
          z,
        );
        arch.rotation.y = pi / 2;
        wheel(group, side * (a - 0.104), z, radius);
      }
      const x = (side * c.lampGap) / 2;
      if (!following) box(shell, black, x, h * 0.743, -b + 0.018, 0.365, 0.146, 0.096, 0.034);
      if (!following) box(shell, white, x, h * 0.78, -b - 0.034, 0.31, 0.033, 0.012, 0.006);
      box(shell, black, side * a * 0.62, h * 0.813, b - 0.017, a * 0.58, 0.131, 0.085, 0.028);
      box(shell, red, side * a * 0.62, h * 0.84, b + 0.029, a * 0.52, 0.036, 0.012, 0.005);
      box(shell, red, side * a * 0.834, h * 0.798, b + 0.029, 0.047, 0.079, 0.012);
      box(shell, black, side * a * 0.65, h * 0.323, b - 0.004, 0.218, 0.075, 0.053, 0.019);
      if (truck) {
        box(shell, enamel, side * (a - 0.083), h * 1.026, (b + end) / 2, 0.117, 0.092, b - end, 0.022);
      } else if (!sedan)
        bar(
          shell,
          chrome,
          [side * a * 0.676, top + 0.033, startTop + 0.08],
          [side * a * 0.676, top + 0.033, endTop - 0.08],
          0.023,
        );
      if (following)
        box(
          shell,
          enamel,
          side * c.pivotX,
          c.sideHeight,
          -0.23 - c.sideAhead,
          (c.span - c.w) / 2,
          0.117,
          0.126,
          0.042,
        );
    }
    if (truck) box(shell, black, 0, h * 1.041, (b + end) / 2, c.w - 0.31, 0.038, b - end - 0.14, 0.01);
    box(shell, black, 0, h * 0.55, -b, 0.99, h * 0.44, 0.072, 0.034);
    for (let i = 0; i < 5; i++)
      box(shell, trim, 0, h * (0.4 + i * 0.073), -b - 0.038, 0.935, 0.012, 0.013);
    box(shell, trim, 0, h * 0.51, b, 0.58, 0.18, 0.053, 0.019);
    box(shell, chrome, 0, h * 0.51, b + 0.029, 0.346, 0.103, 0.01);
    box(shell, red, 0, h * 0.839, b + 0.012, a * 0.806, 0.019, 0.02);
    box(shell, black, 0, h * 0.3, b, c.w * 0.81, 0.091, 0.05, 0.024);
    // Dashboard and seat backs are visible when looking around from the eye.
    box(shell, black, 0, h - 0.14, start + 0.234, c.w * 0.91, 0.355, 0.58, 0.059);
    box(shell, trim, 0, h - 0.025, start + 0.523, c.w * 0.87, 0.032, 0.023);
    box(shell, black, 0, h - 0.043, start + 0.53, 0.31, 0.195, 0.039, 0.018);
    box(shell, solid(0x315d69), 0, h - 0.044, start + 0.55, 0.284, 0.163, 0.01);
    box(shell, black, -0.38, h + 0.018, -0.95, 0.45, 0.133, 0.202, 0.06);
    for (const x of [-0.466, -0.294]) {
      mesh(shell, new T.TorusGeometry(0.048, 0.004, 6, 42), solid(0x80bde5), x, h + 0.032, -0.844);
      bar(shell, white, [x, h + 0.032, -0.842], [x - 0.032, h + 0.049, -0.842], 0.0025);
    }
    const wheelNode = mesh(
      shell,
      new T.TorusGeometry(0.169, 0.018, 12, 48),
      black,
      -0.38,
      h - 0.023,
      -0.67,
    );
    wheelNode.rotation.x = -0.33;
    box(shell, black, -0.38, h - 0.028, -0.67, 0.291, 0.055, 0.05, 0.018);
    box(shell, trim, -0.38, h - 0.03, -0.67, 0.124, 0.103, 0.075, 0.027);
    for (const x of [-0.38, 0.38]) {
      box(shell, black, x, h - 0.2, 0.14, 0.52, 0.72, 0.214, 0.076);
      box(shell, trim, x, h + 0.278, 0.163, 0.293, 0.235, 0.137, 0.042);
    }
    return { group, glass, shell, panelBody, cabin };
  }
  function dispose(group) {
    const materials = new Set();
    group.traverse((n) => {
      if (!n.isSprite) n.geometry?.dispose();
      if (n.material) materials.add(n.material);
    });
    for (const m of materials) {
      if (m.map && !m.map.userData.keep) m.map.dispose();
      m.dispose();
    }
    group.removeFromParent();
    group.clear();
  }
  return { mesh, grid, paint, solid, box, bar, car, texture, dispose };
})();

const Street = (() => {
  const T = Engine,
    { texture, solid, mesh, box, paint } = Vehicles;
  function build(scene) {
    // Procedural dusk backdrop and tarmac use a fixed seed to avoid changing between renders.
    let seed = 1729;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sky = texture(4096, 512, (ctx, w, h) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      for (const [t, c] of [
        [0, '#142441'],
        [0.38, '#465576'],
        [0.65, '#8f8294'],
        [0.79, '#ecaf93'],
        [1, '#424b60'],
      ])
        gradient.addColorStop(t, c);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      for (let j = 0; j < 3; j++) {
        for (let x = 0; x < w;) {
          const width = Math.round(12 + rand() * 61),
            y = Math.round(393 + 22 * j - rand() ** 2 * 112);
          ctx.fillStyle = ['#595269', '#35384c', '#1c2332'][j];
          ctx.fillRect(x, y, width, h - y);
          for (let a = x + 4; a < x + width - 4; a += 6)
            for (let b = y + 4; b < 485; b += 8)
              if (rand() < 0.25) {
                ctx.fillStyle = rand() < 0.55 ? '#ffe2a880' : '#b5d6ff70';
                ctx.fillRect(a, b, 2, 3);
              }
          x += width + 1;
        }
      }
    });
    const horizon = mesh(
      scene,
      new T.CylinderGeometry(125, 125, 100, 96, 1, true),
      solid(0xffffff, { map: sky, fog: false }),
      0,
      40,
      0,
    );
    const asphalt = texture(512, 512, (ctx, w, h) => {
      const im = ctx.createImageData(w, h);
      for (let i = 0; i < w * h * 4; i += 4) {
        const k = rand() * 20;
        im.data.set([32 + k, 38 + k, 48 + k, 255], i);
      }
      ctx.putImageData(im, 0, 0);
    });
    asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping;
    asphalt.repeat.set(40, 40);
    mesh(scene, new T.PlaneGeometry(240, 240), solid(0xffffff, { map: asphalt }), 0, 0, 0).rotation.x =
      -Math.PI / 2;
    const stripes = texture(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#adbacb';
      for (const i of [-1, 1]) {
        ctx.fillRect(507 + i * 153.6, 0, 10, h * 0.32);
        ctx.fillRect(507 + i * 458, 0, 10, h);
      }
    });
    stripes.wrapT = T.RepeatWrapping;
    stripes.repeat.y = 16;
    mesh(
      scene,
      new T.PlaneGeometry(12, 192),
      solid(0xffffff, { map: stripes, transparent: true, opacity: 0.73, depthWrite: false }),
      0,
      0.003,
      0,
    ).rotation.x = -Math.PI / 2;
    const fences = [];
    const steel = paint(0x3e4d61),
      rail = paint(0x8c98a8),
      reflector = solid(0xffb571);
    for (const i of [-1, 1]) {
      const railGroup = new T.Group();
      scene.add(railGroup);
      fences.push(railGroup);
      box(railGroup, steel, i * 6, 0.22, 0, 0.18, 0.44, 190);
      box(railGroup, rail, i * 6, 0.46, 0, 0.23, 0.045, 190);
      box(railGroup, steel, i * 6, 0.71, 0, 0.12, 0.112, 190);
      for (let z = -72; z < 90; z += 4) {
        box(railGroup, rail, 6 * i, 0.57, z, 0.09, 0.3, 0.075);
        box(railGroup, reflector, 5.93 * i, 0.71, z, 0.032, 0.055, 0.17);
      }
    }
    scene.fog = new T.FogExp2(0x484f63, 0.019);
    scene.add(new T.HemisphereLight(0xddeaff, 0x8d9ab6, 1.55));
    for (const [p, c, i] of [
      [[4, 8, 2], 0xfff7ee, 1.85],
      [[-4, 2, -6], 0xc4daff, 1.34],
    ]) {
      const light = new T.DirectionalLight(c, i);
      light.position.set(...p);
      scene.add(light);
    }
    return function follow(position) {
      horizon.position.x = position.x;
      horizon.position.z = position.z;
      // Remove the near fence when the inspection camera leaves the road.
      fences[0].visible = position.x > -5.84;
      fences[1].visible = position.x < 5.84;
    };
  }
  return { build };
})();
