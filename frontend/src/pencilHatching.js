export function withPencilHatching(surface, hatching, scale = 1) {
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.pencilStrength = { value: hatching };
    shader.uniforms.pencilScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 pencilPoint;\nvarying vec3 pencilNormal;\nuniform float pencilScale;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npencilPoint = position * pencilScale;\npencilNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 pencilPoint;
        varying vec3 pencilNormal;
        uniform float pencilStrength;
        float pencilNoise(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float inkStroke(vec2 paper, vec2 direction, float density) {
          float along = dot(paper, vec2(-direction.y, direction.x));
          float phase = dot(paper, direction) * density + sin(along * 29.0) * .075;
          float pixelWidth = fwidth(phase);
          float row = floor(phase);
          float variation = pencilNoise(vec2(row, density));
          float offset = (variation - .5) * .21;
          float width = mix(.073, .133, variation);
          float edge = max(.018, pixelWidth * .42);
          float stroke = 1.0 - smoothstep(max(0.0, width - edge), width + edge,
            abs(fract(phase) - .5 - offset));
          float segments = along * 4.1 + variation * 2.3;
          float length = mix(.69, .97, pencilNoise(vec2(row, floor(segments))));
          float taper = smoothstep(.0, .085, fract(segments))
            * (1.0 - smoothstep(length - .09, length, fract(segments)));
          return stroke * taper * (1.0 - smoothstep(.42, .94, pixelWidth));
        }`)
      .replace('#include <opaque_fragment>', `
        vec3 axis = abs(normalize(pencilNormal));
        vec2 paper = axis.y > max(axis.x, axis.z) ? pencilPoint.xz
          : (axis.x > axis.z ? pencilPoint.zy : pencilPoint.xy);
        float grain = pencilNoise(floor(paper * 280.0));
        float shade = 1.0 - smoothstep(.10, .66, dot(outgoingLight, vec3(.299, .587, .114)));
        float tone = pencilStrength * mix(.42, 1.24, shade);
        float primary = inkStroke(paper, vec2(.82, .57), 29.0);
        float cross = inkStroke(paper, vec2(-.59, .81), 21.0);
        float firstPass = primary * min(tone * 1.16, .52);
        float secondPass = cross * smoothstep(.69, .97, shade) * min(tone * .46, .22);
        float inkCoverage = 1.0 - (1.0 - firstPass) * (1.0 - secondPass);
        outgoingLight *= .974 + grain * .052;
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.19, .145, .12), inkCoverage);
        #include <opaque_fragment>`);
  };
  return surface;
}
