import { AdditiveBlending, ShaderMaterial } from 'three';
import { accentColor } from '../theme';

/* The hover highlight: a fresnel rim in the site's accent, drawn over an
   object by children that share its geometry. Works with instancing, needs
   no post-processing, and costs nothing until something is hovered. */
let shared = null;
export function rimMaterial() {
  if (shared) return shared;
  shared = new ShaderMaterial({
    uniforms: { uColor: { value: accentColor() }, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      varying vec3 vNormalV;
      varying vec3 vViewV;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vNormalV = normalize(transformedNormal);
        vViewV = normalize(-mvPosition.xyz);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewV))), 2.4);
        gl_FragColor = vec4(uColor * (rim * 1.05 + 0.025) * uStrength, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    depthFunc: 515, // LessEqualDepth: draw on top of the object's own surface
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  return shared;
}
