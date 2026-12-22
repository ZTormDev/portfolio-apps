import { Color, MeshPhysicalMaterial } from "three";
import type { Color as Side } from "chess.js";

/** Lacquered wood: faint grain along the piece, and the baked occlusion applied to every light but the sun. */
export function woodMaterial(side: Side) {
  const light = side === "w";
  const m = new MeshPhysicalMaterial({
    color: light ? "#f1dfb8" : "#1c1411",
    roughness: light ? 0.42 : 0.34,
    clearcoat: light ? 0.35 : 0.7,
    clearcoatRoughness: light ? 0.3 : 0.2,
    envMapIntensity: light ? 0.9 : 1.25,
  });
  const vein = new Color(light ? "#b98848" : "#5a3322");
  m.onBeforeCompile = (s) => {
    s.uniforms.uVein = { value: vein };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float ao;\nvarying float vAo;\nvarying vec3 vWood;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAo = ao;\nvWood = position;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vAo;
varying vec3 vWood;
uniform vec3 uVein;
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  // growth rings of a trunk standing off to one side, plus fine pores
  vec3 q = vWood * vec3(1.0, 0.16, 1.0);
  float ring = length(q.xz + vec2(0.9, 0.35)) * 26.0 + n3(q * 9.0) * 1.6;
  float vein = pow(0.5 + 0.5 * sin(ring), 3.0) * 0.30 + n3(vWood * vec3(70.0, 9.0, 70.0)) * 0.16;
  diffuseColor.rgb = mix(diffuseColor.rgb, uVein, vein * 0.7);
  diffuseColor.rgb *= mix(0.72, 1.0, vAo);
}`,
      )
      .replace(
        "#include <aomap_fragment>",
        `reflectedLight.indirectDiffuse *= vAo;
reflectedLight.indirectSpecular *= mix(0.1, 1.0, vAo);
reflectedLight.directDiffuse *= mix(0.65, 1.0, vAo);
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= mix(0.05, 1.0, vAo);
#endif`,
      );
  };
  m.customProgramCacheKey = () => "wood";
  return m;
}
