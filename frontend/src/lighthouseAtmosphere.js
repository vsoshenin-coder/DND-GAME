import {
  AdditiveBlending, BackSide, CanvasTexture, CircleGeometry, Color,
  Group, Mesh, RepeatWrapping, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial,
  SRGBColorSpace, Vector3,
} from "three";
import { createLighthouseBeam } from "./lighthouseBeam.js";
import { lampPosition } from "./lighthouseIsland.js";

const moonPosition = new Vector3(-18, 11.6, -14);

function paintedMap(width, height, paint) {
  const image = document.createElement("canvas");
  image.width = width;
  image.height = height;
  let seed = 53972;
  paint(image.getContext("2d"), () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function moonMap() {
  return paintedMap(384, 384, (ink, random) => {
    const halo = ink.createRadialGradient(192, 192, 75, 192, 192, 190);
    halo.addColorStop(0, "#eed3fd66");
    halo.addColorStop(.28, "#c6a9ec32");
    halo.addColorStop(.7, "#b18bd412");
    halo.addColorStop(1, "#b18bd400");
    ink.fillStyle = halo;
    ink.fillRect(0, 0, 384, 384);
    ink.beginPath();
    ink.arc(192, 192, 108, 0, Math.PI * 2);
    ink.save();
    ink.clip();
    const paper = ink.createLinearGradient(94, 247, 282, 85);
    paper.addColorStop(0, "#c8abc9");
    paper.addColorStop(.42, "#eed9dd");
    paper.addColorStop(1, "#fff3de");
    ink.fillStyle = paper;
    ink.fillRect(80, 80, 224, 224);
    for (const [x, y, rx, ry, angle] of [[152, 165, 42, 30, -.6], [224, 132, 31, 17, .4],
      [134, 220, 22, 32, -.4], [239, 223, 35, 29, -.62], [201, 188, 18, 30, -.41]]) {
      ink.save();
      ink.translate(x, y);
      ink.rotate(angle);
      ink.scale(rx, ry);
      const tone = ink.createRadialGradient(-.19, -.22, .08, 0, 0, 1);
      tone.addColorStop(0, "#9d7eaa77");
      tone.addColorStop(.65, "#b195b255");
      tone.addColorStop(1, "#b195b200");
      ink.fillStyle = tone;
      ink.fillRect(-1, -1, 2, 2);
      ink.restore();
    }
    for (let i = 0; i < 5000; i++) {
      const x = 82 + random() * 221, y = 82 + random() * 221;
      ink.fillStyle = i % 4 ? "#5e43682c" : "#fff3ea85";
      ink.fillRect(x, y, .35 + random() * .94, .36 + random() * 1.15);
    }
    ink.strokeStyle = "#fff2e780";
    ink.lineWidth = 2.4;
    ink.stroke();
    ink.restore();
  });
}

const space = `
  varying vec3 seaWorld;
  varying vec2 markUv;
  void main() {
    markUv = uv;
    seaWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(seaWorld, 1.0);
  }
`;

const skyColors = {
  upper: { value: new Color("#151022") },
  horizon: { value: new Color("#544064") },
  moonTint: { value: new Color("#806995") },
};

const haze = `
  uniform vec3 upper;
  uniform vec3 horizon;
  uniform vec3 moonTint;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(49.17, 137.91))) * 26913.7); }
  vec3 horizonColor(vec3 ray) {
    float band = exp(-abs(ray.y + .023) * 7.4);
    vec3 color = mix(upper, horizon, band * .85);
    float halo = pow(max(0.0, dot(ray, normalize(vec3(-.72, .05, -.68)))), 24.0);
    return color + moonTint * halo * .18;
  }
`;

function buildSky() {
  const sky = new Mesh(new SphereGeometry(150, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false,
    uniforms: skyColors,
    vertexShader: space,
    fragmentShader: `
      varying vec3 seaWorld;
      ${haze}
      void main() {
        vec3 ray = normalize(seaWorld - cameraPosition);
        vec3 color = horizonColor(ray);
        vec2 chart = vec2(atan(ray.x, ray.z), ray.y) * 98.0;
        vec2 cell = floor(chart);
        float star = step(.972, hash(cell)) * (1.0 - smoothstep(.015, .18, length(fract(chart) - .5)));
        color += vec3(.46, .38, .52) * star * smoothstep(-.02, .38, ray.y + .16) * .28;
        color *= .97 + .08 * hash(floor(gl_FragCoord.xy));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  return sky;
}

function buildSea(time, beamDirection) {
  const marks = paintedMap(512, 512, (ink, random) => {
    ink.fillStyle = "#60546e";
    ink.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2200; i++) {
      const x = random() * 512, y = random() * 512, length = 2 + random() * 26;
      ink.strokeStyle = i % 3 ? "#291c3f66" : "#b8a7c25c";
      ink.lineWidth = .4 + random() * .89;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.quadraticCurveTo(x + length * .53, y - 1.7, x + length, y + random() * 1.6);
      ink.stroke();
    }
  });
  marks.wrapS = marks.wrapT = RepeatWrapping;
  marks.anisotropy = 4;
  const sea = new Mesh(new CircleGeometry(128, 96).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: {
      ...skyColors, lighthouseTime: time, beamDirection, marks: { value: marks },
      lamp: { value: lampPosition }, moon: { value: moonPosition },
      deepWater: { value: new Color("#142031") },
      openWater: { value: new Color("#2e4259") },
      shallowWater: { value: new Color("#365b66") },
    },
    vertexShader: space,
    fragmentShader: `
      uniform sampler2D marks;
      uniform float lighthouseTime;
      uniform vec3 lamp;
      uniform vec3 moon;
      uniform vec3 beamDirection;
      uniform vec3 deepWater;
      uniform vec3 openWater;
      uniform vec3 shallowWater;
      varying vec3 seaWorld;
      ${haze}
      void main() {
        vec2 p = seaWorld.xz;
        vec3 ray = normalize(seaWorld - cameraPosition);
        vec3 sky = horizonColor(ray);
        float grazing = pow(1.0 - abs(ray.y), 3.0);
        float seconds = lighthouseTime;
        float current = sin(p.y * 1.63 - seconds * .71);
        vec2 uv = p * vec2(.052, .081);
        uv.x += .018 * current;
        float stroke = texture2D(marks, uv - vec2(seconds * .009, seconds * .004)).r;
        float ripplePhase = p.y * 4.65 + p.x * .17 + 1.48 * sin(p.x * .77 + p.y * .49)
          + .55 * current - seconds * 1.53;
        float ripple = sin(ripplePhase);
        float detail = 1.0 - smoothstep(.55, 2.45, fwidth(ripplePhase));
        float patches = sin(p.x * 1.47 + p.y * .43 + seconds * .27);
        float broken = smoothstep(-.46, .78, sin(p.x * 2.18 - p.y * .84 + stroke * 9.0 + seconds * .52)
          + patches * .67);
        float sheen = smoothstep(.6, 1.0, ripple) * broken * detail;
        float rim = length((p - vec2(-.2, -.8)) * vec2(.135, .15));
        float shallows = 1.0 - smoothstep(.88, 1.51, rim);
        vec3 color = mix(deepWater, openWater, .47 + stroke * .45 + ripple * detail * .026);
        color = mix(color, shallowWater, shallows * (.31 - grazing * .15));
        color = mix(color, sky, .16 + grazing * .64);
        color += vec3(.056, .087, .13) * sheen * .28;

        float swell = sin(rim * 81.0 - seconds * 1.83 + sin(p.x * 1.4) * .65);
        float foam = exp(-abs(rim - 1.02) * 9.0) * smoothstep(.78, 1.0, swell);
        color += vec3(.13, .17, .23) * foam * smoothstep(.25, .92, sin(p.x * 1.27 - p.y * .7)) * .35;

        vec2 moonAxis = normalize(moon.xz - cameraPosition.xz);
        vec2 moonMirror = mix(cameraPosition.xz, moon.xz, cameraPosition.y / (cameraPosition.y + moon.y));
        vec2 moonOffset = p - moonMirror;
        float reflection = exp(-abs(dot(moonOffset, vec2(-moonAxis.y, moonAxis.x))) * .8
          - abs(dot(moonOffset, moonAxis)) * .11);
        color += vec3(.23, .28, .40) * reflection * sheen * .76;
        vec2 lampRay = p - lamp.xz;
        float sweep = smoothstep(.932, .985, dot(normalize(lampRay), normalize(beamDirection.xz)));
        color += vec3(.42, .2, .095) * sweep * exp(-abs(length(lampRay) - 12.0) * .1) * sheen * .42;

        color = mix(color, sky, smoothstep(13.0, 98.0, length(p)));
        color *= .97 + .08 * hash(floor(gl_FragCoord.xy));
        gl_FragColor = vec4(color, 1.0 - shallows * (.41 - grazing * .27));
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false, transparent: true,
  }));
  // Depth from the surface still occludes the parts of the mist below the waterline.
  sea.renderOrder = -8;
  return sea;
}

function fogMap() {
  return paintedMap(512, 128, (ink, random) => {
    for (let i = 0; i < 170; i++) {
      const angle = random() * Math.PI * 2, distance = Math.sqrt(random());
      const x = 256 + Math.cos(angle) * distance * 190;
      const y = 65 + Math.sin(angle) * distance * 31 + Math.sin(x * .016) * 6;
      const width = 17 + random() * 54;
      const height = 3 + random() * 17;
      ink.save();
      ink.translate(x, y);
      ink.scale(width, height);
      const soft = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
      soft.addColorStop(0, "#f5deff1d");
      soft.addColorStop(.55, "#e1c9ff15");
      soft.addColorStop(1, "#e1c9ff00");
      ink.fillStyle = soft;
      ink.fillRect(-1, -1, 2, 2);
      ink.restore();
    }
    ink.save();
    ink.translate(256, 64);
    ink.scale(253, 63);
    const edge = ink.createRadialGradient(0, 0, .28, 0, 0, 1);
    edge.addColorStop(0, "#ffffffff");
    edge.addColorStop(.63, "#ffffffd0");
    edge.addColorStop(1, "#ffffff00");
    ink.globalCompositeOperation = "destination-in";
    ink.fillStyle = edge;
    ink.fillRect(-1.02, -1.02, 2.04, 2.04);
    ink.restore();
  });
}

function ghostMap(expression) {
  return paintedMap(256, 320, (ink, random) => {
    const wisps = ink.createRadialGradient(122, 128, 19, 122, 136, 112);
    wisps.addColorStop(0, "#d8c0ef71");
    wisps.addColorStop(.46, "#b19acd31");
    wisps.addColorStop(1, "#b19acd00");
    ink.fillStyle = wisps;
    ink.fillRect(0, 12, 256, 248);
    ink.save();
    ink.translate(126, 128);
    ink.rotate(expression.tilt);

    ink.beginPath();
    ink.moveTo(-49, -32);
    ink.bezierCurveTo(-55, -66, -30, -94, 4, -93);
    ink.bezierCurveTo(35, -91, 56, -67, 55, -38);
    ink.bezierCurveTo(55, -6, 39, 3, 37, 22);
    ink.bezierCurveTo(21, 54, 6, 62, -5, 58);
    ink.bezierCurveTo(-25, 52, -29, 34, -42, 19);
    ink.bezierCurveTo(-53, 5, -46, -15, -49, -32);
    const bone = ink.createLinearGradient(-48, -14, 54, -44);
    bone.addColorStop(0, "#bd9ce119");
    bone.addColorStop(.28, "#c3a9d8a1");
    bone.addColorStop(.56, "#e5d7eadb");
    bone.addColorStop(.82, "#a886c6a8");
    bone.addColorStop(1, "#a886c623");
    ink.fillStyle = bone;
    ink.fill();
    ink.save();
    ink.clip();
    for (let i = 0; i < 200; i++) {
      const x = -56 + random() * 116, y = -93 + random() * 154;
      ink.strokeStyle = i % 6 ? "#5040634a" : "#fff3ff91";
      ink.lineWidth = .45 + random() * 1.15;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.lineTo(x + 2 + random() * 7, y - random() * 6);
      ink.stroke();
    }
    ink.restore();

    const socket = "#281b3fcf";
    for (const side of [-1, 1]) {
      ink.save();
      ink.translate(side * 24, -25 + side * 2);
      ink.rotate(side * expression.eyeTilt);
      ink.fillStyle = socket;
      ink.beginPath();
      ink.ellipse(0, 0, expression.eyeWidth - side, expression.eyeHeight, 0, 0, Math.PI * 2);
      ink.fill();
      ink.strokeStyle = "#eddeefad";
      ink.lineWidth = 1.35;
      ink.beginPath();
      ink.moveTo(-13, 3);
      ink.quadraticCurveTo(0, expression.eyeHeight + 5, 12, .5);
      ink.stroke();
      ink.strokeStyle = "#684e7abf";
      ink.lineWidth = 3;
      ink.beginPath();
      ink.moveTo(-14, -expression.eyeHeight - 8);
      ink.quadraticCurveTo(0, -expression.eyeHeight - 13, 13, -expression.eyeHeight - 6);
      ink.stroke();
      ink.restore();
    }
    ink.strokeStyle = "#5e4678a8";
    ink.lineWidth = 2.8;
    ink.beginPath();
    ink.moveTo(2, -18);
    ink.quadraticCurveTo(-2, -5, -6, 6);
    ink.quadraticCurveTo(4, 11, 10, 5);
    ink.stroke();
    ink.fillStyle = socket;
    ink.beginPath();
    ink.moveTo(-expression.mouthWidth, 24);
    ink.quadraticCurveTo(0, 24 + expression.upperLip, expression.mouthWidth, 24);
    ink.quadraticCurveTo(2, 24 + expression.lowerLip, -expression.mouthWidth, 24);
    ink.fill();
    ink.restore();

    for (let i = 0; i < 39; i++) {
      const x = 86 + random() * 80;
      const y = 170 + random() * 30;
      ink.strokeStyle = i % 3 ? "#d8b8ec24" : "#e4caff4a";
      ink.lineWidth = .5 + random() * 1.6;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.bezierCurveTo(x + 4, y + 22, x + 24, y + 23, x + 33 + random() * 25, y + 39 + random() * 46);
      ink.stroke();
    }
  });
}

function makeSprite(map, width, height, color = "#ffffff") {
  const sprite = new Sprite(new SpriteMaterial({ map, color, transparent: true, depthWrite: false,
    fog: false, toneMapped: false }));
  sprite.scale.set(width, height, 1);
  return sprite;
}

export function buildLighthouseAtmosphere() {
  const group = new Group();
  const lighthouseTime = { value: 0 };
  const beamDirection = { value: new Vector3() };
  group.add(buildSky(), buildSea(lighthouseTime, beamDirection));
  const moon = makeSprite(moonMap(), 11.6, 11.6);
  moon.position.copy(moonPosition);
  moon.renderOrder = -4;
  group.add(moon);

  const mistTexture = fogMap();
  const bands = [
    [-26, 7, -21, 43, 4.2, .4], [2, 6.7, -26, 49, 5.2, .37], [25, 6.5, -23, 36, 4.4, .39],
    [-14, 1.3, -13, 24, 4.5, .61], [0, 1.4, -18, 32, 5.2, .64], [18, 1.1, -17, 28, 4.6, .48],
    [6, 1.7, -9, 17, 4.0, .44], [-13, .8, -4, 20, 3.8, .53], [14, .71, 2, 17, 3.1, .49],
    [-7, .52, 4.3, 15, 2.3, .45], [5, .69, 6.6, 17, 2.65, .42],
    [-12, .74, 12, 19, 3.3, .53], [7, .7, 13, 21, 3.2, .56],
    [-9, 2.65, 3, 11, 2.5, .22], [8, 3.2, 1, 13, 3.4, .26],
  ].map(([x, y, z, width, height, opacity], i) => {
    const sprite = makeSprite(mistTexture, width, height, i < 7 ? "#a894c1" : "#aa8fbe");
    group.add(sprite);
    return { sprite, x, y: Math.max(y, height * .44 + .24), z, opacity, phase: i * 1.61 };
  });

  const souls = [
    { x: -7.5, y: 3.55, z: 2.8, width: 3.9, tilt: -.14, eyeTilt: -.21, eyeWidth: 13, eyeHeight: 6, mouthWidth: 15, upperLip: -13, lowerLip: 10 },
    { x: 5.9, y: 3.8, z: 5.8, width: 4.1, tilt: .21, eyeTilt: -.03, eyeWidth: 11, eyeHeight: 8, mouthWidth: 21, upperLip: -11, lowerLip: 43 },
    { x: 8.1, y: 5.5, z: -.7, width: 3.8, tilt: -.21, eyeTilt: .32, eyeWidth: 15, eyeHeight: 4, mouthWidth: 19, upperLip: -7, lowerLip: 15 },
    { x: -6.5, y: 4.25, z: -6.62, width: 3.25, tilt: .21, eyeTilt: .1, eyeWidth: 12, eyeHeight: 2.8, mouthWidth: 22, upperLip: 6, lowerLip: 19 },
  ].map((face, i) => {
    const sprite = makeSprite(ghostMap(face), face.width, face.width * 1.25, "#eee1ff");
    group.add(sprite);
    return { sprite, ...face, phase: i * 2.24 };
  });
  const beam = createLighthouseBeam(lampPosition, 37, 5.05);
  const aura = makeSprite(paintedMap(96, 96, (ink) => {
    const halo = ink.createRadialGradient(48, 48, 1, 48, 48, 46);
    halo.addColorStop(0, "#fff0be95");
    halo.addColorStop(.25, "#ffcb8260");
    halo.addColorStop(.57, "#e8a66a1d");
    halo.addColorStop(1, "#e8a66a00");
    ink.fillStyle = halo;
    ink.fillRect(0, 0, 96, 96);
  }), 3.85, 3.85);
  aura.position.copy(lampPosition);
  aura.material.blending = AdditiveBlending;
  group.add(beam.mesh, aura);
  const point = new Vector3();

  return {
    group,
    move(seconds, camera) {
      lighthouseTime.value = seconds;
      const angle = 1.5 + seconds * .38;
      beamDirection.value.set(Math.sin(angle), -.115, Math.cos(angle)).normalize();
      beam.move(camera, beamDirection.value);
      aura.material.opacity = .68 + Math.sin(seconds * 2.45) * .05;
      for (const { sprite, x, y, z, opacity, phase } of bands) {
        sprite.position.set(x + Math.sin(seconds * .16 + phase) * 2.55,
          y + Math.sin(seconds * .3 + phase) * .25, z + Math.sin(seconds * .12 + phase) * 1.18);
        sprite.material.opacity = opacity * (.81 + .19 * Math.cos(seconds * .27 + phase));
      }
      for (const { sprite, x, y, z, phase } of souls) {
        const drift = seconds * .31 + phase;
        sprite.position.set(x + Math.sin(drift) * 1.6, y + Math.sin(drift * 1.64 + phase) * .51, z + Math.cos(drift * .72) * 1.37);
        sprite.material.rotation = Math.sin(drift * 1.15) * .13;
        const direction = point.subVectors(sprite.position, lampPosition).setY(0).normalize();
        const lit = Math.max(0, direction.dot(beamDirection.value)) ** 14;
        sprite.material.opacity = Math.min(1, .57 + .25 * Math.sin(drift * 1.02 + 1.74) + lit * .33);
      }
    },
  };
}
