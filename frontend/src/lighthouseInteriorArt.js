import { CanvasTexture, SRGBColorSpace } from "three";
import { withPencilHatching } from "./pencilHatching.js";

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintMap(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), seededRandom(8831));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function wallMap(damp) {
  return paintMap(1024, 512, (ink, random) => {
    ink.fillStyle = damp ? "#3d2937" : "#51465b";
    ink.fillRect(0, 0, 1024, 512);
    for (let row = 0; row < 9; row++) {
      let x = -random() * 135;
      while (x < 1024) {
        const w = 72 + random() * 103, y = row * 58 + random() * 8;
        const t = Math.round(random() * 23);
        ink.fillStyle = damp ? `rgb(${113+t}, ${83+t}, ${102+t})` : `rgb(${129+t}, ${120+t}, ${137+t})`;
        ink.beginPath();
        ink.moveTo(x + 2, y + 3);
        ink.lineTo(x + w * .42, y - 2);
        ink.lineTo(x + w - 3, y + 3);
        ink.lineTo(x + w, y + 52);
        ink.lineTo(x + w * .26, y + 56);
        ink.lineTo(x + 1, y + 50);
        ink.closePath();
        ink.fill();
        ink.strokeStyle = "#dec2bd49";
        ink.stroke();
        x += w + 3;
      }
    }
    for (let i = 0; i < 3200; i++) {
      const x = random() * 1024, y = random() * 512;
      ink.fillStyle = i % 4 ? "#281c3039" : "#eee1d447";
      ink.fillRect(x, y, random() * 5 + .5, random() * 2 + .4);
    }
    if (!damp) return;
    for (let i = 0; i < 19; i++) {
      const x = random() * 1024, y = random() * 415;
      const length = 28 + random() * 110;
      ink.beginPath();
      ink.moveTo(x - 15, y - 13);
      ink.lineTo(x, y);
      ink.lineTo(x - 8, y + 11);
      ink.lineTo(x + 5, y + 30);
      ink.quadraticCurveTo(x + 1, y + length * .64, x + 7, y + length);
      ink.lineWidth = 6 + random() * 8;
      ink.strokeStyle = "#46253572";
      ink.stroke();
      ink.strokeStyle = "#291a2b9e";
      ink.lineWidth = 1.8;
      ink.stroke();
      ink.translate(-1.7, 0);
      ink.strokeStyle = "#dd9e9561";
      ink.lineWidth = .85;
      ink.stroke();
      ink.translate(1.7, 0);
    }
  });
}

export function chartMap() {
  return paintMap(640, 450, (ink, random) => {
    ink.fillStyle = "#b29a76";
    ink.fillRect(0, 0, 640, 450);
    ink.fillStyle = "#d6ba8b";
    ink.fillRect(13, 12, 614, 425);
    for (let i = 0; i < 2900; i++) {
      ink.fillStyle = i % 3 ? "#7f5a402a" : "#ffe5bb62";
      ink.fillRect(random() * 640, random() * 450, 1 + random() * 3, .7 + random() * 2);
    }
    ink.strokeStyle = "#684e4b54";
    for (let i = 0; i < 13; i++) {
      ink.beginPath();
      ink.moveTo(20 + i * 50, 20);
      ink.lineTo(20 + i * 50, 429);
      ink.moveTo(23, 25 + i * 34);
      ink.lineTo(614, 25 + i * 34);
      ink.stroke();
    }
    for (const [x, y, width, height] of [[473, 107, 141, 80], [167, 127, 91, 61],
      [228, 230, 46, 34], [369, 258, 81, 36], [414, 338, 42, 28], [568, 386, 36, 16], [171, 333, 41, 31]]) {
      ink.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = i * Math.PI / 14, shape = .71 + .3 * Math.sin(a * 3 + x) + .25 * random();
        const px = x + Math.cos(a) * width * shape, py = y + Math.sin(a) * height * shape;
        if (i === 0) ink.moveTo(px, py);
        else ink.lineTo(px, py);
      }
      ink.closePath();
      ink.fillStyle = "#777757";
      ink.strokeStyle = "#53444b";
      ink.lineWidth = 2.4;
      ink.fill();
      ink.stroke();
    }
    ink.strokeStyle = "#7b423c";
    ink.setLineDash([6, 9]);
    ink.beginPath();
    ink.moveTo(281, 107);
    ink.quadraticCurveTo(282, 293, 422, 348);
    ink.stroke();
    ink.setLineDash([]);
    ink.strokeRect(21, 21, 598, 408);
    ink.beginPath();
    ink.arc(422, 348, 28, 0, Math.PI * 2);
    ink.moveTo(405, 332);
    ink.lineTo(435, 362);
    ink.moveTo(437, 334);
    ink.lineTo(408, 363);
    ink.stroke();
    ink.fillStyle = "#413448";
    ink.font = "italic 27px Georgia";
    ink.fillText("Нелантер", 291, 204);
    ink.font = "italic 19px Georgia";
    ink.fillText("Китовая пасть", 414, 400);
    ink.beginPath();
    ink.moveTo(95, 220);
    ink.lineTo(106, 255);
    ink.lineTo(135, 267);
    ink.lineTo(105, 276);
    ink.lineTo(95, 312);
    ink.lineTo(85, 276);
    ink.lineTo(56, 267);
    ink.lineTo(85, 255);
    ink.closePath();
    ink.stroke();
  });
}

