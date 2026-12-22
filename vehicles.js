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
  const series = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  const mix = (a, b, t) => a + (b - a) * t,
    clamp = (t) => Math.min(1, Math.max(0, t));
  const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
  const bump = (t) => Math.exp(-t * t);
  function stroke(parent, mat, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
    return mesh(
      parent,
      new T.TubeGeometry(curve, Math.max(8, points.length * 2), radius, 6, false),
      mat,
    );
  }
  // Shape-preserving cubic splines keep hood and roof highlights continuous.
  function profile(nodes) {
    const slope = nodes.slice(1).map(([x, y], i) => (y - nodes[i][1]) / (x - nodes[i][0]));
    const tangent = nodes.map((_, i) => {
      const a = slope[i - 1],
        b = slope[i];
      if (!i) return b;
      if (i === slope.length) return a;
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return (u) => {
      let i = 0;
      while (i < nodes.length - 2 && u > nodes[i + 1][0]) i++;
      const [x, y] = nodes[i],
        [x1, y1] = nodes[i + 1],
        h = x1 - x,
        t = clamp((u - x) / h);
      return mix(y, y1, smooth(t)) + h * t * (1 - t) * (tangent[i] * (1 - t) - tangent[i + 1] * t);
    };
  }
  // Analytic dusk sky, road and guardrail highlights on the clear coat.
  // These view-dependent cues are deliberately separate from lamp photometry.
  function finish(color, strength, shine = 115) {
    const mat = paint(color, { specular: 0x414757, shininess: shine });
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 V=normalize(vViewPosition);
        vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float grazing=1.0-max(0.0,dot(V,normal));
        float h=R.y;
        float skyline=.032+.021*sin(R.x*17.0)+.009*sin(R.z*53.0);
        vec3 sky=mix(vec3(.95,.72,.60),vec3(.13,.235,.45),smoothstep(.025,.55,h));
        vec3 road=mix(vec3(.012,.016,.022),vec3(.092,.115,.15),smoothstep(-.5,-.03,h));
        vec3 env=mix(road,sky,smoothstep(skyline-.016,skyline+.018,h));
        env+=vec3(.30,.39,.53)*(1.0-smoothstep(.002,.016,abs(h+.055)));
        env+=vec3(1.,1.09,1.24)*pow(abs(R.x*.77+R.z*.41+h*.49),24.)*.7;
        float k=${strength.toFixed(3)};
        outgoingLight *= mix(.54,1.0,smoothstep(-.48,.15,h));
        outgoingLight += env*(k+(.42+k)*pow(grazing,3.0));
        #include <opaque_fragment>
      `,
      );
    };
    mat.customProgramCacheKey = () => String(strength);
    return mat;
  }
  function wheel(parent, side, x, z, r, kind) {
    const group = new T.Group();
    parent.add(group);
    group.position.set(side * x, r, z);
    group.rotation.y = (side * pi) / 2;
    const tire = paint(0x121419, { specular: 0x10131a }),
      rim = finish(0x242930, 0.09),
      machined = finish(0x9fa9b2, 0.36),
      rubber = paint(0x080a0e, { specular: 0x050505 }),
      rotor = paint(0x4a5057);
    function disc(radius, d, w, mat, n = 56) {
      mesh(group, new T.CylinderGeometry(radius, radius, w, n), mat, 0, 0, d).rotation.x = pi / 2;
    }
    const ring = (radius, d, w, mat) => mesh(group, new T.TorusGeometry(radius, w, 8, 64), mat, 0, 0, d);
    const fraction = kind === 'Pickup' ? 0.616 : kind === 'SUV' ? 0.675 : 0.708;
    const offset = kind === 'Pickup' ? 0.139 : 0.121;
    // Rounded sidewalls and recessed circumferential tread channels.
    const cross = [
      [fraction, 0],
      [0.8, 0.002],
      [0.92, -0.008],
      [0.975, -0.023],
      [1, -0.048],
    ];
    for (let i = 1; i < 5; i++) {
      const d = -0.045 - ((offset * 2 - 0.09) * i) / 5;
      cross.push([1, d + 0.005], [0.981, d + 0.003], [0.981, d - 0.003], [1, d - 0.005]);
    }
    cross.push(
      [1, -offset * 2 + 0.048],
      [0.97, -offset * 2 + 0.016],
      [0.87, -offset * 2],
      [fraction, -offset * 2],
    );
    grid(
      group,
      tire,
      cross.map(([k, d]) =>
        series(80, (t) => [r * k * Math.cos(2 * pi * t), r * k * Math.sin(2 * pi * t), d]),
      ),
    );
    ring(0.9 * r, -0.003, 0.0025, tire);
    ring(0.81 * r, 0.002, 0.002, tire);
    const rr = r * fraction;
    disc(rr, -offset, offset * 1.5, rubber);
    disc(rr * 0.78, -0.051, 0.02, rotor);
    ring(rr * 0.71, -0.04, 0.003, rim);
    ring(rr, -0.002, 0.012, machined);
    ring(rr * 0.943, -0.006, 0.012, rim);
    box(group, paint(0x713934), -0.127, 0.014, -0.029, 0.065, 0.154, 0.035, 0.016);
    const count = kind === 'SUV' ? 6 : kind === 'Pickup' ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * pi) / count;
      const local = (theta, k, d) => [rr * k * Math.cos(a + theta), rr * k * Math.sin(a + theta), d];
      for (const sign of [-1, 1]) {
        const blade = (t, v, d = 0) =>
          local(
            sign * mix(0.08, kind === 'Pickup' ? 0.158 : 0.32, t) +
              v * mix(0.18, kind === 'Pickup' ? 0.096 : 0.055, t),
            0.19 + 0.78 * t,
            0.01 - 0.018 * t + 0.011 * Math.sin(t * pi) + d,
          );
        grid(
          group,
          rim,
          series(10, (t) => [blade(t, -1, -0.032), blade(t, -1), blade(t, 1), blade(t, 1, -0.032)]),
        );
        grid(
          group,
          machined,
          series(10, (t) => [blade(t, -0.75, 0.001), blade(t, 0.47, 0.001)]),
        );
      }
      const [bx, by] = local(0, 0.18, 0);
      mesh(group, new T.CylinderGeometry(0.008, 0.008, 0.013, 6), machined, bx, by, 0.018).rotation.x =
        pi / 2;
    }
    disc(0.245 * rr, 0.001, 0.032, rim);
    disc(0.132 * rr, 0.019, 0.01, machined);
    disc(0.111 * rr, 0.026, 0.005, rim);
  }

  // Each body has its own longitudinal stations in fractions of overall length.
  // Contours are styling approximations, not factory CAD or optical calibration.
  const shapes = {
    Sedan: {
      axle: [0.178, 0.788],
      r: 0.345,
      sill: 0.157,
      belt: [
        [0, 0.684],
        [0.064, 0.785],
        [0.176, 0.847],
        [0.293, 0.839],
        [0.53, 0.884],
        [0.77, 0.97],
        [0.88, 0.973],
        [1, 0.857],
      ],
      canopy: [
        [0, 0.722],
        [0.05, 0.793],
        [0.18, 0.881],
        [0.239, 0.919],
        [0.32, 1.132],
        [0.421, 1.345],
        [0.52, 1.429],
        [0.566, 1.44],
        [0.66, 1.395],
        [0.78, 1.24],
        [0.894, 1.035],
        [0.977, 0.986],
        [1, 0.942],
      ],
      panes: [0.235, 0.425, 0.692, 0.885],
      side: [0.276, 0.845],
      posts: [0.513, 0.741],
      roof: 0.745,
    },
    SUV: {
      axle: [0.185, 0.783],
      r: 0.396,
      sill: 0.206,
      belt: [
        [0, 0.975],
        [0.07, 1.037],
        [0.2, 1.08],
        [0.39, 1.053],
        [0.625, 1.119],
        [0.86, 1.207],
        [1, 1.161],
      ],
      canopy: [
        [0, 1.029],
        [0.075, 1.093],
        [0.257, 1.135],
        [0.323, 1.419],
        [0.401, 1.695],
        [0.47, 1.751],
        [0.6, 1.768],
        [0.807, 1.741],
        [0.89, 1.681],
        [0.97, 1.283],
        [1, 1.192],
      ],
      panes: [0.258, 0.407, 0.894, 0.976],
      side: [0.274, 0.936],
      posts: [0.51, 0.727],
      roof: 0.805,
    },
    Pickup: {
      axle: [0.168, 0.792],
      r: 0.411,
      sill: 0.259,
      belt: [
        [0, 1.117],
        [0.086, 1.214],
        [0.269, 1.222],
        [0.35, 1.133],
        [0.466, 1.192],
        [0.635, 1.246],
        [0.72, 1.25],
        [1, 1.26],
      ],
      canopy: [
        [0, 1.203],
        [0.103, 1.305],
        [0.268, 1.316],
        [0.318, 1.611],
        [0.383, 1.931],
        [0.43, 1.979],
        [0.524, 1.994],
        [0.632, 1.977],
        [0.661, 1.916],
        [0.68, 1.384],
        [0.688, 1.27],
        [1, 1.28],
      ],
      panes: [0.267, 0.387, 0.662, 0.68],
      side: [0.298, 0.653],
      posts: [0.486],
      roof: 0.832,
    },
  };
  function roofProfile(c, type) {
    const nodes = shapes[type].canopy,
      peak = Math.max(...nodes.map((row) => row[1]));
    return profile(nodes.map(([u, z]) => [u, (z * c.roof) / peak]));
  }
  function car(c, type, following = false) {
    const group = new T.Group(),
      shell = new T.Group(),
      cabin = new T.Group(),
      shadows = new T.Group();
    group.add(shell, shadows);
    shell.add(cabin);
    cabin.visible = false;
    const a = c.w / 2,
      b = c.l / 2,
      L = c.l,
      truck = type === 'Pickup',
      sedan = type === 'Sedan',
      suv = type === 'SUV';
    const body = shapes[type],
      { axle, r, sill, panes, posts } = body;
    const enamel = finish(following ? 0xe55a15 : 0xd5dee7, 0.115),
      chrome = finish(0x919caa, 0.35),
      black = paint(0x0b1017, { specular: 0x171c26 }),
      trim = finish(0x242a31, 0.045),
      seam = paint(following ? 0x4a2113 : 0x34414d, { specular: 0x111111 }),
      glass = finish(0x0e1c2c, 0.145, 190),
      tint = finish(0x09101b, 0.165),
      red = solid(0xff2531),
      white = solid(0xe2f5ff);
    glass.transparent = true;
    glass.opacity = 0.83;
    glass.depthWrite = false;
    const shadow = texture(256, 512, (ctx, w, h) => {
      for (let i = 0; i < 45; i++) {
        ctx.fillStyle = 'rgba(0,0,0,.07)';
        ctx.beginPath();
        ctx.roundRect(16 + i * 1.04, 18 + i * 1.27, w - 32 - 2.08 * i, h - 36 - 2.54 * i, 42);
        ctx.fill();
      }
    });
    mesh(
      shadows,
      new T.PlaneGeometry(c.w * 1.55, L * 1.24),
      solid(0xffffff, { map: shadow, depthWrite: false, transparent: true }),
      0,
      0.009,
      0,
    ).rotation.x = -pi / 2;
    const h = profile(body.belt),
      roof = roofProfile(c, type);
    const beltWidth = (u) =>
      a *
      (0.927 +
        0.025 * bump((u - axle[0]) / 0.092) +
        0.028 * bump((u - axle[1]) / 0.112) -
        0.059 * bump(u / 0.038) -
        0.044 * bump((1 - u) / 0.043));
    const endCurve = (x) => 0.065 * x * x + (sedan ? 0.178 : 0.14) * Math.abs(x) ** 7;
    const station = (u, x) =>
      L * u - b + endCurve(x) * (smooth(1 - u / 0.142) - smooth(1 - (1 - u) / 0.14));
    const delta = (u) => Math.max(0.009, roof(u) - h(u));
    const slope = (u) => smooth((delta(u) - 0.025) / (sedan ? 0.511 : truck ? 0.72 : 0.61));
    const edge = (u) => beltWidth(u) * (1 - slope(u)) + a * body.roof * slope(u);
    const crown = (u) => Math.min(0.053, delta(u) * 0.21);
    const deck = (u, t, dy = 0) => {
      const x = t * edge(u),
        hood = smooth((panes[0] - u) / 0.045) * smooth(u / 0.065);
      return [
        x,
        roof(u) -
          crown(u) * t * t +
          dy +
          hood * (sedan ? 0.015 : 0.03) * bump((Math.abs(t) - 0.76) / 0.108),
        station(u, x / a),
      ];
    };
    const sideGlass = (u, v, side, offset = 0) => {
      const x = mix(beltWidth(u), edge(u), v) + 0.018 * Math.sin(pi * v) * slope(u);
      return [side * (x + offset), mix(h(u), roof(u) - crown(u), v), station(u, x / a)];
    };
    function roofSection(from, to, mat, parent = shell) {
      const n = Math.max(4, Math.ceil((to - from) * 160));
      grid(
        parent,
        mat,
        series(n, (t) => series(36, (k) => deck(mix(from, to, t), 2 * k - 1))),
      );
    }
    const [wind, front, back, hatch] = panes;
    roofSection(0, wind, enamel);
    roofSection(wind, front, glass);
    roofSection(front, back, sedan ? tint : enamel);
    roofSection(back, hatch, glass);
    if (!truck) roofSection(hatch, 1, enamel);
    else roofSection(hatch, 0.69, enamel);
    for (const u of panes)
      stroke(
        shell,
        black,
        series(30, (t) => deck(u, 2 * t - 1)),
        0.009,
      );
    for (const side of [-1, 1]) {
      for (const [start, end] of [
        [wind, front],
        [back, hatch],
      ]) {
        grid(
          shell,
          black,
          series(32, (t) => [
            deck(mix(start, end, t), side * 0.966, 0.002),
            deck(mix(start, end, t), side, 0.002),
          ]),
        );
      }
      stroke(
        shell,
        seam,
        series(30, (t) => deck(0.012 + (wind - 0.012) * t, side * (0.64 + t * 0.215), 0.002)),
        0.0035,
      );
    }
    // Flared wheel openings are cut out of the skin. The return lips meet
    // recessed liners so the tires can be seen from the front and behind.
    const clearance = r + (sedan ? 0.036 : 0.058);
    const nearest = (u) => Math.min(...axle.map((k) => Math.abs(u - k))) * L;
    const base = (u) => {
      const d = nearest(u);
      return d >= clearance ? sill : r + Math.sqrt(Math.max(0, clearance ** 2 - d ** 2));
    };
    function skin(u, y, sign, offset = 0) {
      const f = clamp((y - sill) / (h(u) - sill)),
        d = nearest(u),
        flare = bump((Math.hypot(d, Math.max(0, y - r)) - clearance) / 0.089);
      const width =
        beltWidth(u) +
        (0.051 * smooth((1 - f) / 0.22) -
          0.063 * smooth((0.38 - f) / 0.38) -
          0.017 * bump((f - 0.57) / 0.18) +
          0.013 * bump((f - 0.77) / 0.045)) *
          (1 - flare) *
          (0.44 + 0.56 * smooth(Math.min(u, 1 - u) / 0.11));
      const x = mix(width, a, flare);
      return [sign * (x + offset), y, station(u, x / a)];
    }
    const pt = (u, f, sign, offset = 0) => skin(u, mix(sill, h(u), f), sign, offset);
    const stations = series(240, (t) => t);
    for (const k of axle)
      for (const side of [-1, 1]) {
        const end = k + (side * clearance) / L;
        stations.push(end + side * 0.00001, end - side * 0.00001);
        for (let j = 1; j < 32; j++) stations.push(k + (side * clearance * Math.cos((j * pi) / 64)) / L);
      }
    stations.sort((a, b) => a - b);
    const [sf, sr] = body.side;
    for (const side of [-1, 1]) {
      const low = (u) => Math.min(h(u) - 0.002, base(u));
      grid(
        shell,
        enamel,
        stations.map((u) => series(38, (t) => skin(u, mix(low(u), h(u), t), side))),
      );
      grid(
        shell,
        black,
        stations.map((u) => {
          const p = skin(u, low(u), side);
          return [p, [p[0] - side * 0.26, p[1] - 0.016, p[2]]];
        }),
      );
      for (const k of axle) {
        wheel(group, side, a - 0.023, L * k - b, r, type);
        const liner = mesh(
          shell,
          new T.CylinderGeometry(clearance + 0.019, clearance + 0.019, 0.058, 60),
          black,
          side * (a - 0.196),
          r + 0.04,
          L * k - b,
        );
        liner.rotation.z = pi / 2;
        liner.scale.x = (r + 0.04) / (clearance + 0.019);
        grid(
          shell,
          black,
          series(44, (t) => {
            const y = r + clearance * Math.sin(pi * t),
              z = L * k - b + clearance * Math.cos(pi * t);
            return [
              [side * (a - 0.176), y, z],
              [side * (a - 0.176), r * 0.88, z],
            ];
          }),
        );
        const lip = series(76, (t) => {
          const theta = pi * clamp((t - 0.1) / 0.8);
          const below = Math.max(0, Math.abs(t - 0.5) - 0.4) * 10 * (r - sill);
          return [0, 0.009, sedan ? 0.022 : 0.046].map((amount, i) => {
            const d = clearance + amount;
            return skin(
              k + (d * Math.cos(theta)) / L,
              r + d * Math.sin(theta) - below,
              side,
              i === 1 ? 0.009 : 0.003,
            );
          });
        });
        grid(shell, sedan ? enamel : trim, lip);
        stroke(
          shell,
          black,
          lip.map((row) => row[0]),
          0.005,
        );
        const contact = mesh(
          shadows,
          new T.PlaneGeometry(0.36, 0.44),
          solid(0x060707, { map: shadow, depthWrite: false, transparent: true }),
          side * (a - 0.14),
          0.011,
          k * L - b,
        );
        contact.rotation.x = -pi / 2;
      }
      const start = axle[0] + (clearance + 0.016) / L,
        end = axle[1] - (clearance + 0.016) / L;
      grid(
        shell,
        sedan ? enamel : trim,
        series(62, (t) => {
          const u = mix(start, end, t);
          return [
            [side * (a - 0.14), sill - 0.022, u * L - b],
            [side * (a - 0.035), sill - 0.012, u * L - b],
            skin(u, sill + 0.059, side, 0.006),
          ];
        }),
      );
      stroke(
        shell,
        trim,
        series(36, (t) => skin(mix(start, end, t), sill + 0.061, side, 0.005)),
        0.005,
      );
      if (truck) {
        box(shell, black, side * (a - 0.045), 0.211, 0, 0.178, 0.074, L * 0.463, 0.033);
        box(shell, chrome, side * (a + 0.037), 0.209, 0, 0.015, 0.023, L * 0.44, 0.007);
      }
      // Framed, curved glass with a progressively rising belt and broad rear pillars.
      const panel = (lo, hi, mat) => {
        grid(
          shell,
          mat,
          series(Math.ceil((hi - lo) * 160), (t) =>
            series(12, (k) => sideGlass(mix(lo, hi, t), k, side)),
          ),
        );
      };
      panel(0, sf, enamel);
      panel(sr, truck ? 0.69 : 1, enamel);
      const pane = (u, v, extra = 0) => {
        const soft = clamp(Math.min(((u - sf) * L) / 0.14, ((sr - u) * L) / 0.14));
        const height = delta(u) - crown(u);
        const bottom = 0.016 + 0.052 * (1 - Math.sqrt(soft));
        const upper =
          (truck ? 0.076 : 0.053) +
          (1 - soft) ** 2 * 0.067 +
          (sedan ? 0.071 * smooth((u - 0.705) / 0.15) : suv ? 0.038 * smooth((u - 0.8) / 0.135) : 0);
        return sideGlass(
          u,
          mix(Math.min(0.4, bottom / height), Math.max(0.41, 1 - upper / height), v),
          side,
          extra,
        );
      };
      for (const [v, outer] of [
        [0, 0],
        [1, 1],
      ]) {
        grid(
          shell,
          enamel,
          series(112, (t) => {
            const u = mix(sf, sr, t);
            return [sideGlass(u, outer, side), pane(u, v)];
          }),
        );
        const path = series(64, (t) => pane(mix(sf, sr, t), v, 0.002));
        stroke(shell, black, path, 0.013);
        stroke(
          shell,
          sedan ? trim : chrome,
          path.map(([x, y, z]) => [x + side * 0.008, y + (v ? 0.006 : -0.007), z]),
          0.006,
        );
      }
      const cuts = [sf, ...posts, sr];
      for (let i = 1; i < cuts.length; i++) {
        const from = cuts[i - 1],
          to = cuts[i];
        const at = (u, v) => u - (u === posts[0] ? 0.012 : u === posts[1] ? 0.035 : 0) * v;
        const point = (t, v) => pane(mix(at(from, v), at(to, v), t), v);
        grid(
          shell,
          glass,
          series(10, (v) => series(32, (t) => point(t, v))),
        );
        for (const k of [0, 1]) {
          grid(
            shell,
            black,
            series(12, (v) =>
              series(3, (t) => {
                const p = point(
                  k + ((k ? -1 : 1) * t * (i === 1 && !k ? 0.028 : 0.046)) / (L * (to - from)),
                  v,
                );
                p[0] += side * 0.004;
                return p;
              }),
            ),
          );
        }
      }
      stroke(
        shell,
        enamel,
        series(55, (t) => sideGlass(mix(wind, hatch, t), 1, side)),
        0.024,
      );
      // Door shuts follow the pressed shoulder, rear arch and lower sill.
      const shutEnd = posts[1] ?? (truck ? 0.648 : 0.715);
      for (const [i, u] of [sf + 0.022, posts[0], shutEnd].entries()) {
        const path = series(38, (t) => {
          const pos =
            i === 0
              ? u - 0.008 * Math.sin(t * pi)
              : i === 1
                ? u + 0.006 * (1 - t)
                : u - (truck ? 0.008 : 0.062) * smooth((0.83 - t) / 0.48);
          return pt(pos, mix(0.085, 1, t), side, 0.0025);
        });
        stroke(shell, seam, path, 0.0038);
      }
      stroke(
        shell,
        seam,
        series(54, (t) => pt(mix(sf + 0.022, shutEnd - (truck ? 0.008 : 0.062), t), 0.085, side, 0.003)),
        0.0038,
      );
      for (const u of [posts[0] - 0.041, shutEnd - 0.048]) {
        const [x, y, z] = pt(u, 0.802, side);
        box(shell, black, x, y, z, 0.025, 0.041, 0.178, 0.018);
        box(shell, sedan ? trim : enamel, x + side * 0.014, y + 0.003, z, 0.021, 0.029, 0.158, 0.012);
      }
      if (suv)
        stroke(
          shell,
          chrome,
          series(38, (t) => {
            const p = deck(mix(front + 0.017, back - 0.021, t), 0.868 * side);
            p[1] += 0.042 * Math.sin(pi * t) ** 0.4;
            return p;
          }),
          0.022,
        );
      // Wrap lamp bezels, reflectors and lower cladding onto the quarter panels.
      for (const nose of [false, true]) {
        const run = nose ? (sedan ? 0.065 : 0.054) : truck ? 0.035 : 0.081;
        const skinAt = (t, v, d) => pt(nose ? run * t : 1 - run * t, v, side, d);
        const upper = nose ? (sedan ? 0.985 : 0.931) : 0.929;
        const lower = nose ? (sedan ? 0.793 : truck ? 0.457 : 0.687) : truck ? 0.433 : 0.675;
        const wedge = (mat, top, bottom, length, depth) => {
          grid(
            shell,
            mat,
            series(24, (t) => {
              const k = 1 - t ** 1.7,
                mid = top - 0.029;
              return series(5, (f) => skinAt(t * length, mix(mid, mix(bottom, top, f), k), depth));
            }),
          );
        };
        wedge(black, upper, lower, 1, 0.005);
        wedge(nose ? solid(0xe78c36) : red, upper - 0.029, upper - 0.079, 0.816, 0.011);
        if (!nose) wedge(red, lower + 0.081, lower + 0.034, 0.46, 0.008);
        const last = (nose ? axle[0] : 1 - axle[1]) - (clearance + 0.009) / L;
        const border = nose ? 0.079 : truck ? 0.19 : 0.147;
        grid(
          shell,
          trim,
          series(32, (t) =>
            series(6, (f) => skinAt((t * last) / run, f * border * (1 - 0.34 * t), 0.004)),
          ),
        );
        stroke(
          shell,
          seam,
          series(26, (t) => skinAt((t * last) / run, border * (1 - 0.34 * t) + 0.034, 0.003)),
          0.003,
        );
      }
      if (truck) {
        const [x, y, z] = pt(0.283, 0.715, side);
        box(shell, trim, x, y, z, 0.041, 0.104, 0.151, 0.019);
        box(shell, chrome, x + side * 0.021, y + 0.013, z, 0.008, 0.012, 0.115);
      }
      if (following) {
        const y = c.sideHeight,
          z = -0.23 - c.sideAhead;
        bar(
          shell,
          black,
          [side * (a - 0.11), y - 0.127, z - 0.06],
          [side * c.pivotX, y - 0.026, z],
          0.027,
        );
        const cap = mesh(shell, new T.SphereGeometry(1, 24, 14), enamel, side * c.pivotX, y, z);
        cap.scale.set(0.115, 0.073, 0.085);
      }
    }
    // Open box, ribbed bed liner, wheel tubs and tailgate.
    if (truck) {
      const z0 = 0.19 * L,
        z1 = b - 0.137,
        mid = (z0 + z1) / 2,
        len = z1 - z0;
      box(shell, black, 0, 0.811, mid, 1.86, 0.072, len, 0.02);
      for (let i = -10; i <= 10; i++) box(shell, trim, i * 0.077, 0.848, mid, 0.028, 0.018, len, 0.007);
      for (const sign of [-1, 1]) {
        const z = sign < 0 ? z0 : z1;
        box(shell, sign < 0 ? enamel : trim, 0, 1.035, z, 1.684, 0.47, 0.072, 0.021);
        box(shell, black, sign * 0.83, 0.867, L * (axle[1] - 0.5), 0.32, 0.206, 0.862, 0.092);
        grid(
          shell,
          enamel,
          series(54, (t) => {
            const u = mix(0.69, 1, t),
              p = sideGlass(u, 0, sign);
            return [p, [sign * 0.855, h(u) + 0.018, p[2]], [sign * 0.855, 0.832, p[2]]];
          }),
        );
        box(shell, trim, sign * 0.91, 1.273, mid, 0.146, 0.038, len, 0.016);
        stroke(
          shell,
          seam,
          series(28, (t) => pt(0.696, t, sign, 0.003)),
          0.006,
        );
      }
      box(shell, black, 0, 1.042, z1 - 0.03, 1.641, 0.4, 0.019);
      box(shell, trim, 0, 1.271, z1 + 0.008, 1.71, 0.038, 0.147, 0.018);
      box(shell, enamel, 0, 1.016, z0 - 0.02, 1.874, 0.51, 0.07, 0.023);
      box(shell, black, 0, 1.215, b - 0.1, 1.698, 0.098, 0.108, 0.02);
      box(shell, red, 0, 1.922, L * 0.164, 0.386, 0.033, 0.023, 0.008);
    }
    box(shell, black, 0, sill + 0.03, 0, c.w * 0.68, 0.125, L - 0.184, 0.04);
    // Fascia patches are sampled on the same rounded nose and tail surfaces
    // as the panels beneath them. Both lights wrap around the corners.
    for (const u of [0, 1]) {
      const dir = u ? 1 : -1;
      const face = (x, f, d = 0) => {
        const side = pt(u, f, 1);
        const px = x * side[0];
        const y = mix(side[1], roof(u) - crown(u) * x * x, f ** 4);
        const curvature =
          (1 - x ** 4) *
          (0.024 * bump((f - 0.46) / 0.153) -
            0.034 * smooth(1 - f / 0.16) +
            0.009 * bump((f - 0.89) / 0.069));
        return [px, y, station(u, px / a) + dir * (curvature + d)];
      };
      grid(
        shell,
        enamel,
        series(42, (v) => series(68, (t) => face(t * 2 - 1, v))),
      );
      const patch = (mat, corners, depth = 0.006) => {
        const [p, q, r, s] = corners;
        grid(
          shell,
          mat,
          series(9, (v) =>
            series(28, (t) =>
              face(...p.map((x, i) => mix(mix(x, q[i], t), mix(s[i], r[i], t), v)), depth),
            ),
          ),
        );
      };
      const stripe = (mat, x0, x1, y0, y1, d = 0.011) =>
        patch(
          mat,
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ],
          d,
        );
      const strip = (mat, points, r = 0.006, d = 0.016) =>
        stroke(
          shell,
          mat,
          points.map(([x, y]) => face(x, y, d)),
          r,
        );
      const corner = (mat, sign, path, d) =>
        patch(
          mat,
          path.map(([x, y]) => [sign * x, y]),
          d,
        );
      stripe(trim, -0.947, 0.947, 0, 0.085);
      strip(
        black,
        [
          [-0.946, 0.07],
          [-0.58, 0.065],
          [0, 0.058],
          [0.58, 0.065],
          [0.946, 0.07],
        ],
        0.012,
      );
      if (!u) {
        // Distinct low nose, upright mesh grille and full-width truck light bar.
        const w = sedan ? 0.539 : 0.584;
        patch(black, [
          [-w - 0.08, 0.079],
          [w + 0.08, 0.079],
          [w, 0.272],
          [-w, 0.272],
        ]);
        for (const f of [0.109, 0.155, 0.201, 0.246]) stripe(trim, -w, w, f, f + 0.009, 0.015);
        if (!sedan) {
          const a0 = truck ? 0.644 : 0.575;
          const vertices = [
            [-a0 + 0.122, 0.377],
            [a0 - 0.122, 0.377],
            [a0, 0.859],
            [-a0, 0.859],
          ];
          patch(trim, vertices, 0.009);
          if (suv) {
            for (let j = 0; j < 8; j++) {
              const y = 0.398 + j * 0.055;
              stripe(black, -0.445 - j * 0.013, 0.445 + j * 0.013, y, y + 0.047, 0.012);
              for (let k = -6; k <= 6; k++)
                stripe(
                  chrome,
                  k * 0.068 + (j % 2) * 0.024,
                  k * 0.068 + (j % 2) * 0.024 + 0.037,
                  y + 0.028,
                  y + 0.038,
                  0.015,
                );
            }
          } else
            for (let j = 0; j < 5; j++)
              stripe(
                black,
                -0.505 - j * 0.018,
                0.505 + j * 0.018,
                0.429 + j * 0.085,
                0.45 + j * 0.085,
                0.014,
              );
          strip(
            chrome,
            [
              [-a0, 0.867],
              [-a0 + 0.044, 0.577],
              [-a0 + 0.126, 0.381],
              [0, 0.37],
              [a0 - 0.126, 0.381],
              [a0 - 0.044, 0.577],
              [a0, 0.867],
            ],
            0.013,
          );
          stripe(truck ? white : chrome, -a0, a0, 0.841, 0.879, 0.023);
          stripe(trim, -0.117, 0.117, 0.552, 0.665, 0.031);
          stripe(chrome, -0.071, 0.071, 0.598, 0.616, 0.039);
        } else
          strip(
            seam,
            [
              [-0.695, 0.968],
              [-0.538, 0.9],
              [-0.34, 0.854],
              [0, 0.843],
              [0.34, 0.854],
              [0.538, 0.9],
              [0.695, 0.968],
            ],
            0.0033,
          );
        for (const sign of [-1, 1]) {
          const outer = sedan
            ? [
                [0.543, 0.688],
                [0.956, 0.806],
                [0.997, 0.982],
                [0.666, 0.904],
              ]
            : truck
              ? [
                  [0.63, 0.467],
                  [0.983, 0.51],
                  [0.985, 0.88],
                  [0.627, 0.869],
                ]
              : [
                  [0.547, 0.644],
                  [0.98, 0.708],
                  [0.99, 0.889],
                  [0.576, 0.852],
                ];
          corner(black, sign, outer, 0.016);
          const line = sedan
            ? [
                [0.574, 0.747],
                [0.688, 0.779],
                [0.84, 0.82],
                [0.972, 0.928],
              ]
            : truck
              ? [
                  [0.601, 0.857],
                  [0.803, 0.862],
                  [0.919, 0.836],
                  [0.939, 0.58],
                  [0.79, 0.529],
                  [0.663, 0.528],
                ]
              : [
                  [0.581, 0.829],
                  [0.771, 0.85],
                  [0.926, 0.846],
                  [0.926, 0.778],
                  [0.714, 0.742],
                ];
          strip(
            following ? chrome : white,
            line.map(([x, y]) => [sign * x, y]),
            truck ? 0.021 : 0.012,
            0.031,
          );
          if (!following) {
            const y = sedan ? 0.835 : truck ? 0.708 : 0.755;
            for (let j = 0; j < 3; j++) {
              const x = 0.681 + 0.059 * j;
              stripe(
                j === 1 ? white : chrome,
                sign * x,
                sign * (x + 0.047),
                y - 0.031,
                y + 0.027,
                0.032,
              );
            }
          }
          const m = sedan ? 0.85 : 0.863;
          corner(
            black,
            sign,
            [
              [0.713, 0.121],
              [0.934, 0.157],
              [0.97, 0.469],
              [0.795, 0.413],
            ],
            0.01,
          );
          for (let i = 0; i < 3; i++)
            stripe(
              trim,
              sign * (m - 0.06 + i * 0.013),
              sign * (m + 0.052 + i * 0.016),
              0.212 + i * 0.05,
              0.229 + i * 0.05,
              0.016,
            );
          strip(
            chrome,
            [
              [sign * 0.774, 0.188],
              [sign * 0.902, 0.228],
              [sign * 0.934, 0.389],
            ],
            0.008,
          );
        }
        if (!sedan) stripe(chrome, -0.682, 0.682, 0.043, 0.078, 0.02);
      } else {
        stripe(black, -0.932, 0.932, 0.022, 0.188);
        stripe(trim, -0.538, 0.538, 0.032, 0.16, 0.019);
        if (!sedan) stripe(chrome, -0.76, 0.76, 0.12, 0.164, 0.026);
        const plateY = truck ? 0.21 : 0.445;
        patch(seam, [
          [-0.289, plateY - 0.026],
          [0.289, plateY - 0.026],
          [0.335, plateY + 0.198],
          [-0.335, plateY + 0.198],
        ]);
        stripe(black, -0.23, 0.23, plateY, plateY + 0.169, 0.017);
        stripe(chrome, -0.208, 0.208, plateY + 0.011, plateY + 0.151, 0.024);
        stripe(trim, -0.125, 0.125, plateY + 0.067, plateY + 0.087, 0.029);
        strip(
          seam,
          [
            [-0.697, 0.934],
            [-0.693, 0.596],
            [-0.608, 0.322],
            [0, 0.307],
            [0.608, 0.322],
            [0.693, 0.596],
            [0.697, 0.934],
          ],
          0.004,
        );
        stripe(trim, -0.721, 0.721, 0.712, 0.791, 0.014);
        if (!sedan) stripe(red, -0.727, 0.727, 0.739, 0.773, 0.025);
        for (const k of [-1, 1]) {
          corner(
            black,
            k,
            truck
              ? [
                  [0.743, 0.421],
                  [0.966, 0.44],
                  [0.997, 0.941],
                  [0.753, 0.929],
                ]
              : [
                  [0.396, 0.69],
                  [0.943, 0.624],
                  [0.989, 0.884],
                  [0.451, 0.842],
                ],
            0.022,
          );
          const lamp = truck
            ? [
                [0.742, 0.752],
                [0.84, 0.752],
                [0.919, 0.849],
                [0.924, 0.506],
                [0.808, 0.487],
              ]
            : [
                [0.431, 0.758],
                [0.695, 0.769],
                [0.914, 0.784],
                [0.924, 0.737],
                [0.826, 0.7],
              ];
          strip(
            red,
            lamp.map(([x, y]) => [x * k, y]),
            truck ? 0.028 : 0.019,
            0.036,
          );
          stripe(red, k * 0.692, k * 0.897, 0.216, 0.247, 0.016);
          if (!truck)
            strip(
              red,
              [
                [k * 0.606, 0.824],
                [k * 0.732, 0.823],
                [k * 0.936, 0.842],
              ],
              0.008,
              0.034,
            );
        }
        if (truck) stripe(black, -0.164, 0.164, 0.886, 0.98, 0.02);
      }
    }
    if (suv) {
      box(shell, enamel, 0, c.roof - 0.073, L * 0.401, 1.602, 0.053, 0.268, 0.026);
      box(shell, red, 0, c.roof - 0.081, L * 0.43, 0.56, 0.024, 0.013, 0.006);
    }
    {
      const height = c.sideHeight - 0.117;
      const start = -1.18,
        h = height;
      // Visible trim, seats and instrument panel sit within the shell.
      box(shell, black, 0, 0.21, 0, 1.62, 0.085, 2.68, 0.038);
      for (const side of [-1, 1]) {
        box(cabin, black, side * (a - 0.093), h * 0.53, 0.092, 0.113, h * 0.882, 2.45, 0.048);
        box(cabin, trim, side * (a - 0.144), h - 0.183, -0.151, 0.088, 0.055, 0.889, 0.025);
        box(shell, black, side * 0.398, h - 0.214, 0.154, 0.51, 0.739, 0.195, 0.086).rotation.x = 0.14;
        box(shell, trim, side * 0.398, h + 0.226, 0.193, 0.268, 0.212, 0.145, 0.066).rotation.x = 0.114;
        for (const k of [-1, 1])
          bar(
            shell,
            chrome,
            [side * 0.398 + k * 0.061, h + 0.106, 0.17],
            [side * 0.398 + k * 0.061, h + 0.201, 0.17],
            0.008,
          );
        box(shell, black, side * 0.398, h - 0.41, -0.095, 0.496, 0.165, 0.494, 0.062);
      }
      box(shell, black, 0, h - 0.206, 0.93, 1.51, 0.617, 0.241, 0.095);
      box(shell, trim, 0, h - 0.472, -0.232, 0.215, 0.302, 1.186, 0.053);
      grid(
        cabin,
        black,
        series(15, (t) =>
          series(30, (i) => {
            const u = i * 2 - 1,
              p = deck(wind, u);
            return [
              p[0],
              mix(p[1] - 0.005, h - 0.02, t) - 0.021 * Math.sin(t * pi),
              mix(p[2], -0.969, t),
            ];
          }),
        ),
      );
      box(shell, black, 0, h - 0.148, start + 0.014, c.w * 0.862, 0.321, 0.587, 0.102);
      box(shell, trim, 0, h - 0.123, start + 0.304, c.w * 0.834, 0.079, 0.044, 0.015);
      box(shell, chrome, 0, h - 0.117, start + 0.321, c.w * 0.814, 0.009, 0.011);
      const screen = texture(512, 300, (ctx, w, height) => {
        ctx.fillStyle = '#101923';
        ctx.fillRect(0, 0, w, height);
        ctx.strokeStyle = '#2f4150';
        ctx.lineWidth = 4;
        for (let i = -3; i < 16; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 55, -5);
          ctx.lineTo(i * 55 - 132, 300);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * 42);
          ctx.lineTo(w, i * 42 + 186);
          ctx.stroke();
        }
        ctx.fillStyle = '#172e42';
        ctx.fillRect(0, 0, 127, height);
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#52bddf';
        ctx.beginPath();
        ctx.moveTo(214, 300);
        ctx.lineTo(320, 59);
        ctx.lineTo(461, 109);
        ctx.stroke();
        ctx.fillStyle = '#c4e0eb';
        ctx.font = 'bold 42px system-ui';
        ctx.fillText('P', 42, 69);
        ctx.font = '22px system-ui';
        ctx.fillText('0 km/h', 24, 113);
        ctx.fillStyle = '#08111c';
        ctx.fillRect(0, 249, w, 51);
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i === 2 ? '#60e4e2' : '#aec3d8';
          ctx.beginPath();
          ctx.arc(39 + i * 62, 274, 9, 0, 2 * pi);
          ctx.fill();
        }
      });
      box(shell, black, 0, h - 0.029, -0.858, 0.322, 0.202, 0.035, 0.015);
      mesh(
        shell,
        new T.PlaneGeometry(0.302, 0.182),
        solid(0xffffff, { map: screen }),
        0,
        h - 0.029,
        -0.839,
      );
      box(shell, black, -0.38, h + 0.004, -0.988, 0.408, 0.137, 0.242, 0.059);
      for (const x of [-0.465, -0.295]) {
        mesh(shell, new T.TorusGeometry(0.047, 0.003, 6, 48), solid(0x80bde5), x, h + 0.013, -0.863);
        bar(shell, white, [x, h + 0.013, -0.861], [x - 0.029, h + 0.034, -0.861], 0.002);
      }
      const steering = new T.Group();
      shell.add(steering);
      steering.position.set(-0.38, h - 0.077, -0.693);
      steering.rotation.x = -0.348;
      mesh(steering, new T.TorusGeometry(0.172, 0.019, 12, 60), black);
      box(steering, trim, 0, -0.017, 0, 0.298, 0.05, 0.036, 0.017);
      for (const k of [-1, 1]) {
        bar(steering, chrome, [0, -0.03, 0], [k * 0.041, -0.165, 0], 0.009);
        box(steering, black, k * 0.112, -0.017, 0.018, 0.062, 0.043, 0.026, 0.011);
        for (let j = -1; j <= 1; j++)
          box(steering, chrome, k * 0.112 + j * 0.012, -0.017, 0.032, 0.007, 0.011, 0.004, 0.002);
      }
      box(steering, black, 0, -0.02, 0.017, 0.154, 0.119, 0.077, 0.036);
      box(steering, chrome, 0, -0.011, 0.056, 0.046, 0.009, 0.004, 0.002);
    }
    // Terminate the stem at the inner surface of the windshield.
    let lo = wind,
      hi = front;
    for (let j = 0; j < 16; j++) {
      const u = (lo + hi) / 2;
      if (roof(u) < c.insideHeight + 0.054) lo = u;
      else hi = u;
    }
    const anchor = deck(hi, 0, -0.005);
    return { group, shell, cabin, glass, enamel, anchor, shadows };
  }
  function lightRig(scene) {
    scene.add(new T.HemisphereLight(0xddeaff, 0x8d9ab6, 1.55));
    for (const [p, c, i] of [
      [[4, 8, 2], 0xfff7ee, 1.85],
      [[-4, 2, -6], 0xc4daff, 1.34],
    ]) {
      const light = new T.DirectionalLight(c, i);
      light.position.set(...p);
      scene.add(light);
    }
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
  return { mesh, grid, paint, finish, solid, box, bar, car, texture, dispose, roofProfile, lightRig };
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
    Vehicles.lightRig(scene);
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
