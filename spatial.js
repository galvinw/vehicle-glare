// Sample the same clipped optical surface as the driver previews. Return a
// triangulated envelope around open cells, keeping different exits separate.
const SpatialMath = ((O) => {
  const xyz = (p) => [p.x, p.z, p.y];
  function surface(m, nu = 32, nv = 18) {
    return Array.from({ length: nv + 1 }, (_, j) =>
      Array.from({ length: nu + 1 }, (_, i) => {
        const x = (2 * i) / nu - 1,
          y = (2 * j) / nv - 1;
        const scale =
          m.side && (x || y) ? Math.max(Math.abs(x), Math.abs(y)) / Math.pow(x ** 6 + y ** 6, 1 / 6) : 1;
        const u = (x * scale) / 2,
          v = (y * scale) / 2;
        return { ...O.ray(m, u * m.width, v * m.height), uv: [0.5 + u, 0.5 + v] };
      }),
    );
  }
  function envelope(m, samples, far) {
    const faces = [],
      lines = [];
    const points = samples.map((row) =>
      row.map(({ p, d, open }) => {
        const length = Math.min(far, d.z < 0 ? -p.z / d.z : Infinity);
        return { p: xyz(p), q: xyz(O.add(p, d, length)), exit: open ? O.opening(m, p, d) : null };
      }),
    );
    const cells = points.slice(1).map((row, j) =>
      row.slice(1).map((v, i) => {
        const corners = [points[j][i], points[j][i + 1], v, row[i]];
        return corners.every((v) => v.exit !== null && v.exit === corners[0].exit) ? corners : null;
      }),
    );
    cells.forEach((row, j) =>
      row.forEach((cell, i) => {
        if (!cell) return;
        const adjacent = [cells[j - 1]?.[i], row[i + 1], cells[j + 1]?.[i], row[i - 1]];
        const [a, b, c, d] = cell.map((v) => v.q);
        faces.push(a, b, c, a, c, d);
        const edges = adjacent.map((other) => !other);
        for (let k = 0; k < 4; k++)
          if (edges[k]) {
            const a = cell[k],
              b = cell[(k + 1) % 4];
            faces.push(a.p, b.p, b.q, a.p, b.q, a.q);
            lines.push(a.q, b.q);
            if (edges[(k + 3) % 4]) lines.push(a.p, a.q);
          }
      }),
    );
    return { faces, lines };
  }
  // Use the projected bounding corners for both portrait and wide views.
  function fit(corners, yaw, elevation, fov, aspect) {
    const sx = Math.sin(yaw),
      cx = Math.cos(yaw),
      sy = Math.sin(elevation),
      cy = Math.cos(elevation);
    const tangent = Math.tan((fov * Math.PI) / 360);
    return Math.max(
      ...corners.map(([x, y, z]) => {
        const lateral = x * cx - z * sx,
          forward = x * sx + z * cx;
        return (
          forward * cy +
          y * sy +
          Math.max(Math.abs(lateral) / (0.82 * aspect), Math.abs(y * cy - forward * sy) / 0.71) / tangent
        );
      }),
    );
  }
  return { xyz, surface, envelope, fit };
})(typeof module !== 'undefined' ? require('./model.js') : Optics);
if (typeof module !== 'undefined') module.exports = SpatialMath;

