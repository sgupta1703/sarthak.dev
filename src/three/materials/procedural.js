import { NOISE, BUMP } from './glsl';

/* Adds procedural GLSL to a built-in PBR material without giving up its
   lighting, shadows or IBL. Available in the fragment hooks:
   vDkPos (object space, before instancing), vDkWorld, vDkNormal (object),
   plus three's diffuseColor, roughnessFactor, metalnessFactor, normal,
   totalEmissiveRadiance. `pattern` runs first; declare shared values there.
   `height` (a float expression) bumps the normal by `bump` strength. */
export function procedural(material, { key, uniforms = {}, defines = {}, pattern = '', color = '', roughness = '', metalness = '', height = '', bump = 0, emissive = '', fragmentHead = '' }) {
  material.userData.dkUniforms = uniforms;
  material.defines = { ...(material.defines || {}), ...defines };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDkPos;\nvarying vec3 vDkWorld;\nvarying vec3 vDkNormal;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 dkLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dkLocal = instanceMatrix * dkLocal;
        #endif
        vDkPos = transformed;
        vDkWorld = (modelMatrix * dkLocal).xyz;
        vDkNormal = normalize(objectNormal);`);
    const uniformDecl = Object.entries(uniforms).map(([name, u]) => {
      const v = u.value;
      const type = typeof v === 'number' ? 'float' : v?.isColor ? 'vec3' : v?.isVector2 ? 'vec2' : v?.isVector3 ? 'vec3' : v?.isVector4 ? 'vec4' : v?.isTexture ? 'sampler2D' : 'float';
      return `uniform ${type} ${name};`;
    }).join('\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDkPos;
        varying vec3 vDkWorld;
        varying vec3 vDkNormal;
        ${uniformDecl}
        ${NOISE}
        ${BUMP}
        ${fragmentHead}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${pattern}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${roughness}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metalness}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${height ? `normal = dkBump(-vViewPosition, normal, ${height}, ${bump.toFixed(5)});` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
