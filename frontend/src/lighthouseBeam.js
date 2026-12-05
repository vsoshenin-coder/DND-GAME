import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from "three";

export function createLighthouseBeam(origin, distance, tipWidth, strength = 1) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, toneMapped: false,
    uniforms: { strength: { value: strength } },
    vertexShader: `
      varying vec2 markUv;
      void main() {
        markUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float strength;
      varying vec2 markUv;
      void main() {
        float edge = 1.0 - abs(markUv.y * 2.0 - 1.0);
        float shaft = smoothstep(0.0, .9, edge);
        float feather = exp(-markUv.x * 1.35) * (1.0 - smoothstep(.45, 1.0, markUv.x));
        float flutes = .88 + .12 * sin(markUv.y * 32.0 + markUv.x * 14.0);
        float dust = fract(sin(dot(floor(gl_FragCoord.xy), vec2(29.17, 137.91))) * 31242.9);
        gl_FragColor = vec4(.96, .58, .26, shaft * feather * flutes * (.27 + dust * .055) * strength);
        #include <colorspace_fragment>
      }
    `,
  }));
  mesh.frustumCulled = false;
  const eye = new Vector3(), widthAxis = new Vector3(), end = new Vector3(), point = new Vector3();
  const vertices = geometry.attributes.position;
  return {
    mesh,
    move(camera, direction) {
      end.copy(origin).addScaledVector(direction, distance);
      eye.subVectors(camera.position, origin);
      widthAxis.crossVectors(direction, eye).normalize();
      for (let i = 0; i < 4; i++) {
        point.copy(i < 2 ? origin : end).addScaledVector(widthAxis, (i % 2 ? 1 : -1) * (i < 2 ? .17 : tipWidth));
        vertices.setXYZ(i, point.x, point.y, point.z);
      }
      vertices.needsUpdate = true;
    },
  };
}
