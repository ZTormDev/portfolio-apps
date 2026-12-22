"use client";

import { Billboard, Html, Line, OrbitControls, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { groundTrack, latLonToScene, orbitPath, satrecOf, satState, sunDirection, type Observer, type Vec3 } from "@/lib/astro";
import { CATEGORIES, CATEGORY_COLORS, type Category } from "@/lib/catalog";
import { satPosition, sats, simNow, tickSats } from "@/lib/sim";

export const ACCENT = "#ff5b2e";

type Props = {
  ready: boolean;
  visible: Record<Category, boolean>;
  selected: number | null;
  onSelect: (i: number | null) => void;
  follow: boolean;
  observer: Observer;
};

export default function Scene(props: Props) {
  // narrow screens need the camera further away for the whole globe to fit
  const start = latLonToScene(props.observer.lat, props.observer.lon, window.innerWidth < 768 ? 8.5 : 5.4);
  return (
    <Canvas
      camera={{ position: start, fov: 38, near: 0.01, far: 400 }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor("#020306")}
    >
      <Starfield />
      <Earth />
      <Atmosphere />
      {props.ready && <Satellites visible={props.visible} selected={props.selected} onSelect={props.onSelect} />}
      {props.ready && props.selected !== null && <Selection index={props.selected} follow={props.follow} />}
      <ObserverMarker observer={props.observer} />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.45}
        zoomSpeed={0.7}
        minDistance={1.25}
        maxDistance={16}
      />
    </Canvas>
  );
}

/* ------------------------------- Earth ------------------------------- */

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D waterMap;
  uniform vec3 sunDir;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vWorldPos);
    float d = dot(n, sunDir);
    float day = smoothstep(-0.10, 0.22, d);

    vec3 dayC = texture2D(dayMap, vUv).rgb * (0.06 + 1.1 * max(d, 0.0));
    vec3 nightTex = texture2D(nightMap, vUv).rgb;
    float lights = smoothstep(0.12, 0.75, dot(nightTex, vec3(0.299, 0.587, 0.114)));
    vec3 nightC = vec3(0.006, 0.012, 0.028) + vec3(1.0, 0.68, 0.36) * lights * 1.6;

    float water = texture2D(waterMap, vUv).r;
    vec3 r = reflect(-sunDir, n);
    float spec = pow(max(dot(r, v), 0.0), 36.0) * water * 0.55;

    vec3 col = mix(nightC, dayC + spec * vec3(1.0, 0.93, 0.82), day);

    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
    col += vec3(0.32, 0.58, 1.0) * rim * (0.08 + 0.9 * day);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function Earth() {
  const [day, night, water] = useTexture(["/textures/day.webp", "/textures/night.webp", "/textures/water.webp"]);
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => {
    for (const t of [day, night]) t.colorSpace = THREE.SRGBColorSpace;
    for (const t of [day, night, water]) t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return new THREE.ShaderMaterial({
      uniforms: { dayMap: { value: day }, nightMap: { value: night }, waterMap: { value: water }, sunDir: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
    });
  }, [day, night, water, gl]);

  useFrame(() => {
    const s = sunDirection(new Date(simNow()));
    (material.uniforms.sunDir.value as THREE.Vector3).set(...s);
  });

  return (
    <mesh material={material}>
      <sphereGeometry args={[1, 128, 128]} />
    </mesh>
  );
}

