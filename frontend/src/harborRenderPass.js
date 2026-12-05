import {
  AlwaysDepth, Camera, DepthTexture, HalfFloatType, Mesh, NearestFilter, PlaneGeometry, Scene,
  ShaderMaterial, UnsignedByteType, UnsignedIntType, WebGLRenderTarget,
} from "three";

export const harborMotionLayer = 1;

export function createHarborRenderPass(renderer, scene, camera) {
  const cache = new WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    samples: Math.min(4, renderer.capabilities.maxSamples),
  });
  const composite = new Scene();
  const screenCamera = new Camera();
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: {
      baseColor: { value: cache.texture },
      baseDepth: { value: cache.depthTexture },
    },
    vertexShader: `
      varying vec2 uvScreen;
      void main() {
        uvScreen = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D baseColor;
      uniform sampler2D baseDepth;
      varying vec2 uvScreen;
      void main() {
        gl_FragDepth = texture2D(baseDepth, uvScreen).r;
        gl_FragColor = texture2D(baseColor, uvScreen);
        if (gl_FragDepth < 1.0) {
          #include <tonemapping_fragment>
        }
        #include <colorspace_fragment>
      }
    `,
    depthFunc: AlwaysDepth,
  }));
  quad.frustumCulled = false;
  composite.add(quad);
  let valid = false;

  return {
    resize() {
      cache.setSize(renderer.domElement.width, renderer.domElement.height);
      valid = false;
    },
    draw(sceneChanged) {
      if (sceneChanged || renderer.shadowMap.needsUpdate) {
        valid = false;
        renderer.render(scene, camera);
        return;
      }
      const layerMask = camera.layers.mask;
      if (!valid) {
        camera.layers.set(0);
        renderer.setRenderTarget(cache);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        valid = true;
      }
      // Restore both color and depth so boats and foam are still occluded by the dock.
      renderer.render(composite, screenCamera);
      const background = scene.background;
      scene.background = null;
      camera.layers.set(harborMotionLayer);
      renderer.autoClear = false;
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = true;
        camera.layers.mask = layerMask;
        scene.background = background;
      }
    },
    dispose() {
      cache.dispose();
      quad.geometry.dispose();
      quad.material.dispose();
    },
  };
}
