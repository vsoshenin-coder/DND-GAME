import { BackSide, CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector2, Vector3 } from "three";

const width = 1536;
const height = 432;
const arcStart = 0.18;
const arcLength = 3.64;

function layer(radius, span, centerY, paint, openings, transparent = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map, side: BackSide, transparent, toneMapped: false, depthWrite: !transparent });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rearWindows = { value: new Vector3(...openings.rear) };
    shader.uniforms.sideWindows = { value: new Vector2(...openings.side) };
    shader.uniforms.windowPlanes = { value: new Vector2(openings.back, openings.right) };
    shader.uniforms.windowHeight = { value: new Vector2(openings.bottom, openings.top) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 landscapeWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nlandscapeWorld = (modelMatrix * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 landscapeWorld;
        uniform vec3 rearWindows;
        uniform vec2 sideWindows;
        uniform vec2 windowPlanes;
        uniform vec2 windowHeight;
        bool aperture(vec3 ray, float wallDistance, float rayNormal, bool rear) {
          if (abs(rayNormal) < .0001) return false;
          float t = wallDistance / rayNormal;
          if (t <= 0.0 || t >= 1.0) return false;
          vec3 point = cameraPosition + ray * t;
          if (point.y < windowHeight.x || point.y > windowHeight.y) return false;
          return rear ? any(lessThan(abs(point.x - rearWindows), vec3(.715)))
            : any(lessThan(abs(point.z - sideWindows), vec2(.715)));
        }`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        vec3 landscapeRay = landscapeWorld - cameraPosition;
        bool rear = cameraPosition.z > windowPlanes.x
          && aperture(landscapeRay, windowPlanes.x - cameraPosition.z, landscapeRay.z, true);
        bool side = cameraPosition.x < windowPlanes.y
          && aperture(landscapeRay, windowPlanes.y - cameraPosition.x, landscapeRay.x, false);
        if (!rear && !side) discard;`);
  };
  const mesh = new Mesh(new CylinderGeometry(radius, radius, span, 64, 1, true, arcStart, arcLength), material);
  mesh.position.y = centerY;
  mesh.raycast = () => {};
  return mesh;
}

function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function waterMarks(ctx, random, horizon, count, tint) {
  ctx.strokeStyle = tint;
  for (let i = 0; i < count; i++) {
    const x = random() * width;
    const y = horizon + random() * (height - horizon);
    ctx.lineWidth = 0.55 + random() * 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 5 + random() * (14 + (y - horizon) * 0.32), y + 0.25);
    ctx.stroke();
  }
}

function paintCoast(ctx, random) {
  const sky = ctx.createLinearGradient(0, 0, 0, 275);
  sky.addColorStop(0, "#8d9c9b");
  sky.addColorStop(0.64, "#c8bfaa");
  sky.addColorStop(1, "#e4cda0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f4ddb1";
  ctx.beginPath();
  ctx.ellipse(789, 191, 18, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  const horizon = 270;
  const mountains = [
    { base: 216, color: "#b1a891", stroke: "#514c3c35", phase: 1.2 },
    { base: 238, color: "#8e9584", stroke: "#443e3248", phase: 3.45 },
  ];
  for (const { base, color, stroke, phase } of mountains) {
    const profile = Array.from({ length: 42 }, (_, i) => {
      const elevation = Math.sin(i * 0.65 + phase) * 15 + Math.sin(i * 0.27 + phase) * 17;
      return [i * 39, Math.min(horizon - 1, base + elevation + random() * 13)];
    });
    polygon(ctx, [...profile, [width, horizon], [0, horizon]], color);
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.15;
    for (let x = 0; x < width + 60; x += 6) {
      const y = base - 42 + random() * 47;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 16 - random() * 19, horizon);
      ctx.stroke();
    }
    ctx.restore();
  }

  const sea = ctx.createLinearGradient(0, horizon, 0, height);
  sea.addColorStop(0, "#879d93");
  sea.addColorStop(1, "#617f7b");
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, width, height - horizon);
  waterMarks(ctx, random, horizon, 620, "#f2dbab37");
  ctx.fillStyle = "#453f301b";
  for (let i = 0; i < 14500; i++) ctx.fillRect(random() * width, random() * height, 0.75, 1.1);
}

function paintBoats(ctx, random) {
  for (const [x, y, scale, sail] of [
    [438, 285, 0.7, "#d4bd90"], [580, 284, 1, "#e1c99b"], [718, 282, 0.55, "#a9a793"],
    [826, 287, 1.08, "#ddc59b"], [972, 282, 0.66, "#d0b38c"],
    [1119, 288, 0.74, "#c99977"], [1258, 283, 1.2, "#e5d0a6"],
    [1368, 283, 0.62, "#c4b390"], [1470, 280, 0.9, "#d8bf93"],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    polygon(ctx, [[-7, 0], [52, 0], [44, 8], [5, 9]], "#5c5347");
    polygon(ctx, [[20, -73], [2, -11], [20, -13]], sail);
    polygon(ctx, [[24, -58], [25, -13], [47, -9]], "#b4ac8d");
    ctx.strokeStyle = "#504639";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, -75);
    ctx.lineTo(22, 1);
    ctx.moveTo(-2, -1);
    ctx.lineTo(22, -67);
    ctx.stroke();
    ctx.strokeStyle = "#4c473a37";
    ctx.lineWidth = 0.6;
    for (let line = 0; line < 6; line++) {
      ctx.beginPath();
      ctx.moveTo(19, -20 - line * 7);
      ctx.lineTo(10 + line * 1.4, -14 - line * 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  waterMarks(ctx, random, 285, 420, "#d4d8b558");
}

export function createTavernScenery(random, openings) {
  const group = new Group();
  const coast = layer(29, 22, -1.7, (ctx) => paintCoast(ctx, random), openings);
  const boats = layer(14, 8.7, 2.31, (ctx) => paintBoats(ctx, random), openings, true);
  group.add(coast, boats);
  return {
    group,
    move(time) {
      boats.rotation.y = Math.sin(time / 2550) * 0.009;
      boats.position.y = 2.31 + Math.sin(time / 1330) * 0.029;
    },
    dispose() {
      coast.material.map.dispose();
      boats.material.map.dispose();
    },
  };
}