export function hazeMap() {
  return paintMap(128, 128, (ink) => {
    const glow = ink.createRadialGradient(64, 64, 2, 64, 64, 63);
    glow.addColorStop(0, "#fff7eac8");
    glow.addColorStop(.33, "#ffeed47c");
    glow.addColorStop(.76, "#ffede91e");
    glow.addColorStop(1, "#ffede900");
    ink.fillStyle = glow;
    ink.fillRect(0, 0, 128, 128);
  });
}

export function nightSkyMap(width = 256) {
  return paintMap(width, 320, (ink, random) => {
    const sky = ink.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, "#252041");
    sky.addColorStop(.58, "#655477");
    sky.addColorStop(.75, "#463e65");
    sky.addColorStop(1, "#2c3457");
    ink.fillStyle = sky;
    ink.fillRect(0, 0, width, 320);
    for (let i = 0; i < width * .31; i++) {
      ink.fillStyle = i % 4 ? "#bdb6e276" : "#f2deedc3";
      ink.fillRect(random() * width, random() * 150, 1 + random() * 2, 1.4);
    }
    if (width > 256) {
      const x = width * .364, y = 81;
      const halo = ink.createRadialGradient(x, y, 14, x, y, 54);
      halo.addColorStop(0, "#ead0dfff");
      halo.addColorStop(.51, "#e1c4ef61");
      halo.addColorStop(1, "#e1c4ef00");
      ink.fillStyle = halo;
      ink.fillRect(x - 54, y - 54, 108, 108);
      ink.beginPath();
      ink.ellipse(x, y, 25, 40, 0, 0, Math.PI * 2);
      ink.fillStyle = "#ebd9e3";
      ink.fill();
      for (let i = 0; i < 105; i++) {
        const angle = random() * Math.PI * 2, r = Math.sqrt(random()) * 24;
        ink.fillStyle = i % 3 ? "#7f5a8b46" : "#fff3e471";
        ink.fillRect(x + Math.cos(angle) * r, y + Math.sin(angle) * r * 1.6, .8 + random() * 1.1, 1.1);
      }
    }
    for (let i = 0; i < 4; i++) {
      const mist = ink.createLinearGradient(0, 160 + i * 18, 0, 183 + i * 18);
      mist.addColorStop(0, "#b197c300");
      mist.addColorStop(.48, "#b197c342");
      mist.addColorStop(1, "#b197c300");
      ink.fillStyle = mist;
      ink.fillRect(0, 160 + i * 18, width, 23);
    }
  });
}

export function nightWindow(material, time) {
  material.map = nightSkyMap();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windowTime = time;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float windowTime;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float passing = exp(-abs(vMapUv.x - fract(windowTime * .061) * 2.4 + .72) * 13.0);
        float reflection = passing * (1.0 - smoothstep(.06, .48, abs(vMapUv.y - .59)));
        diffuseColor.rgb += vec3(.51, .27, .14) * reflection * .67;`);
  };
  return material;
}

export function wetStone(material, breathTime) {
  withPencilHatching(material, .24);
  const pencil = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    pencil(shader);
    shader.uniforms.breathTime = breathTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float breathTime;")
      .replace("#include <project_vertex>", `
        transformed += normal * sin(breathTime * 1.18 + position.x * .58 + position.y * 1.07) * .026;
        #include <project_vertex>
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float breathTime;")
      .replace("#include <opaque_fragment>", `
        float channels = sin(pencilPoint.x * 17.0 + pencilPoint.z * 11.0 + .28 * sin(pencilPoint.y * 3.0));
        float wet = smoothstep(.83, .998, channels);
        float run = .32 + .68 * smoothstep(.06, .94, sin(pencilPoint.y * 5.0 + breathTime * 1.6));
        outgoingLight += vec3(.23, .12, .17) * wet * run * .21;
        #include <opaque_fragment>
      `);
  };
  return material;
}
