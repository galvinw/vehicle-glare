// Render the following body from a mirror's virtual viewpoint. Trace.image
// still evaluates glass rays, windows and the luminous apertures independently.
const BodyReflection = (() => {
  const T = Engine,
    cache = [],
    size = 480;
  let renderer,
    read,
    scene,
    camera,
    car,
    type,
    failed = false;
  function initialize() {
    if (renderer) return;
    const canvas = document.createElement('canvas');
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(size, size, false);
    renderer.setClearColor(0, 0);
    const buffer = document.createElement('canvas');
    buffer.width = buffer.height = size;
    read = buffer.getContext('2d', { willReadFrequently: true });
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(42, 1, 0.01, 80);
    Vehicles.lightRig(scene);
    canvas.addEventListener('webglcontextrestored', () => {
      cache.length = 0;
    });
  }
  function capture(s, r, m) {
    initialize();
    if (renderer.getContext().isContextLost()) return null;
    if (type !== s.following) {
      if (car) Vehicles.dispose(car.group);
      type = s.following;
      car = Vehicles.car(r.following, type, true);
      car.shadows.visible = false;
      scene.add(car.group);
      cache.length = 0;
    }
    const c = r.following,
      center = Optics.ray(m, 0, 0);
    const dist = Optics.len(Optics.sub(m.eye, center.p));
    // Exact for plane glass. For a spherical mirror use the paraxial virtual
    // distance and reproject the surface hit to compensate for parallax.
    // A concave mirror can have multiple images and no single virtual eye.
    // Sample its trim from the pivot and project using each actual ray.
    const eye =
      m.radius < 0 ? center.p : Optics.add(center.p, center.d, -dist / (1 + (2 * dist) / m.radius));
    const key = [s.following, s.behind, s.offset, eye.x, eye.y, eye.z].join('/');
    if (cache[m.i]?.key === key) return cache[m.i];
    camera.position.set(eye.x - s.offset, eye.z, eye.y - s.behind);
    const fwd = new T.Vector3(0, c.roof * 0.48, 0).sub(camera.position).normalize();
    const right = new T.Vector3().crossVectors(fwd, camera.up).normalize();
    const up = new T.Vector3().crossVectors(right, fwd);
    camera.lookAt(0, c.roof * 0.48, 0);
    let tangent = 0;
    for (const sign of [-1, 1])
      for (const end of [-1, 1])
        for (const y of [0, c.roof]) {
          const p = new T.Vector3(sign * c.span * 0.5, y, end * c.l * 0.5).sub(camera.position);
          const z = p.dot(fwd);
          if (z < 0.18) return null;
          tangent = Math.max(tangent, Math.abs(p.dot(right)) / z, Math.abs(p.dot(up)) / z);
        }
    tangent *= 1.035;
    camera.fov = (2 * Math.atan(tangent)) / Optics.rad;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    read.clearRect(0, 0, size, size);
    read.drawImage(renderer.domElement, 0, 0);
    const pixels = read.getImageData(0, 0, size, size).data;
    const half = size / 2;
    function sample(q, depth) {
      const { p, d } = q;
      const x = p.x - eye.x + d.x * depth,
        y = p.z - eye.z + d.z * depth,
        z = p.y - eye.y + d.y * depth;
      const range = x * fwd.x + y * fwd.y + z * fwd.z;
      if (range <= 0) return -1;
      const k = half / (range * tangent);
      const i = Math.floor(half + k * (x * right.x + z * right.z));
      const j = Math.floor(half - k * (x * up.x + y * up.y + z * up.z));
      if (i < 0 || j < 0 || i >= size || j >= size) return -1;
      const index = 4 * (j * size + i);
      return pixels[index + 3] < 115 ? -1 : index;
    }
    return (cache[m.i] = { key, pixels, sample });
  }
  function view(s, r, m) {
    if (failed || s.behind + r.following.l / 2 < m.y) return null;
    try {
      return capture(s, r, m);
    } catch (e) {
      failed = true;
      console.warn('Using analytic vehicle shading because the 3D preview is unavailable.', e);
      return null;
    }
  }
  return { view };
})();
