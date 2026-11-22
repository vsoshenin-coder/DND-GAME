import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, CylinderGeometry,
  DirectionalLight, Float32BufferAttribute, FogExp2, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Matrix4, Object3D, PerspectiveCamera, Points, PointsMaterial, Ray, Raycaster, Scene, TorusGeometry, Vector2,
  Vector3, WebGLRenderer,
} from "three";
import { adventures } from "./adventures.js";
import { createMapControls } from "./mapControls.js";
import { addTavern } from "./tavern.js";

function disposeObjects(root) {
  const resources = new Set();
  const images = new Set();
  root.traverse((object) => {
    if (object.geometry) resources.add(object.geometry);
    if (object.isInstancedMesh) resources.add(object);
    if (object.isSkinnedMesh) resources.add(object.skeleton);
    if (!object.material) return;
    for (const material of [object.material].flat()) {
      if (resources.has(material)) continue;
      resources.add(material);
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        resources.add(value);
        if (typeof value.source?.data?.close === "function") images.add(value.source.data);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  for (const image of images) image.close();
}

const DURATION = 2200;
const TAU = Math.PI * 2;
const dampOut = (value) => 1 - (1 - value) ** 3;

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function islandRock(adventure, random) {
  const segments = 11;
  const depthRatio = adventure.terrain === "tavern" ? 0.9 : 0.78;
  const rings = [
    [2.95, 0.02, 0, 0],
    [3.35, -0.45, -0.05, 0.02],
    [2.6, -1.38, 0.32, 0.05],
    [1.7, -2.72, -0.18, -0.03],
    [0.5, -4.15, 0.45, 0],
  ].map(([radius, height, offsetX, offsetZ]) => Array.from({ length: segments }, (_, index) => {
    const angle = index * TAU / segments;
    const length = radius * (0.86 + random() * 0.29);
    return [
      Math.cos(angle) * length + offsetX,
      height + (random() - 0.5) * 0.34,
      Math.sin(angle) * length * depthRatio + offsetZ,
    ];
  }));
  const positions = [];
  const colors = [];
  const color = new Color();
  const palette = adventure.terrain === "tavern"
    ? ["#d7af72", "#977c59", "#6b6351", "#51554d", "#33413d"]
    : ["#857762", "#4d625a", "#3e514e", "#344743", "#263a39"];
  function face(a, b, c, tint) {
    positions.push(...a, ...b, ...c);
    color.set(tint).multiplyScalar(0.76 + random() * 0.41);
    for (let index = 0; index < 3; index += 1) colors.push(color.r, color.g, color.b);
  }
  for (let index = 0; index < segments; index += 1) {
    const next = (index + 1) % segments;
    face([0, 0.12, 0], rings[0][next], rings[0][index], palette[0]);
    for (let ring = 0; ring < rings.length - 1; ring += 1) {
      const top = rings[ring];
      const bottom = rings[ring + 1];
      face(top[index], top[next], bottom[index], palette[ring + 1]);
      face(top[next], bottom[next], bottom[index], palette[ring + 1]);
    }
    face(rings.at(-1)[index], rings.at(-1)[next], [0.38, -4.42, 0], palette.at(-1));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
}

function addKeep(group) {
  const stone = new MeshLambertMaterial({ color: "#b6a083", flatShading: true });
  function wall(x, y, z, width, height, depth) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), stone);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }
  wall(0, 0.73, -0.32, 2.48, 1.39, 1.15);
  wall(0, 0.48, 0.79, 2.95, 0.86, 0.32);
  for (const x of [-1.29, 1.29]) {
    const height = x < 0 ? 2.65 : 2.31;
    const tower = new Mesh(new CylinderGeometry(0.39, 0.47, height, 6), stone);
    tower.position.set(x, height / 2, -0.3);
    group.add(tower);
    wall(x, height - 0.08, -0.3, 0.79, 0.21, 0.79);
    for (const offset of [-0.28, 0.28]) wall(x + offset, height + 0.13, -0.3, 0.17, 0.26, 0.7);
  }
  const beacon = new Mesh(new IcosahedronGeometry(0.17, 0), new MeshBasicMaterial({ color: "#f8c082" }));
  beacon.position.set(-1.29, 2.92, -0.3);
  group.add(beacon);
}

function createIsland(adventure, index, ringGeometry) {
  const group = new Group();
  const random = randomSequence(2034 + index * 81);
  group.scale.setScalar(adventure.size);
  const rock = islandRock(adventure, random);
  group.add(rock);
  const decoration = new Group();
  group.add(decoration);
  if (adventure.terrain === "tavern") addTavern(decoration, random);
  else if (adventure.terrain === "stronghold") addKeep(decoration);

  const ring = new Mesh(ringGeometry, new MeshBasicMaterial({
    color: adventure.color,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  }));
  ring.rotation.x = Math.PI / 2;
  ring.scale.y = 0.79;
  ring.position.y = -0.49;
  group.add(ring);
  return { adventure, group, ring, rock, decoration, mixer: null, entrance: null };
}

function addDistantDetails(scene) {
  const random = randomSequence(895);
  const sparkles = [];
  for (let index = 0; index < 310; index += 1) {
    sparkles.push((random() - 0.5) * 103, (random() - 0.4) * 41, -8 - random() * 60);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(sparkles, 3));
  scene.add(new Points(geometry, new PointsMaterial({
    color: "#c9e7d7", size: 0.15, opacity: 0.55, transparent: true, depthWrite: false,
  })));
  const shapes = new InstancedMesh(
    new IcosahedronGeometry(0.95, 0),
    new MeshLambertMaterial({ color: "#405e57", flatShading: true }),
    17,
  );
  const transform = new Object3D();
  for (let index = 0; index < shapes.count; index += 1) {
    const angle = index * 2.39996;
    const radius = 15 + random() * 18;
    const size = 0.13 + random() * 0.54;
    transform.position.set(Math.cos(angle) * radius, -3 - random() * 7, Math.sin(angle) * radius);
    transform.rotation.set(angle, random(), random());
    transform.scale.set(size, size * 1.87, size);
    transform.updateMatrix();
    shapes.setMatrixAt(index, transform.matrix);
  }
  scene.add(shapes);
}

export function createWorld(host, { onSelect, onEnter, onProject, onUnavailable, onModelLoad }) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(44, 1, 0.1, 130);
  const marker = new Vector3();
  const light = new DirectionalLight("#e3f3db", 2.25);
  light.position.set(-8, 13, 7);
  scene.fog = new FogExp2("#213a38", 0.0105);
  scene.add(light, new AmbientLight("#ccd6cd", 0.5), new HemisphereLight("#c6ece4", "#253747", 1.4));
  const ringGeometry = new TorusGeometry(3.57, 0.018, 5, 53);
  const islands = adventures.map((adventure, index) => createIsland(adventure, index, ringGeometry));
  scene.add(...islands.map(({ group }) => group));
  addDistantDetails(scene);

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const inverseIsland = new Matrix4();
  const entranceRay = new Ray();
  const entranceHit = new Vector3();
  const canvas = renderer.domElement;
  host.append(canvas);
  const controls = createMapControls(camera, canvas, {
    wheelSurface: host.parentElement,
    onDraw: draw,
    onStart: stopTravel,
    onPick: pick,
  });
  const { target } = controls;

  let frame = 0;
  let narrow = false;
  let stackedDetails = false;
  const framing = new Vector2();
  let selected = null;
  let disposed = false;
  const modelRequest = new AbortController();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let animationTimer = 0;

  function syncModelAnimation() {
    window.clearTimeout(animationTimer);
    const mixer = islands.find(({ adventure }) => adventure.id === selected)?.mixer;
    if (!mixer || !controls.enabled || document.hidden || reducedMotion.matches) return;
    let previous = performance.now();
    function step() {
      const now = performance.now();
      mixer.update(Math.min((now - previous) / 1000, 0.12));
      previous = now;
      draw();
      animationTimer = window.setTimeout(step, 1000 / 24);
    }
    animationTimer = window.setTimeout(step, 1000 / 24);
  }

  async function installModel(island, importModel) {
    try {
      const { loadIslandModel } = await importModel();
      if (disposed) return;
      const model = await loadIslandModel(modelRequest.signal);
      if (!model) return;
      if (disposed) {
        disposeObjects(model.object);
        return;
      }
      disposeObjects(island.decoration);
      island.decoration.clear();
      disposeObjects(island.rock);
      island.ring.material.dispose();
      island.group.remove(island.rock, island.ring);
      island.rock = null;
      island.ring = null;
      island.decoration.add(model.object);
      island.mixer = model.mixer ?? null;
      island.entrance = model.entrance ?? null;
      onModelLoad(island.adventure.id);
      draw();
      syncModelAnimation();
    } catch (error) {
      if (!disposed) console.warn(`Could not load the ${island.adventure.id} model.`, error);
    }
  }

  function draw() {
    if (disposed) return;
    renderer.render(scene, camera);
    const positions = islands.map(({ adventure, group }) => {
      marker.copy(group.position);
      marker.y -= 1.4;
      marker.z += 1.45;
      marker.project(camera);
      return [adventure.id, (marker.x + 1) * 50, (1 - marker.y) * 50,
        marker.z < 1 && Math.abs(marker.x) < 0.92 && Math.abs(marker.y) < 0.88];
    });
    onProject(positions);
  }

  function updateProjection() {
    camera.setViewOffset(camera.aspect, 1, framing.x * camera.aspect, framing.y, camera.aspect, 1);
  }

  function applyPose(position, aim, fov, offsetX = 0, offsetY = 0) {
    camera.position.copy(position);
    target.copy(aim);
    camera.fov = fov;
    framing.set(offsetX, offsetY);
    updateProjection();
    camera.lookAt(target);
    draw();
  }

  function overviewPose() {
    return {
      position: new Vector3(0, narrow ? 18.6 : 13, narrow ? 41 : 28),
      aim: new Vector3(0, narrow ? 1 : -0.55, 0),
      fov: narrow ? 48 : 44,
      offsetX: 0,
      offsetY: 0,
    };
  }

  function closeupPose({ group, adventure }) {
    const position = new Vector3(...adventure.closeup.position);
    const aim = new Vector3(...adventure.closeup.aim);
    if (stackedDetails) position.sub(aim).multiplyScalar(1.32).add(aim);
    group.updateMatrixWorld();
    return {
      position: group.localToWorld(position),
      aim: group.localToWorld(aim),
      fov: stackedDetails ? 59 : 54,
      offsetX: stackedDetails ? 0 : 0.145,
      offsetY: stackedDetails ? 0.18 : 0.025,
    };
  }

  function stopTravel() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function animate(update, duration, done) {
    stopTravel();
    let start;
    function step(time) {
      if (disposed) return;
      start ??= time;
      const progress = Math.min(1, (time - start) / duration);
      update(progress);
      frame = progress < 1 ? requestAnimationFrame(step) : 0;
      if (progress === 1) done?.();
    }
    frame = requestAnimationFrame(step);
  }

  function focus(id, instant = false) {
    controls.stopMotion();
    controls.setCloseView(id !== null);
    clearEntranceHover();
    selected = id;
    syncModelAnimation();
    for (const { adventure, ring } of islands) {
      if (ring) ring.material.opacity = adventure.id === id ? 0.88 : 0.28;
    }
    const active = islands.find(({ adventure }) => adventure.id === selected);
    const end = active ? closeupPose(active) : overviewPose();
    if (instant) {
      stopTravel();
      applyPose(end.position, end.aim, end.fov, end.offsetX, end.offsetY);
      return;
    }
    const start = camera.position.clone();
    const startAim = target.clone();
    const next = new Vector3();
    const aim = new Vector3();
    const startFov = camera.fov;
    const startFraming = framing.clone();
    const lift = Math.min(4.2, start.distanceTo(end.position) * 0.12);
    animate((progress) => {
      const t = MathUtils.smoothstep(progress, 0, 1);
      next.lerpVectors(start, end.position, t);
      next.y += Math.sin(t * Math.PI) * lift;
      applyPose(next, aim.lerpVectors(startAim, end.aim, t),
        MathUtils.lerp(startFov, end.fov, t),
        MathUtils.lerp(startFraming.x, end.offsetX, t),
        MathUtils.lerp(startFraming.y, end.offsetY, t));
    }, active ? 1050 : 800);
  }

  function fit() {
    if (disposed) return;
    const wasNarrow = narrow;
    const wasStacked = stackedDetails;
    camera.aspect = host.clientWidth / Math.max(host.clientHeight, 1);
    narrow = camera.aspect < 0.79;
    stackedDetails = host.clientWidth <= 760 || camera.aspect <= 1;
    const overview = overviewPose();
    const portraitPositions = [[-4.5, 1.0, 1], [0.65, 5.0, -6.6], [4.3, -1.15, 2.0]];
    islands.forEach(({ adventure, group }, index) => {
      group.position.set(...(narrow ? portraitPositions[index] : adventure.position));
      if (adventure.facesOverview) {
        group.rotation.y = Math.atan2(
          overview.position.x - group.position.x,
          overview.position.z - group.position.z,
        );
      }
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.25 : 1.5));
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    if (selected && (narrow !== wasNarrow || stackedDetails !== wasStacked)) {
      focus(selected, true);
    } else if (!frame && !controls.enabled) {
      applyPose(overview.position, overview.aim, overview.fov);
    } else {
      updateProjection();
      draw();
    }
  }

  function fly(done) {
    const start = new Vector3(8.5, 6, narrow ? 110 : 100);
    const next = new Vector3();
    const aim = new Vector3();
    animate((progress) => {
      const travel = progress < 0.23 ? 0.1 * (progress / 0.23) ** 2 :
        0.1 + 0.9 * dampOut((progress - 0.23) / 0.77);
      const end = overviewPose();
      next.lerpVectors(start, end.position, travel);
      aim.copy(end.aim);
      aim.x += 5 * (1 - travel);
      const fov = end.fov + Math.sin(Math.PI * Math.min(1, progress * 1.25)) * 25;
      applyPose(next, aim, fov);
    }, DURATION, done);
  }

  function aimPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
  }

  function hitsEntrance(island) {
    inverseIsland.copy(island.group.matrixWorld).invert();
    entranceRay.copy(raycaster.ray).applyMatrix4(inverseIsland);
    if (entranceRay.direction.z >= 0 || !entranceRay.intersectBox(island.entrance, entranceHit)) return false;

    entranceHit.applyMatrix4(island.group.matrixWorld);
    const [obstacle] = raycaster.intersectObject(island.decoration, true);
    return !obstacle || obstacle.distance >= raycaster.ray.origin.distanceTo(entranceHit) - 0.025;
  }

  function clearEntranceHover() {
    canvas.classList.remove("entrance-hover");
  }

  function hoverEntrance(event) {
    const island = islands.find(({ adventure }) => adventure.id === selected);
    if (!island?.entrance || event.buttons || event.pointerType === "touch") {
      clearEntranceHover();
      return;
    }
    aimPointer(event);
    canvas.classList.toggle("entrance-hover", hitsEntrance(island));
  }

  function pick(event) {
    aimPointer(event);
    const active = islands.find(({ adventure }) => adventure.id === selected);
    if (active?.entrance && hitsEntrance(active)) {
      onEnter(active.adventure.id);
      return;
    }
    const [hit] = raycaster.intersectObjects(islands.map(({ group }) => group), true);
    if (!hit) return;
    let root = hit.object;
    while (root.parent && root.parent !== scene) root = root.parent;
    const island = islands.find(({ group }) => root === group);
    if (island) onSelect(island.adventure.id);
  }

  const observer = new ResizeObserver(fit);
  const contextLost = (event) => {
    event.preventDefault();
    onUnavailable();
  };
  observer.observe(host);
  canvas.addEventListener("pointermove", hoverEntrance);
  canvas.addEventListener("pointerleave", clearEntranceHover);
  canvas.addEventListener("webglcontextlost", contextLost);
  document.addEventListener("visibilitychange", syncModelAnimation);
  reducedMotion.addEventListener("change", syncModelAnimation);
  fit();
  for (const island of islands) {
    if (island.adventure.terrain === "baker") void installModel(island, () => import("./bakerIsland.js"));
    if (island.adventure.terrain === "tavern") void installModel(island, () => import("./seaHouse.js"));
    if (island.adventure.terrain === "stronghold") void installModel(island, () => import("./stronghold.js"));
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    modelRequest.abort();
    window.clearTimeout(animationTimer);
    document.removeEventListener("visibilitychange", syncModelAnimation);
    reducedMotion.removeEventListener("change", syncModelAnimation);
    for (const { mixer } of islands) {
      if (!mixer) continue;
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    stopTravel();
    observer.disconnect();
    controls.dispose();
    canvas.removeEventListener("pointermove", hoverEntrance);
    canvas.removeEventListener("pointerleave", clearEntranceHover);
    canvas.removeEventListener("webglcontextlost", contextLost);
    disposeObjects(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  return {
    startMap() {
      controls.enable();
      draw();
      syncModelAnimation();
    },
    fly,
    focus,
    overview: (instant) => focus(null, instant),
    dispose,
  };
}
