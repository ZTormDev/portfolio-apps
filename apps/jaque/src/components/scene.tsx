"use client";

import { Environment, Lightformer, PerformanceMonitor, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { PieceSymbol, Square } from "chess.js";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { woodMaterial } from "@/lib/materials";
import type { Pieces } from "@/lib/pieces";
import { boardTexture, contactTexture, tableTexture, windowTexture } from "@/lib/textures";
import { place, squareAt, type Man } from "@/lib/timeline";

export const TABLE = "#d8982a";
const BLUE = "#1f4e79";
const DROP = -0.34; // table height; the board top is 0

export type Arrow = { from: Square; to: Square; weight: number };
export type BoardProps = {
  men: Man[];
  heights: Record<PieceSymbol, number>;
  targets: Map<Square, boolean>; // legal squares of the selected piece; true when it captures
  selected: Square | null;
  last: [Square, Square] | null;
  check: Square | null;
  movable: (m: Man) => boolean;
  onSelect: (s: Square | null) => void;
  onMove: (from: Square, to: Square) => void;
};

type Grab = { id: string; x: number; z: number; square: Square; moved: boolean } | null;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Captured pieces line up behind the far edge of the board, each colour on its half. */
function tray(m: Man, flipped: boolean): [number, number] {
  const s = flipped ? -1 : 1;
  const side = m.color === "b" ? 1 : -1;
  return [s * side * (0.52 + (m.out % 8) * 0.55), -s * (5.1 + Math.floor(m.out / 8) * 0.62)];
}

function Piece({ man, pieces, material, blob, lifted, flipped, grab }: { man: Man; flipped: boolean; pieces: Pieces; material: THREE.Material; blob: THREE.Material; lifted: boolean; grab: RefObject<Grab> }) {
  const group = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const [x, z] = man.square ? place(man.square) : tray(man, flipped);
  const [home] = useState<[number, number, number]>([x, man.square ? 0 : DROP, z]); // afterwards only the animation moves it
  const anim = useRef({ t: 1, wait: 0, fx: x, fz: z, fy: 0, tx: x, tz: z, y: 0 });
  const base = (man.color === "w" ? 1 : -1) * (Math.PI / 2) - 0.42;

  useFrame((_, dt) => {
    const g = group.current!;
    const a = anim.current;
    const held = grab.current?.id === man.id && grab.current.moved ? grab.current : null;
    if (held) {
      const k = 1 - Math.exp(-dt * 26);
      g.position.x += (held.x - g.position.x) * k;
      g.position.z += (held.z - g.position.z) * k;
      a.y += (0.32 - a.y) * k;
      g.position.y = a.y;
      Object.assign(a, { t: 1, tx: 1e9 });
    } else {
      if (a.tx !== x || a.tz !== z) {
        const out = man.square === null;
        Object.assign(a, { t: 0, wait: out ? 0.2 : 0, fx: g.position.x, fz: g.position.z, fy: g.position.y, tx: x, tz: z });
      }
      if (a.wait > 0) a.wait -= dt;
      else if (a.t < 1) {
        const dist = Math.hypot(a.tx - a.fx, a.tz - a.fz);
        a.t = Math.min(1, a.t + dt / (0.26 + Math.min(0.34, dist * 0.05)));
        const e = ease(a.t);
        g.position.x = a.fx + (a.tx - a.fx) * e;
        g.position.z = a.fz + (a.tz - a.fz) * e;
        const high = man.type === "n" || man.square === null ? 1.15 : 0.22;
        const floor = man.square ? 0 : DROP;
        a.y = a.fy + (floor - a.fy) * e + Math.sin(Math.PI * a.t) * Math.min(high, dist * 0.6);
        g.position.y = a.y;
      } else {
        const goal = (man.square ? 0 : DROP) + (lifted ? 0.16 : 0);
        a.y += (goal - a.y) * (1 - Math.exp(-dt * 16));
        g.position.y = a.y;
      }
    }
    const s = shadow.current!;
    const floor = g.position.x > -4.55 && g.position.x < 4.55 && Math.abs(g.position.z) < 4.55 ? 0 : DROP;
    const up = Math.max(0, g.position.y - floor);
    s.position.set(g.position.x, floor + 0.004, g.position.z);
    s.scale.setScalar(1 + up * 0.8);
    s.visible = up < 0.9;
  });

  const r = { p: 0.86, r: 0.96, n: 0.98, b: 0.96, q: 1.06, k: 1.1 }[man.type];
  return (
    <>
      <group ref={group} position={home}>
        <mesh geometry={pieces[man.type].geometry} material={material} rotation-y={man.type === "n" ? base : man.type === "b" ? base + 0.5 : man.type === "k" ? 0.35 : 0} castShadow receiveShadow />
      </group>
      <mesh ref={shadow} material={blob} rotation-x={-Math.PI / 2} renderOrder={2}>
        <planeGeometry args={[r, r]} />
      </mesh>
    </>
  );
}

type Squares = Pick<BoardProps, "targets" | "selected" | "last" | "check">;

/** Writes the state of the 64 squares into two 8 x 8 textures the board shader reads. */
function paintSquares(tint: THREE.DataTexture, marks: THREE.DataTexture, { targets, selected, last, check }: Squares) {
  const at = (s: Square) => ((Number(s[1]) - 1) * 8 + s.charCodeAt(0) - 97) * 4;
  const t = tint.image.data as Uint8Array;
  const m = marks.image.data as Uint8Array;
  t.fill(0);
  m.fill(0);
  // colours are stored as square roots, hence the lighter values
  for (const s of last ?? []) t.set([244, 190, 60, 165], at(s));
  if (selected) t.set([60, 120, 170, 225], at(selected));
  for (const [s, takes] of targets) m[at(s) + (takes ? 1 : 0)] = 255;
  if (check) m[at(check) + 2] = 235;
  tint.needsUpdate = true;
  marks.needsUpdate = true;
}

function Board({ targets, selected, last, check, font }: Squares & { font: string }) {
  const { tint, marks, material } = useMemo(() => {
    const make = () => {
      const t = new THREE.DataTexture(new Uint8Array(256), 8, 8);
      t.needsUpdate = true;
      return t;
    };
    const tint = make();
    const marks = make();
    const material = new THREE.MeshPhysicalMaterial({ map: boardTexture(font), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35 });
    material.onBeforeCompile = (s) => {
      s.uniforms.uTint = { value: tint };
      s.uniforms.uMarks = { value: marks };
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uTint, uMarks;").replace(
        "#include <map_fragment>",
        `#include <map_fragment>
{
  vec2 b = vMapUv * 9.0 - 0.5;
  if (b.x > 0.0 && b.y > 0.0 && b.x < 8.0 && b.y < 8.0) {
    vec4 t = texture2D(uTint, b / 8.0), m = texture2D(uMarks, b / 8.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb * t.rgb, t.a);
    float r = length(fract(b) - 0.5), w = fwidth(b.x);
    float ink = m.r * smoothstep(0.155 + w, 0.155 - w, r) + m.g * smoothstep(0.375 - w, 0.375 + w, r) * smoothstep(0.455 + w, 0.455 - w, r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.075, 0.19), min(1.0, ink) * 0.92);
    float halo = m.b * smoothstep(0.52, 0.2, r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.72, 0.05), halo);
  }
}`,
      );
    };
    return { tint, marks, material };
  }, [font]);

  useEffect(() => paintSquares(tint, marks, { targets, selected, last, check }), [tint, marks, targets, selected, last, check]);

  return (
    <>
      <RoundedBox args={[9.16, -DROP, 9.16]} radius={0.05} smoothness={4} position={[0, DROP / 2 - 0.002, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#1d120e" roughness={0.4} clearcoat={0.6} clearcoatRoughness={0.25} />
      </RoundedBox>
      <mesh rotation-x={-Math.PI / 2} material={material} receiveShadow>
        <planeGeometry args={[9, 9]} />
      </mesh>
    </>
  );
}

function ArrowMesh({ from, to, weight }: Arrow) {
  const [x0, z0] = place(from);
  const [x1, z1] = place(to);
  const len = Math.hypot(x1 - x0, z1 - z0);
  const shape = useMemo(() => {
    const w = 0.055 + 0.05 * weight;
    const end = len - 0.08;
    const s = new THREE.Shape();
    s.moveTo(0.3, -w);
    s.lineTo(end - 0.4, -w);
    s.lineTo(end - 0.46, -w * 2.9);
    s.lineTo(end, 0);
    s.lineTo(end - 0.46, w * 2.9);
    s.lineTo(end - 0.4, w);
    s.lineTo(0.3, w);
    return s;
  }, [len, weight]);
  return (
    <group position={[x0, 0.006 + weight * 0.004, z0]} rotation-y={-Math.atan2(z1 - z0, x1 - x0)}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow renderOrder={1}>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color={BLUE} roughness={0.6} transparent opacity={0.45 + 0.5 * weight} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** The table and the late sun coming through a window. The sun always falls from behind the rival. */
function Room({ flipped }: { flipped: boolean }) {
  const sun = useRef<THREE.Group>(null);
  const light = useRef<THREE.SpotLight>(null);
  const slide = useMemo(() => windowTexture(), []);
  const table = useMemo(() => {
    const t = tableTexture(TABLE);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 5);
    return t;
  }, []);
  useEffect(() => {
    light.current!.target = sun.current!.children[1];
  }, []);
  useFrame((_, dt) => {
    const goal = flipped ? Math.PI : 0;
    const g = sun.current!;
    g.rotation.y += (goal - g.rotation.y) * (1 - Math.exp(-dt * 2.5));
  });
  return (
    <>
      <group ref={sun}>
        <spotLight ref={light} position={[-13, 15.5, -14]} angle={0.36} penumbra={0.4} decay={0} intensity={5.0} color="#fff0d2" map={slide} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={3.2} shadow-bias={-0.0004} shadow-normalBias={0.018} shadow-camera-near={10} shadow-camera-far={40} />
        <object3D position={[0.6, 0, 0.4]} />
      </group>
      <hemisphereLight args={["#fff6e6", "#c98a3a", 0.85]} />
      <Environment resolution={256} frames={1} environmentIntensity={0.55}>
        <color attach="background" args={["#6b4a22"]} />
        <Lightformer intensity={5} color="#ffe9c4" position={[-6, 5, -7]} scale={[5, 6, 1]} target={[0, 0, 0]} />
        <Lightformer intensity={1.6} color="#dfeaff" position={[7, 6, 3]} scale={[7, 5, 1]} target={[0, 0, 0]} />
        <Lightformer intensity={1.1} color="#fff1d8" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[9, 9, 1]} />
        <Lightformer intensity={1.2} color="#ffd9a0" position={[-3, 1.5, 9]} scale={[9, 2.5, 1]} target={[0, 0, 0]} />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position-y={DROP} receiveShadow>
        <planeGeometry args={[70, 70]} />
        <meshStandardMaterial map={table} roughness={0.82} />
      </mesh>
    </>
  );
}

export type Frame = { left: number; right: number; top: number; bottom: number }; // pixels covered by the interface
type Pose = { az: number; pol: number; zoom: number };

/** Camera, orbiting and piece handling live together because they share the same pointer. */
function Hands({ board, frame, flipped, drifting, grab }: { board: BoardProps; frame: Frame; flipped: boolean; drifting: boolean; grab: RefObject<Grab> }) {
  const { camera, gl, size } = useThree();
  const pose = useRef<Pose>({ az: 0, pol: 0.9, zoom: 1.1 });
  const goal = useRef<Pose>({ az: 0, pol: 0.82, zoom: 1 });
  const live = useRef(board);
  useEffect(() => {
    live.current = board;
  }, [board]);
  useEffect(() => {
    const g = goal.current;
    g.az = (flipped ? Math.PI : 0) + Math.PI * 2 * Math.round((pose.current.az - (flipped ? Math.PI : 0)) / (Math.PI * 2));
    g.pol = 0.82;
    g.zoom = 1;
  }, [flipped]);

  useFrame(({ clock }, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const p = pose.current;
    const g = goal.current;
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 4.2);
    const drift = drifting ? Math.sin(clock.elapsedTime * 0.12) * 0.32 : 0;
    p.az += (g.az + drift - p.az) * k * (drifting ? 0.3 : 1);
    p.pol += (g.pol - p.pol) * k;
    p.zoom += (g.zoom - p.zoom) * k;
    const { width: w, height: h } = size;
    const freeW = w - frame.left - frame.right;
    const freeH = h - frame.top - frame.bottom;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const spread = 4.75 * (Math.abs(Math.cos(p.az)) + Math.abs(Math.sin(p.az)) * 0.9);
    const dist = Math.max((spread * 1.04) / ((tan * freeW) / h), (4.9 * Math.cos(p.pol) + 1.7) / ((tan * freeH) / h)) / p.zoom + 1.6;
    cam.position.set(Math.sin(p.az) * Math.sin(p.pol) * dist, Math.cos(p.pol) * dist, Math.cos(p.az) * Math.sin(p.pol) * dist);
    cam.lookAt(0, 0.32, 0);
    cam.setViewOffset(w, h, (frame.right - frame.left) / 2, (frame.bottom - frame.top) / 2, w, h);
  });

  useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const spin = { on: false, x: 0, y: 0, moved: false };
    const touches = new Map<number, { x: number; y: number }>();
    let height = 0; // where on the piece it was grabbed

    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      return ray.ray;
    };
    const floor = (r: THREE.Ray, y: number) => {
      const t = (y - r.origin.y) / r.direction.y;
      return { x: r.origin.x + r.direction.x * t, z: r.origin.z + r.direction.z * t };
    };
    /** Closest piece under the pointer, treating each one as an upright cylinder. */
    const pick = (r: THREE.Ray) => {
      let best: { man: Man; t: number; y: number } | null = null;
      for (const man of live.current.men) {
        if (!man.square) continue;
        const [x, z] = place(man.square);
        const R = 0.27;
        const ox = r.origin.x - x;
        const oz = r.origin.z - z;
        const a = r.direction.x ** 2 + r.direction.z ** 2;
        const b = ox * r.direction.x + oz * r.direction.z;
        const d = b * b - a * (ox * ox + oz * oz - R * R);
        if (d < 0) continue;
        const h = live.current.heights[man.type];
        let t = (-b - Math.sqrt(d)) / a;
        let y = r.origin.y + r.direction.y * t;
        if (y > h) {
          t = (h - r.origin.y) / r.direction.y;
          y = h;
          if ((ox + r.direction.x * t) ** 2 + (oz + r.direction.z * t) ** 2 > R * R) continue;
        }
        if (y >= 0 && (!best || t < best.t)) best = { man, t, y };
      }
      return best;
    };

    const down = (e: PointerEvent) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.button !== 0 || touches.size > 1) {
        grab.current = null;
        return;
      }
      el.setPointerCapture(e.pointerId);
      const b = live.current;
      const r = aim(e);
      const hit = pick(r);
      const at = floor(r, 0);
      const under = squareAt(at.x, at.z);
      const goalSquare = hit && b.targets.has(hit.man.square!) ? hit.man.square! : under && b.targets.has(under) && !(hit && b.movable(hit.man)) ? under : null;
      if (b.selected && goalSquare) return b.onMove(b.selected, goalSquare);
      if (hit && b.movable(hit.man)) {
        height = hit.y;
        const p = floor(r, height);
        grab.current = { id: hit.man.id, square: hit.man.square!, ...p, moved: false };
        Object.assign(spin, { on: false, x: e.clientX, y: e.clientY });
        el.style.cursor = "grabbing";
        b.onSelect(b.selected === hit.man.square ? null : hit.man.square);
        return;
      }
      Object.assign(spin, { on: true, x: e.clientX, y: e.clientY, moved: false });
    };
    const move = (e: PointerEvent) => {
      const held = grab.current;
      if (held) {
        if (!held.moved && Math.hypot(e.clientX - spin.x, e.clientY - spin.y) < 6) return;
        if (!held.moved) live.current.onSelect(held.square);
        held.moved = true;
        Object.assign(held, floor(aim(e), height + 0.32));
        return;
      }
      if (touches.size === 2 && touches.has(e.pointerId)) {
        const spread = () => {
          const [a, b] = [...touches.values()];
          return Math.hypot(a.x - b.x, a.y - b.y);
        };
        const before = spread();
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        goal.current.zoom = Math.min(2.2, Math.max(0.7, (goal.current.zoom * spread()) / Math.max(1, before)));
        return;
      }
      if (spin.on) {
        const dx = e.clientX - spin.x;
        const dy = e.clientY - spin.y;
        if (Math.hypot(dx, dy) > 4) spin.moved = true;
        goal.current.az -= dx * 0.006;
        goal.current.pol = Math.min(1.32, Math.max(0.04, goal.current.pol - dy * 0.005));
        Object.assign(spin, { x: e.clientX, y: e.clientY });
        return;
      }
      if (e.pointerType === "mouse") {
        const r = aim(e);
        const hit = pick(r);
        const at = floor(r, 0);
        const s = hit?.man.square ?? squareAt(at.x, at.z);
        el.style.cursor = (hit && live.current.movable(hit.man)) || (s && live.current.targets.has(s)) ? "pointer" : "grab";
      }
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      const held = grab.current;
      grab.current = null;
      el.style.cursor = "";
      if (held?.moved) {
        const to = squareAt(held.x, held.z);
        if (to && live.current.targets.has(to)) live.current.onMove(held.square, to);
        else live.current.onSelect(null);
      } else if (spin.on && !spin.moved) live.current.onSelect(null);
      spin.on = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      goal.current.zoom = Math.min(2.2, Math.max(0.7, goal.current.zoom * Math.exp(-e.deltaY * 0.0012)));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [camera, gl, grab]);
  return null;
}