function Atmosphere() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) } },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 sunDir;
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          void main() {
            float i = pow(max(0.0, 0.68 + dot(vNormal, vec3(0.0, 0.0, 1.0))), 4.0);
            float lit = smoothstep(-0.35, 0.4, dot(vWorldNormal, sunDir));
            gl_FragColor = vec4(vec3(0.33, 0.6, 1.0) * i * (0.12 + lit), 1.0);
          }`,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useFrame(() => (material.uniforms.sunDir.value as THREE.Vector3).set(...sunDirection(new Date(simNow()))));
  return (
    <mesh material={material} scale={1.09}>
      <sphereGeometry args={[1, 64, 64]} />
    </mesh>
  );
}

function Starfield() {
  const geometry = useMemo(() => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const n = 5000;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u) * 150;
      pos.set([r * Math.cos(th), u * 150, r * Math.sin(th)], i * 3);
      const b = 0.35 + Math.pow(rand(), 6) * 0.9;
      const warm = rand();
      col.set([b * (0.85 + warm * 0.15), b * 0.92, b * (1.05 - warm * 0.2)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  return (
    <points geometry={geometry}>
      <pointsMaterial size={1.4} sizeAttenuation={false} vertexColors transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}

/* ----------------------------- Satellites ----------------------------- */

const satVertex = /* glsl */ `
  attribute vec3 posB;
  attribute float cat;
  uniform float uMix;
  uniform float uVisible[7];
  uniform vec3 uColors[7];
  uniform float uPR;
  uniform vec3 uSun;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = mix(position, posB, uMix);
    int c = int(cat + 0.5);
    float vis = uVisible[c] * step(1.02, length(p));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float along = dot(p, uSun);
    float shadow = (along < 0.0 && length(p - along * uSun) < 1.0) ? 1.0 : 0.0;
    vColor = uColors[c] * (1.0 - 0.6 * shadow);
    vAlpha = vis * (1.0 - 0.4 * shadow);

    float base = c == 0 ? 7.0 : 2.3;
    gl_PointSize = vis < 0.5 ? 0.0 : base * uPR * clamp(3.4 / -mv.z, 0.55, 1.9);
  }
`;
const satFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(vColor, smoothstep(0.5, 0.15, d) * vAlpha);
  }
`;

function Satellites({
  visible,
  selected,
  onSelect,
}: {
  visible: Record<Category, boolean>;
  selected: number | null;
  onSelect: (i: number | null) => void;
}) {
  const { camera, gl, size } = useThree();
  const n = sats.meta.length;
  const version = useRef(-1);
  const mixRef = useRef(0);
  const mouse = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<number | null>(null);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("posB", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const cat = new Float32Array(n);
    sats.meta.forEach((m, i) => (cat[i] = CATEGORIES.indexOf(m.cat)));
    g.setAttribute("cat", new THREE.BufferAttribute(cat, 1));
    return g;
  }, [n]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMix: { value: 0 },
          uVisible: { value: CATEGORIES.map(() => 1) },
          uColors: { value: CATEGORIES.map((c) => new THREE.Color(CATEGORY_COLORS[c])) },
          uPR: { value: 1 },
          uSun: { value: new THREE.Vector3(1, 0, 0) },
        },
        vertexShader: satVertex,
        fragmentShader: satFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    material.uniforms.uVisible.value = CATEGORIES.map((c) => (visible[c] ? 1 : 0));
  }, [visible, material]);

  // pointer handling on the canvas element (cheaper than R3F raycasting 15k points)
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top, moved: true };
    };
    const leave = () => {
      mouse.current = null;
      hoverRef.current = null;
      setHover(null);
    };
    const pdown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      // on touch there is no hover: pick at the tap position first
      if (e.pointerType !== "mouse") {
        move(e);
        hoverRef.current = pick(e.clientX - el.getBoundingClientRect().left, e.clientY - el.getBoundingClientRect().top);
      }
      if (hoverRef.current !== null) onSelect(hoverRef.current);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", pdown);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", pdown);
      el.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pick reads refs only
  }, [gl, onSelect]);

  const v = useMemo(() => new THREE.Vector3(), []);
  function pick(mx: number, my: number): number | null {
    const cur = sats.current;
    if (!cur) return null;
    const vis = material.uniforms.uVisible.value as number[];
    const cam = camera.position;
    const camLen2 = cam.lengthSq();
    let best: number | null = null;
    let bestD = 12 * 12;
    for (let i = 0; i < n; i++) {
      if (!vis[CATEGORIES.indexOf(sats.meta[i].cat)]) continue;
      const p = satPosition(i, mixRef.current)!;
      if (p[0] * p[0] + p[1] * p[1] + p[2] * p[2] < 1.04) continue;
      v.set(p[0], p[1], p[2]);
      // hidden behind the globe? (segment camera→point intersects the unit sphere)
      const dx = v.x - cam.x, dy = v.y - cam.y, dz = v.z - cam.z;
      const a = dx * dx + dy * dy + dz * dz;
      const b = 2 * (cam.x * dx + cam.y * dy + cam.z * dz);
      const disc = b * b - 4 * a * (camLen2 - 1);
      if (disc > 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t > 0 && t < 1) continue;
      }
      v.project(camera);
      if (v.z > 1) continue;
      const sx = ((v.x + 1) / 2) * size.width;
      const sy = ((1 - v.y) / 2) * size.height;
      const d = (sx - mx) ** 2 + (sy - my) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  useFrame(({ gl: renderer }) => {
    const now = simNow();
    const mix = tickSats(now);
    mixRef.current = mix;
    if (sats.current && version.current !== sats.version) {
      version.current = sats.version;
      const pa = geometry.getAttribute("position") as THREE.BufferAttribute;
      const pb = geometry.getAttribute("posB") as THREE.BufferAttribute;
      (pa.array as Float32Array).set(sats.current.a);
      (pb.array as Float32Array).set(sats.current.b);
      pa.needsUpdate = true;
      pb.needsUpdate = true;
    }
    material.uniforms.uMix.value = mix;
    material.uniforms.uPR.value = renderer.getPixelRatio();
    (material.uniforms.uSun.value as THREE.Vector3).set(...sunDirection(new Date(now)));

    const m = mouse.current;
    if (m?.moved) {
      m.moved = false;
      const h = pick(m.x, m.y);
      if (h !== hoverRef.current) {
        hoverRef.current = h;
        setHover(h);
        gl.domElement.style.cursor = h === null ? "" : "pointer";
      }
    }
  });

  const hoverPos = hover !== null && hover !== selected ? satPosition(hover, mixRef.current) : null;
  return (
    <>
      <points geometry={geometry} material={material} frustumCulled={false} />
      {hoverPos && hover !== null && (
        <Html position={hoverPos} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className="-translate-y-1/2 translate-x-3 whitespace-nowrap border border-white/15 bg-black/80 px-2 py-1 font-mono text-[11px] text-white">
            <span className="mr-1.5 inline-block size-1.5" style={{ background: CATEGORY_COLORS[sats.meta[hover].cat] }} />
            {sats.meta[hover].name}
          </div>
        </Html>
      )}
    </>
  );
}

