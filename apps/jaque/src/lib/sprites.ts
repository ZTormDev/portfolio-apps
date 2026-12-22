import * as THREE from "three";
import type { Color, PieceSymbol } from "chess.js";
import { woodMaterial } from "./materials";
import type { Pieces } from "./pieces";

export type Sprites = Record<`${Color}${PieceSymbol}`, string>;

/** Portraits of the same 3D pieces for the 2D board and the interface. */
export function renderSprites(pieces: Pieces, size = 192): Sprites {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(size, size);
  gl.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#ffe9c8", 3.4);
  sun.position.set(-3, 4, 3);
  const rim = new THREE.DirectionalLight("#ffffff", 2.2);
  rim.position.set(4, 2, -3);
  scene.add(sun, rim, new THREE.HemisphereLight("#fff3dc", "#8a5a2a", 1.5));
  const cam = new THREE.OrthographicCamera(-0.72, 0.72, 1.44 - 0.09, -0.09, 0.1, 10);
  cam.position.set(0, 0.95, 4);
  cam.lookAt(0, 0.0, 0);
  const out = {} as Sprites;
  for (const color of ["w", "b"] as const) {
    const material = woodMaterial(color);
    if (color === "b") {
      // on flat squares the black set needs its edges lit to read
      material.color.set("#2a1d18");
      rim.intensity = 5;
    }
    for (const type of ["p", "n", "b", "r", "q", "k"] as const) {
      const mesh = new THREE.Mesh(pieces[type].geometry, material);
      mesh.rotation.y = type === "n" ? Math.PI + 0.25 : type === "b" ? 0.4 : 0;
      mesh.scale.setScalar({ p: 1.42, n: 1.3, b: 1.2, r: 1.36, q: 1.1, k: 1.0 }[type]);
      scene.add(mesh);
      gl.render(scene, cam);
      out[`${color}${type}`] = gl.domElement.toDataURL();
      scene.remove(mesh);
    }
    material.dispose();
  }
  gl.dispose();
  gl.forceContextLoss();
  return out;
}