const Spatial =
  typeof document === 'undefined'
    ? null
    : (() => {
        const T = Engine,
          { box, bar, paint, mesh, solid, grid, dispose, texture } = Vehicles;
        const { xyz, surface, envelope, fit } = SpatialMath;
        const by = (id) => document.getElementById(id),
          canvas = by('space'),
          road = by('road');
        const buttons = [...document.querySelectorAll('[data-camera]')],
          dropdown = by('camera');
        const colors = [0x57e2cf, 0x71abff, 0xb892ff],
          pi = Math.PI;
        const presets = {
          orbit: [-2.18, 0.4],
          left: [-pi / 2, 0.074],
          right: [pi / 2, 0.074],
          rear: [0, 0.102],
          front: [pi, 0.102],
          driver: [0, 0],
        };
        const scene = new T.Scene(),
          camera = new T.PerspectiveCamera(36, 1, 0.014, 280);
        const aim = new T.Vector3(),
          pointers = new Map(),
          textures = [];
        let forward = false,
          bulbs,
          ground,
          groundKey;
        let mode = 'map',
          yaw = 0,
          elevation = 0,
          scale = 1,
          both = false,
          renderer,
          street,
          redraw,
          model,
          follower,
          followingType,
          overlays,
          vehicle,
          settings,
          result,
          mirrorIndex;
        const isMap = () => mode === 'map',
          seated = () => mode === 'driver';
        function initialize() {
          if (renderer) return true;
          try {
            renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
          } catch (error) {
            by('cameraError').hidden = false;
            dropdown.value = 'map';
            return false;
          }
          street = Street.build(scene);

          for (const c of document.querySelectorAll('#previews canvas')) {
            const t = new T.CanvasTexture(c);
            t.colorSpace = T.SRGBColorSpace;
            t.userData.keep = true;
            textures.push(t);
          }
          canvas.addEventListener('webglcontextrestored', () => redraw());
          return true;
        }
        function addMirror(m, active) {
          const samples = surface(m, 48, 24),
            data = samples.map((row) => row.map((v) => xyz(v.p)));
          const color = colors[m.i],
            rim = solid(active ? color : 0x394451),
            dark = paint(0x131b26);
          let mat = seated()
            ? solid(0xffffff, { map: textures[m.i] })
            : Vehicles.finish(0x466078, 0.43, 180);
          if (seated()) textures[m.i].needsUpdate = true;
          else if (m.reflection) {
            mat.dispose();
            const map = new T.CanvasTexture(m.reflection.canvas);
            map.colorSpace = T.SRGBColorSpace;
            mat = solid(0xffffff, { map });
          }
          const face = grid(overlays, mat, data, true);
          face.geometry.setAttribute(
            'uv',
            new T.Float32BufferAttribute(
              samples.flat().flatMap((q) => q.uv),
              2,
            ),
          );
          const perimeter = [
            ...data[0],
            ...data.slice(1).map((row) => row.at(-1)),
            ...data.at(-1).slice(0, -1).reverse(),
            ...data
              .slice(0, -1)
              .reverse()
              .map((row) => row[0]),
          ];
          const center = xyz(m.center),
            normal = xyz(m.n);
          const ring = (scale, depth) =>
            perimeter.map((p) =>
              p.map((value, k) => center[k] + scale * (value - center[k]) - depth * normal[k]),
            );
          const gasket = ring(1.016, -0.001),
            ridge = ring(1.042, -0.002);
          grid(overlays, dark, [perimeter, gasket]);
          grid(overlays, rim, [gasket, ridge]);
          const outer = ring(m.side ? 1.164 : 1.075, 0.012);
          grid(overlays, dark, [ridge, ring(1.068, -0.001), ring(m.side ? 1.141 : 1.066, 0.004), outer]);
          const band = ring(m.side ? 1.166 : 1.077, 0.03);
          grid(overlays, paint(0x222937), [outer, band]);
          const cap = ring(m.side ? 1.164 : 1.064, 0.033);
          grid(overlays, paint(0x080d15), [band, cap]);
          const shell = Array.from({ length: 17 }, (_, j) => {
            const theta = (j * pi) / 32;
            return ring(
              (m.side ? 1.164 : 1.064) * Math.cos(theta),
              0.033 + (m.side ? 0.067 : 0.009) * Math.sin(theta),
            );
          });
          grid(overlays, m.side ? Vehicles.finish(0xc6d2df, 0.135) : dark, shell);
          const mount = m.side
            ? [m.side * (m.car.w / 2 - 0.072), m.car.sideHeight - 0.16, m.y - 0.036]
            : model.anchor;
          const stem = Optics.add(
            Optics.add(m.center, m.n, -0.023),
            m.w,
            (m.side ? -1 : 1) * m.height * 0.48,
          );
          const elbow = [stem.x, stem.z + (m.side ? -0.055 : 0.004), stem.y];
          const rod = m.side ? 0.018 : 0.009;
          if (m.side) {
            const base = mesh(overlays, new T.SphereGeometry(1, 24, 16), dark, ...mount);
            base.scale.set(0.058, 0.048, 0.089);
            const arm = Array.from({ length: 15 }, (_, j) => {
              const t = j / 14;
              const mid = mount.map(
                (x, k) => (1 - t) ** 2 * x + 2 * t * (1 - t) * elbow[k] + t * t * xyz(stem)[k],
              );
              const width = 0.048 - 0.022 * Math.sin(pi * t);
              return Array.from({ length: 21 }, (_, k) => {
                const angle = (pi * k) / 10;
                return [
                  mid[0] - m.side * t * 0.021 * Math.cos(angle),
                  mid[1] + 0.02 * (1 - t) * Math.cos(angle),
                  mid[2] + width * Math.sin(angle),
                ];
              });
            });
            grid(overlays, dark, arm);
          } else {
            bar(overlays, dark, xyz(stem), elbow, rod);
            bar(overlays, dark, elbow, mount, rod);
          }
          if (!m.side) box(overlays, dark, ...mount, 0.079, 0.041, 0.035, 0.016);
          if (!m.side) mesh(overlays, new T.SphereGeometry(rod, 10, 8), dark, ...elbow);
          if (!active || seated() || !settings.layers.coverage) return;
          const { faces, lines } = envelope(m, samples, Math.max(12, settings.behind + 3));
          if (!faces.length) return;
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.Float32BufferAttribute(faces.flat(), 3));
          mesh(overlays, g, solid(color, { transparent: true, opacity: 0.098, depthWrite: false }));
          const edges = new T.BufferGeometry();
          edges.setAttribute('position', new T.Float32BufferAttribute(lines.flat(), 3));
          overlays.add(
            new T.LineSegments(
              edges,
              new T.LineBasicMaterial({ color, transparent: true, opacity: 0.66, depthWrite: false }),
            ),
          );
        }
        // A depth-tested luminous fringe on the exterior lamp faces. Use
        // photometry in the direction of this camera, separate from eye lux.
        let halo;
        const flares = [];
        function lampGlow(l) {
          if (!halo) {
            halo = texture(128, 128, (ctx) => {
              const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
              for (const [r, a] of [
                [0, 1],
                [0.11, 0.95],
                [0.24, 0.47],
                [0.45, 0.19],
                [0.7, 0.06],
                [1, 0],
              ])
                g.addColorStop(r, 'rgba(255,224,163,' + a + ')');
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, 128, 128);
            });
            halo.userData.keep = true;
          }
          const sprite = new T.Sprite(
            new T.SpriteMaterial({
              map: halo,
              transparent: true,
              blending: T.AdditiveBlending,
              depthWrite: false,
            }),
          );
          sprite.position.set(l.x, l.z, l.y - 0.035);
          bulbs.add(sprite);
          flares.push({ l, sprite });
        }
        function updateFlares() {
          for (const { l, sprite } of flares) {
            const dir = camera.position.clone().sub(sprite.position).normalize();
            sprite.visible = dir.z < 0;
            if (!sprite.visible) continue;
            const cd = Optics.candela(l, dir.x, dir.z, dir.y);
            // No extrapolated beam value outside measured angles.
            const strength = cd === null ? 0 : Math.log1p(cd / 120);
            sprite.scale.setScalar(0.65 + 0.19 * strength);
            sprite.material.opacity = Math.min(1.2, 0.68 + 0.18 * strength) * Math.sqrt(-dir.z);
          }
        }
        function lighting(s, r) {
          flares.length = 0;
          bulbs = new T.Group();
          overlays.add(bulbs);
          for (const l of r.lamps) {
            const bulb = solid(l.beam && l.gain ? 0xfffbed : 0x657182);
            if (l.beam && l.gain) lampGlow(l);
            box(bulbs, paint(0x111720), l.x, l.z, l.y + 0.042, 0.222, 0.115, 0.113, 0.016);
            box(bulbs, bulb, l.x, l.z, l.y - 0.016, Optics.lampW, Optics.lampH, 0.009);
          }
          if (!seated()) {
            mesh(overlays, new T.SphereGeometry(0.044, 20, 12), solid(0xffcf64), ...xyz(r.views[0].eye));
            if (s.layers.paths && s.beam)
              for (const m of r.views)
                for (const { hit, lux } of m.paths) {
                  if (!hit || lux === 0) continue;
                  const line = solid(lux === null ? 0xe4acff : 0xffcd59);
                  bar(overlays, line, xyz(hit.source), xyz(hit.p), 0.011);
                  bar(overlays, line, xyz(hit.p), xyz(m.eye), 0.008);
                }
          }
          const key = [
            s.vehicle,
            s.following,
            s.aim,
            s.pitch,
            s.height,
            s.beam,
            s.offset,
            s.behind,
            s.outputScale,
          ].join('/');
          if (key === groundKey) return;
          groundKey = key;
          if (ground) {
            dispose(ground);
            ground = null;
          }
          if (!s.beam || !s.outputScale) return;
          // Ground illuminance, compressed for display. The plan view supports
          // arbitrary horizontal sections and marks unmeasured regions separately.
          const z = r.lamps[0].y,
            length = 32;
          const map = texture(128, 256, (ctx, w, h) => {
            const img = ctx.createImageData(w, h);
            for (let j = 0; j < h; j++)
              for (let i = 0; i < w; i++) {
                const { total } = Trace.illuminance(
                  r,
                  12 * ((i + 0.5) / w - 0.5),
                  z - length * (1 - (j + 0.5) / h),
                  0,
                  true,
                );
                img.data.set([255, 229, 182, Math.min(136, Math.log1p(total) * 33)], 4 * (j * w + i));
              }
            ctx.putImageData(img, 0, 0);
          });
          ground = mesh(
            scene,
            new T.PlaneGeometry(12, length),
            solid(0xffffff, { map, transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
            0,
            0.006,
            z - length / 2,
          );
          ground.rotation.x = -pi / 2;
        }
        function sync(s, r) {
          settings = s;
          result = r;
          if (vehicle !== s.vehicle) {
            if (model) dispose(model.group);
            model = Vehicles.car(r.car, s.vehicle);
            scene.add(model.group);
            vehicle = s.vehicle;
          }
          if (s.following !== followingType) {
            if (follower) dispose(follower.group);
            follower = Vehicles.car(r.following, s.following, true);
            scene.add(follower.group);
            followingType = s.following;
          }
          follower.group.position.set(s.offset, 0, s.behind);
          const cut = by('xray').checked && !seated();
          model.cabin.visible = seated();
          model.shell.traverse((n) => {
            if (!n.material) return;
            const glass = n.material === model.glass;
            n.material.visible = !(glass && seated());
            n.material.transparent = cut || glass;
            n.material.opacity = cut ? 0.13 : glass ? 0.81 : 1;
            n.material.depthWrite = !cut && !glass;
          });
          if (overlays) dispose(overlays);
          overlays = new T.Group();
          scene.add(overlays);
          r.views.forEach((m) => addMirror(m, m.i === s.active));
          lighting(s, r);
          if (seated() && mirrorIndex !== s.active) home();
          mirrorIndex = s.active;
          draw();
        }
        function draw() {
          if (isMap() || !result) return;
          const w = canvas.clientWidth,
            h = canvas.clientHeight;
          if (!w || !h) return;
          const ratio = Math.min(2, window.devicePixelRatio);
          if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
            renderer.setPixelRatio(ratio);
            renderer.setSize(w, h, false);
          }
          camera.aspect = w / h;
          const m = result.views[settings.active],
            c = result.car;
          if (seated()) {
            camera.position.set(...xyz(m.eye));
            const dir = aim.set(...xyz(m.center)).sub(camera.position);
            const theta = (forward ? 0 : Math.atan2(dir.x, -dir.z)) + yaw;
            const up = Optics.clamp(
              (forward ? -0.105 : Math.atan2(dir.y, Math.hypot(dir.x, dir.z))) + elevation,
              -1.52,
              1.52,
            );
            camera.rotation.set(up, -theta, 0, 'YXZ');
            camera.fov = Optics.clamp((forward ? 67 : camera.aspect < 1 ? 44 : 32) * scale, 6, 105);
          } else {
            camera.fov = 36;
            const { offset, behind } = settings;
            aim.set(both ? offset / 2 : 0, c.roof / 2, both ? behind / 2 : 0);
            const bounds = [];
            function include(x, z, v) {
              for (const i of [-1, 1])
                for (const j of [-1, 1])
                  for (const y of [0, v.roof])
                    bounds.push([x + i * (v.span / 2) - aim.x, y - aim.y, z + (j * v.l) / 2 - aim.z]);
            }
            include(0, 0, c);
            if (both) include(offset, behind, result.following);
            const minDistance = Math.min(
              (c.w / 2 + 0.28) / Math.abs(Math.sin(yaw) * Math.cos(elevation)),
              (c.l / 2 + 0.2) / Math.abs(Math.cos(yaw) * Math.cos(elevation)),
              (c.roof / 2 + 0.2) / Math.sin(elevation),
            );
            const d = Math.max(
              both ? 0 : minDistance,
              fit(bounds, yaw, elevation, camera.fov, camera.aspect) * scale,
            );
            const flat = d * Math.cos(elevation);
            camera.position
              .set(Math.sin(yaw) * flat, d * Math.sin(elevation), Math.cos(yaw) * flat)
              .add(aim);
            camera.lookAt(aim);
          }
          camera.updateProjectionMatrix();
          street(camera.position);
          // A close following vehicle can lie between an exterior camera and the subject.
          const { offset, behind } = settings,
            pos = camera.position;
          const t = (pos.x * offset + pos.z * behind) / (pos.x ** 2 + pos.z ** 2);
          follower.group.visible =
            seated() ||
            both ||
            t <= 0 ||
            Math.hypot(pos.x * t - offset, pos.z * t - behind) >
              Math.hypot(result.following.l, result.following.span) / 2;
          if (!follower.group.visible && pos.y > result.car.roof + 2.1 && t < 0.83)
            follower.group.visible = true;
          bulbs.visible = follower.group.visible;
          updateFlares();
          renderer.render(scene, camera);
        }
        function faceMirror() {
          if (seated()) home();
        }
        function home() {
          forward = false;
          [yaw, elevation] = presets[mode] || [0, 0];
          scale = 1;
        }
        function choose(name) {
          if (name !== 'map' && !initialize()) return;
          pointers.clear();
          mode = name;
          home();
          buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.camera === mode));
          dropdown.value = mode;
          road.classList.toggle('spatial', !isMap());
          road.classList.toggle('seated', seated());
          by('layers').hidden = true;
          by('layerButton').setAttribute('aria-expanded', 'false');
          by('coverageLabel').textContent = isMap() ? 'Mirror coverage' : 'Selected mirror field';
          by('cameraHint').textContent = seated()
            ? 'Drag to look around · Select a mirror to face it'
            : 'Drag to orbit · Scroll to zoom';
          by('frameCars').setAttribute('aria-pressed', both);
          redraw();
        }
        function zoom(factor) {
          scale = Optics.clamp(scale * factor, seated() ? 0.14 : 0.3, seated() ? 3.4 : 2.4);
          draw();
        }
        function rotate(dx, dy) {
          yaw -= dx;
          elevation = Optics.clamp(elevation + dy, seated() ? -1.55 : 0.008, 1.55);
          draw();
        }
        function init(update) {
          redraw = update;
          for (const b of buttons) {
            dropdown.add(
              new Option(b.dataset.camera === 'map' ? 'Top view' : b.textContent, b.dataset.camera),
            );
            b.onclick = () => choose(b.dataset.camera);
          }
          dropdown.onchange = () => choose(dropdown.value);
          by('straight').onclick = () => {
            home();
            forward = true;
            draw();
          };
          by('homeView').onclick = () => {
            home();
            draw();
          };
          by('xray').onchange = redraw;
          by('frameCars').onclick = () => {
            both = !both;
            scale = 1;
            by('frameCars').setAttribute('aria-pressed', both);
            draw();
          };
          by('nearer').onclick = () => zoom(0.8);
          by('farther').onclick = () => zoom(1.25);
          canvas.onwheel = (e) => {
            e.preventDefault();
            zoom(Math.exp(Optics.clamp(e.deltaY * 0.0015, -0.5, 0.5)));
          };
          canvas.onpointerdown = (e) => {
            canvas.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, [e.clientX, e.clientY]);
          };
          const span = () => {
            const [a, b] = pointers.values();
            return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
          };
          canvas.onpointermove = (e) => {
            const before = pointers.get(e.pointerId);
            if (!before) return;
            const distance = pointers.size === 2 ? span() : null;
            pointers.set(e.pointerId, [e.clientX, e.clientY]);
            if (distance) zoom(distance / span());
            else if (pointers.size === 1) {
              const sensitivity = seated() ? (camera.fov * pi) / 180 / canvas.clientHeight : 0.008;
              rotate((e.clientX - before[0]) * sensitivity, (e.clientY - before[1]) * sensitivity);
            }
          };
          canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId);
          canvas.onkeydown = (e) => {
            const keys = {
              ArrowLeft: () => rotate(0.1, 0),
              ArrowRight: () => rotate(-0.1, 0),
              ArrowUp: () => rotate(0, 0.08),
              ArrowDown: () => rotate(0, -0.08),
              '+': () => zoom(0.8),
              '=': () => zoom(0.8),
              '-': () => zoom(1.25),
              Home: () => {
                home();
                draw();
              },
            };
            if (Object.hasOwn(keys, e.key)) {
              e.preventDefault();
              keys[e.key]();
            }
          };
          choose('map');
          const view = new URLSearchParams(location.search).get('view');
          if (Object.hasOwn(presets, view)) choose(view);
        }
        function reset() {
          both = false;
          by('xray').checked = false;
          by('cameraError').hidden = true;
          choose('map');
        }
        return { init, isMap, sync, reset, faceMirror };
      })();
