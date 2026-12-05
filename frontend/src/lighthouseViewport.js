import { ACESFilmicToneMapping, PerspectiveCamera, Spherical, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function mountLighthouseViewport(host, openingView, onUnavailable, {
  scene, move, focus, label, limits = {},
}) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;

  const camera = new PerspectiveCamera(43, 1, .1, 200);
  const canvas = renderer.domElement;
  const controls = new OrbitControls(camera, canvas);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  controls.target.set(...openingView.target);
  camera.position.set(...openingView.offset).add(controls.target);
  controls.enablePan = false;
  controls.rotateSpeed = .52;
  controls.enableDamping = !reduce.matches;
  controls.dampingFactor = .105;
  controls.minPolarAngle = .81;
  controls.maxPolarAngle = 1.54;
  controls.minAzimuthAngle = -.78;
  controls.maxAzimuthAngle = 1.11;
  controls.minDistance = 11;
  controls.maxDistance = 47;
  Object.assign(controls, limits);
  controls.update();

  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", label);
  host.append(canvas);

  let motion = !reduce.matches;
  let phase = 0;
  let frame = 0;
  let previous = 0;
  let measuredFrames = 0;
  let measuredSeconds = 0;
  let transition = null;
  let zoom = null;
  const offset = new Vector3();
  const orbit = new Spherical();
  const shift = new Vector3();

  function schedule() {
    if (!frame && !document.hidden && !renderer.getContext().isContextLost()) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    const elapsed = previous ? Math.min((now - previous) / 1000, .1) : 0;
    if (motion) phase += elapsed;

    if (transition) {
      const { from, to, start, end, started, duration, onProgress } = transition;
      const t = reduce.matches ? 1 : Math.min(1, (now - started) / duration);
      const ease = t ** 3 * (10 + t * (-15 + t * 6));
      controls.target.lerpVectors(from, to, ease);
      orbit.set(start.radius + (end.radius - start.radius) * ease,
        start.phi + (end.phi - start.phi) * ease, start.theta + (end.theta - start.theta) * ease);
      camera.position.copy(controls.target).add(offset.setFromSpherical(orbit));
      onProgress?.(t);
      if (t === 1) {
        controls.enabled = true;
        transition = null;
      }
    }

    if (zoom !== null) {
      offset.subVectors(camera.position, controls.target);
      const radius = offset.length();
      const done = reduce.matches || Math.abs(radius - zoom) < .02;
      camera.position.copy(controls.target).add(offset.setLength(done ? zoom : radius + (zoom - radius) * (1 - Math.exp(-elapsed / .083))));
      if (done) zoom = null;
    }

    const moved = controls.update();
    if (motion && !moved && elapsed && measuredFrames < 24) {
      measuredSeconds += elapsed;
      measuredFrames++;
      if (measuredFrames === 24 && measuredSeconds > 1) {
        const scale = Math.max(.7, Math.sqrt(.8 / measuredSeconds));
        renderer.setPixelRatio(renderer.getPixelRatio() * scale);
      }
    }
    move(phase, camera);
    const target = !transition && focus?.();
    let tracking = false;
    if (target) {
      shift.subVectors(target, controls.target);
      tracking = !reduce.matches && shift.lengthSq() > .0001;
      if (tracking) shift.multiplyScalar(1 - Math.exp(-Math.max(elapsed, 1 / 60) / .23));
      controls.target.add(shift);
      camera.position.add(shift);
    }
    renderer.render(scene, camera);
    frame = 0;
    if (motion || tracking || transition || zoom !== null || (moved && controls.enableDamping)) {
      previous = now;
      schedule();
    } else {
      previous = 0;
    }
  }

  function fit() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = Math.max(43, Math.min(98, Math.atan(Math.tan(43 * Math.PI / 360) * 1.2 / camera.aspect) * 360 / Math.PI));
    camera.updateProjectionMatrix();
    measuredFrames = 0;
    measuredSeconds = 0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.setSize(width, height, false);
    schedule();
  }

  function moveTo(viewpoint, { duration = 900, onProgress } = {}) {
    controls.enabled = !onProgress;
    zoom = null;
    transition = {
      from: controls.target.clone(),
      to: new Vector3(...viewpoint.target),
      start: new Spherical().setFromVector3(offset.subVectors(camera.position, controls.target)),
      end: new Spherical().setFromVector3(offset.set(...viewpoint.offset)),
      started: performance.now(), duration, onProgress,
    };
    schedule();
  }

  function zoomBy(factor) {
    if (transition?.onProgress) return;
    transition = null;
    const radius = zoom ?? camera.position.distanceTo(controls.target);
    zoom = Math.max(controls.minDistance, Math.min(controls.maxDistance, radius * factor));
    if (!frame) previous = performance.now();
    schedule();
  }

  function wheel(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1);
    zoomBy(Math.exp(Math.max(-150, Math.min(150, pixels)) * .00165));
  }

  function keyboard(event) {
    if (transition?.onProgress) return;
    const { key } = event;
    if (["+", "=", "-"].includes(key)) {
      event.preventDefault();
      zoomBy(key === "-" ? 1.18 : .85);
      return;
    }
    const turn = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[key];
    if (!turn) return;
    event.preventDefault();
    orbit.setFromVector3(offset.subVectors(camera.position, controls.target));
    orbit.theta = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, orbit.theta + turn[0]));
    orbit.phi = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, orbit.phi + turn[1]));
    moveTo({ target: controls.target.toArray(), offset: offset.setFromSpherical(orbit).toArray() });
  }

  function beginOrbit() {
    transition = null;
    zoom = null;
  }

  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  }

  function visibility() {
    if (document.hidden) stopFrame();
    else schedule();
  }

  function contextLost(event) {
    event.preventDefault();
    stopFrame();
    onUnavailable();
  }

  function updateDamping() {
    controls.enableDamping = !reduce.matches;
  }

  controls.addEventListener("change", schedule);
  controls.addEventListener("start", beginOrbit);
  canvas.addEventListener("wheel", wheel, { capture: true, passive: false });
  canvas.addEventListener("keydown", keyboard);
  canvas.addEventListener("webglcontextlost", contextLost);
  document.addEventListener("visibilitychange", visibility);
  reduce.addEventListener("change", updateDamping);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  fit();

  return {
    canvas,
    camera,
    get motion() { return motion; },
    setMotion(enabled) {
      motion = enabled;
      previous = 0;
      schedule();
    },
    moveTo,
    invalidate: schedule,
    dispose() {
      stopFrame();
      resize.disconnect();
      reduce.removeEventListener("change", updateDamping);
      document.removeEventListener("visibilitychange", visibility);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("wheel", wheel, true);
      canvas.removeEventListener("keydown", keyboard);
      controls.dispose();
      const textures = new Set();
      scene.traverse((object) => {
        const { geometry, material } = object;
        if (!material) return;
        // Sprites use a geometry shared by Three.js.
        if (!object.isSprite) geometry?.dispose();
        if (material.map) textures.add(material.map);
        for (const { value } of Object.values(material.uniforms ?? {})) {
          if (value?.isTexture) textures.add(value);
        }
        material.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
