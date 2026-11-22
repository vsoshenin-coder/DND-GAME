import { MathUtils, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const MIN_DISTANCE = 5.5;
const MAX_DISTANCE = 76;
const TAP_SLOP = 6;

export function createMapControls(camera, canvas, { wheelSurface, onDraw, onStart, onPick }) {
  const orbit = new OrbitControls(camera, canvas);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  orbit.enabled = false;
  orbit.enableDamping = !reducedMotion.matches;
  orbit.dampingFactor = 0.12;
  orbit.rotateSpeed = 0.72;
  orbit.panSpeed = 0.85;
  orbit.minDistance = MIN_DISTANCE;
  orbit.maxDistance = MAX_DISTANCE;
  orbit.maxTargetRadius = 29;
  orbit.minPolarAngle = 0.2;
  orbit.maxPolarAngle = Math.PI - 0.32;
  orbit.listenToKeyEvents(canvas);

  canvas.tabIndex = -1;
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("aria-label", "Управление камерой архипелага");
  canvas.setAttribute("aria-describedby", "camera-instructions");

  const offset = new Vector3();
  const ray = new Vector3();
  const pointers = new Set();
  let tap = null;
  let frame = 0;
  let zoomGoal = null;
  let zoomAnchor = null;
  let lastTime = 0;
  let needsDraw = false;

  function queue() {
    if (orbit.enabled && !frame) frame = requestAnimationFrame(render);
  }

  function render(time) {
    frame = 0;
    const dt = lastTime ? Math.min(50, time - lastTime) : 16;
    lastTime = time;
    let zoomed = false;
    if (zoomGoal !== null) {
      offset.copy(camera.position).sub(orbit.target);
      const distance = offset.length();
      const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 88);
      const next = MathUtils.lerp(distance, zoomGoal, blend);
      const arrived = Math.abs(next - zoomGoal) < 0.018;
      const radius = arrived ? zoomGoal : next;
      if (zoomAnchor) {
        camera.updateMatrixWorld();
        ray.set(zoomAnchor.x, zoomAnchor.y, 0.5).unproject(camera).sub(camera.position).normalize();
        camera.position.addScaledVector(ray, distance - radius);
        // Keep the viewing direction while moving along the ray through the pointer.
        orbit.target.copy(camera.position).addScaledVector(offset, -radius / distance);
      } else {
        camera.position.copy(orbit.target).add(offset.setLength(radius));
      }
      if (arrived) zoomGoal = null;
      zoomed = true;
    }
    orbit.update();
    // OrbitControls can dispatch change while update runs. Keep a frame queued
    // only until the gesture and its damping have settled.
    if (needsDraw || zoomed) onDraw();
    needsDraw = false;
    if (zoomGoal !== null) queue();
    if (!frame) lastTime = 0;
  }

  function clearFrame() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    needsDraw = false;
  }

  function changed() {
    if (!orbit.enabled) return;
    needsDraw = true;
    queue();
  }

  function stopMotion() {
    zoomGoal = null;
    clearFrame();
    if (!orbit.enabled) return;

    // Flush pending control deltas without leaving a jump in the camera pose.
    const position = camera.position.clone();
    const target = orbit.target.clone();
    orbit.enabled = false;
    orbit.enableDamping = false;
    orbit.update();
    camera.position.copy(position);
    orbit.target.copy(target);
    orbit.update();
    orbit.enableDamping = !reducedMotion.matches;
    orbit.enabled = true;
  }

  function zoom(logDelta, anchor = null) {
    onStart();
    const distance = zoomGoal ?? orbit.getDistance();
    zoomGoal = MathUtils.clamp(distance * Math.exp(logDelta), orbit.minDistance, orbit.maxDistance);
    zoomAnchor = anchor;
    queue();
  }

  function wheel(event) {
    if (!orbit.enabled || (event.target !== canvas && !event.target.closest(".island-marker"))) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    const delta = MathUtils.clamp(event.deltaY * unit, -180, 180);
    const rect = canvas.getBoundingClientRect();
    zoom(delta * (event.ctrlKey ? 0.006 : 0.0022), {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
    });
  }

  function key(event) {
    if (!orbit.enabled) return;
    if (event.key.startsWith("Arrow")) {
      onStart();
      zoomGoal = null;
    } else if (["+", "=", "-"].includes(event.key)) {
      event.preventDefault();
      zoom(event.key === "-" ? 0.2 : -0.2);
    }
  }

  function startGesture() {
    zoomGoal = null;
    onStart();
  }

  function trackPointer(event) {
    if (!orbit.enabled) return;
    pointers.add(event.pointerId);
    const singleTap = pointers.size === 1 && event.button === 0 && !event.shiftKey &&
      !event.ctrlKey && !event.metaKey && !event.altKey;
    tap = singleTap ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }

  function checkTapDistance(event) {
    if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP) {
      tap = null;
    }
  }

  function endPointer(event) {
    pointers.delete(event.pointerId);
    checkTapDistance(event);
    if (tap?.id !== event.pointerId) return;
    tap = null;
    if (event.type === "pointerup" && orbit.enabled) onPick(event);
  }

  function updateMotionPreference() {
    if (reducedMotion.matches) stopMotion();
    orbit.enableDamping = !reducedMotion.matches;
    if (orbit.enabled) onDraw();
  }

  orbit.addEventListener("change", changed);
  orbit.addEventListener("start", startGesture);
  wheelSurface.addEventListener("wheel", wheel, { passive: false, capture: true });
  canvas.addEventListener("keydown", key, true);
  canvas.addEventListener("pointerdown", trackPointer, true);
  canvas.addEventListener("pointermove", checkTapDistance);
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("lostpointercapture", endPointer);
  reducedMotion.addEventListener("change", updateMotionPreference);

  return {
    target: orbit.target,
    get enabled() { return orbit.enabled; },
    setCloseView(active) { orbit.minDistance = active ? 2.2 : MIN_DISTANCE; },
    enable() {
      if (orbit.enabled) return;
      orbit.update();
      orbit.enabled = true;
      canvas.tabIndex = 0;
      canvas.removeAttribute("aria-hidden");
    },
    stopMotion,
    dispose() {
      orbit.enabled = false;
      clearFrame();
      orbit.dispose();
      wheelSurface.removeEventListener("wheel", wheel, true);
      canvas.removeEventListener("keydown", key, true);
      canvas.removeEventListener("pointerdown", trackPointer, true);
      canvas.removeEventListener("pointermove", checkTapDistance);
      canvas.removeEventListener("pointerup", endPointer);
      canvas.removeEventListener("pointercancel", endPointer);
      canvas.removeEventListener("lostpointercapture", endPointer);
      reducedMotion.removeEventListener("change", updateMotionPreference);
    },
  };
}