export default function Scene({ board, pieces, arrows, frame, flipped, drifting, font }: { board: BoardProps; pieces: Pieces; arrows: Arrow[]; frame: Frame; flipped: boolean; drifting: boolean; font: string }) {
  const grab = useRef<Grab>(null);
  const [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio));
  const materials = useMemo(() => ({ w: woodMaterial("w"), b: woodMaterial("b") }), []);
  const blob = useMemo(() => new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, toneMapped: false }), []);
  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ fov: 27, near: 1, far: 120, position: [0, 14, 14] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.0;
      }}
      className="touch-none"
    >
      <color attach="background" args={[TABLE]} />
      <PerformanceMonitor bounds={() => [38, 58]} flipflops={2} onDecline={() => setDpr((d) => Math.max(0.75, d * 0.8))} />
      <Room flipped={flipped} />
      <Board targets={board.targets} selected={board.selected} last={board.last} check={board.check} font={font} />
      {arrows.map((a, i) => (
        <ArrowMesh key={`${a.from}${a.to}${i}`} {...a} />
      ))}
      {board.men.map((m) => (
        <Piece key={m.id} man={m} pieces={pieces} material={materials[m.color]} blob={blob} lifted={board.selected !== null && m.square === board.selected} flipped={flipped} grab={grab} />
      ))}
      <Hands board={board} frame={frame} flipped={flipped} drifting={drifting} grab={grab} />
    </Canvas>
  );
}