/* ------------------------------ Selection ----------------------------- */

function Selection({ index, follow }: { index: number; follow: boolean }) {
  const meta = sats.meta[index];
  const rec = useMemo(() => satrecOf(meta), [meta]);
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const [paths, setPaths] = useState<{ orbit: Vec3[]; track: Vec3[] } | null>(null);
  const lastPath = useRef(0);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, clock }) => {
    const now = simNow();
    const st = satState(rec, new Date(now));
    if (!st || !group.current) return;
    group.current.position.set(...st.pos);
    if (ring.current) {
      const s = 1 + 0.25 * Math.sin(clock.elapsedTime * 3);
      ring.current.scale.setScalar(s);
    }
    // recompute orbit ring + ground track every ~0.5 s of wall time (cheap: ~500 propagations)
    if (clock.elapsedTime - lastPath.current > 0.5 || !paths) {
      lastPath.current = clock.elapsedTime;
      const date = new Date(now);
      setPaths({ orbit: orbitPath(rec, date, meta.periodMin), track: groundTrack(rec, date, -meta.periodMin * 0.5, meta.periodMin * 1.5) });
    }
    if (follow) {
      const dist = camera.position.length();
      tmp.set(...st.pos).normalize().multiplyScalar(Math.max(dist, Math.hypot(...st.pos) + 1.2));
      camera.position.lerp(tmp, 0.06);
      controls?.update();
    }
  });

  const scale = Math.min(Math.max(meta.apogeeKm / 6371, 0.04), 1) * 0.05 + 0.02;
  return (
    <>
      {paths && paths.orbit.length > 2 && <Line points={paths.orbit} color={ACCENT} lineWidth={1.4} transparent opacity={0.85} />}
      {paths && paths.track.length > 2 && (
        <Line points={paths.track} color={ACCENT} lineWidth={1} dashed dashSize={0.012} gapSize={0.01} transparent opacity={0.6} />
      )}
      <group ref={group}>
        <Billboard>
          <mesh ref={ring}>
            <ringGeometry args={[scale * 0.55, scale * 0.66, 48]} />
            <meshBasicMaterial color={ACCENT} transparent opacity={0.95} depthTest={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[scale * 0.22, 24]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} />
          </mesh>
        </Billboard>
      </group>
    </>
  );
}

function ObserverMarker({ observer }: { observer: Observer }) {
  const pos = latLonToScene(observer.lat, observer.lon, 1.002);
  const normal = useMemo(() => new THREE.Vector3(...pos).normalize(), [pos]);
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), [normal]);
  return (
    <group position={pos} quaternion={q}>
      <mesh>
        <ringGeometry args={[0.012, 0.017, 40]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh>
        <ringGeometry args={[0.035, 0.037, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
