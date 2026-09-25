import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Html, OrbitControls, PerspectiveCamera, Stars } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader, mergeBufferGeometries, SkeletonUtils, type GLTF, type OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { computeBattlePlan, enemyTier, type BattlePlan, type EnemyTier } from "@/game/battle-sprites";
import { ESTADO_COLOR, NOMBRES_SUPER, STAR_COLOR, TIPOS } from "@/game/content";
import { planetOwned } from "@/game/combat";
import { BIOME_COLORS, SUPER_GLOW } from "@/game/palette";
import { pickShipPalette, pickShipWear, type ShipPalette } from "@/game/ship-palettes";
import { useGame } from "@/game/store";
import type { Planeta } from "@/game/types";
import {
  atmosFrag,
  atmosVert,
  nebulaFrag,
  nebulaVert,
  planetFrag,
  planetVert,
  sunFrag,
  sunVert,
} from "./shaders";

function hex(c: string) {
  return new THREE.Color(c);
}

function orbitWorld(p: Planeta, elapsed: number, target: THREE.Vector3) {
  const a = p.orbitPhase + elapsed * p.orbitSpeed;
  target.set(Math.cos(a) * p.orbitRadius, 0, -Math.sin(a) * p.orbitRadius);
}

const FLIGHT_SECONDS = 1.05;
const EASE_OUT_POWER = 3;

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** EASE_OUT_POWER;
}

/**
 * A small procedural squadron that visibly flies to its target before an invasion
 * resolves, instead of the result landing instantly. No external ship model — a cone
 * hull plus an engine glow, same "nothing is a pasted asset" language as the planets.
 * The capital is almost never IN the system being viewed (you can invade anywhere
 * you've explored), so the launch point is whichever owned world sits in this system,
 * or — first contact, nothing owned here yet — the fleet arrives from hyperspace: an
 * offset point on the target's own orbit, consistent with the warp cinematic's lore.
 */
function FleetShip() {
  const sistema = useGame((s) => s.sistema);
  const cinematic = useGame((s) => s.cinematic);
  const reduced = useGame((s) => s.settings.reducedFx);
  const group = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const origin = useRef(new THREE.Vector3());
  const dest = useRef(new THREE.Vector3());
  const cur = useRef(new THREE.Vector3());

  const active = cinematic?.kind === "combat" && !reduced;
  const targetId = cinematic?.kind === "combat" ? cinematic.planetId : null;

  useEffect(() => {
    progress.current = 0;
  }, [cinematic]);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const target = targetId ? sistema.planetas.find((p) => p.id === targetId) : undefined;
    if (!active || !target) {
      g.visible = false;
      return;
    }
    const elapsed = state.clock.elapsedTime;
    orbitWorld(target, elapsed, dest.current);
    const launchPad = sistema.planetas.find((p) => p.id !== target.id && planetOwned(p.estado));
    if (launchPad) {
      orbitWorld(launchPad, elapsed, origin.current);
    } else {
      const a = target.orbitPhase + elapsed * target.orbitSpeed + 2.3;
      const r = target.orbitRadius + 13;
      origin.current.set(Math.cos(a) * r, 2.4, -Math.sin(a) * r);
    }
    g.visible = true;
    progress.current = Math.min(1, progress.current + delta / FLIGHT_SECONDS);
    const t = easeOutCubic(progress.current);
    cur.current.lerpVectors(origin.current, dest.current, t);
    g.position.copy(cur.current);
    if (progress.current < 0.98) g.lookAt(dest.current);
  });

  return (
    <group ref={group} visible={false}>
      {/* meshBasicMaterial, not meshStandardMaterial: this scene's ambientLight is ~0 by
          design (planets light themselves via their own shader's uLight, not the real
          THREE lighting pipeline), so a lit material here would render almost black. Every
          other hand-built accent in this file — rings, glow, corona — uses unlit basic
          material for the same reason. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={2.6}>
        <coneGeometry args={[0.16, 0.5, 6]} />
        <meshBasicMaterial color="#f5dfa0" />
      </mesh>
      <mesh position={[0, 0, 0.85]} rotation={[Math.PI / 2, 0, 0]} scale={2.6}>
        <coneGeometry args={[0.06, 0.55, 5]} />
        <meshBasicMaterial color="#ffcf7a" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 1.35]} rotation={[Math.PI / 2, 0, 0]} scale={2.6}>
        <coneGeometry args={[0.1, 1.1, 5]} />
        <meshBasicMaterial color="#ffcf7a" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <pointLight color="#ffcf7a" intensity={9} distance={9} />
    </group>
  );
}

function PlanetBody({
  planet,
  selected,
  onSelect,
  labeled,
}: {
  planet: Planeta;
  selected: boolean;
  onSelect: () => void;
  labeled?: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const cinematic = useGame((s) => s.cinematic);
  const destroying = cinematic?.kind === "destroy" && cinematic.planetId === planet.id;
  const uniforms = useMemo(() => {
    const pal = BIOME_COLORS[planet.tipo];
    return {
      uC1: { value: hex(pal[0]) },
      uC2: { value: hex(pal[1]) },
      uC3: { value: hex(pal[2]) },
      uC4: { value: hex(pal[3]) },
      uC5: { value: hex(pal[4]) },
      uTime: { value: 0 },
      uType: { value: TIPOS.indexOf(planet.tipo) },
      uGaseous: { value: planet.tipo === "Gaseoso" ? 1 : 0 },
      uSeed: { value: (planet.orbitPhase + planet.radio * 0.001) % 50 },
      uDestroyed: { value: planet.estado === "destruido" && !destroying ? 1 : 0 },
      uCiv: { value: planet.civ ? 1 : 0 },
      uLight: { value: new THREE.Vector3(0, 0, 0) },
      uIce: { value: planet.tipo === "Helado" || planet.tipo === "Oceanico" ? 1 : 0 },
      uScars: { value: planet.estado === "invadido" ? 1 : 0 },
      uAllied: { value: planet.estado === "aliado" ? 1 : 0 },
    };
  }, [planet, destroying]);

  const revealed = planet.conocimiento !== "detectado" && planet.conocimiento !== "desconocido";
  const knownSuper = Boolean(planet.superTipo) && revealed;
  const baseScale = knownSuper ? 1.55 : planet.esCapital ? 1.25 : 0.85 + Math.min(planet.radio / 80000, 1) * 0.45;
  const glow = knownSuper && planet.superTipo ? SUPER_GLOW[planet.superTipo] : planet.anomalia && !revealed ? "#4ecdc4" : null;
  const showRings = planet.tipo === "Gaseoso" || (revealed && (planet.superTipo === "sagrado" || planet.superTipo === "antiguo"));
  const orbitColor = planet.estado && ESTADO_COLOR[planet.estado] ? ESTADO_COLOR[planet.estado] : selected ? "#d4b45a" : "#8a7a4a";
  const moonCount = Math.min(planet.lunas, 3);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.1);
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uDestroyed.value = planet.estado === "destruido" && !destroying ? 1 : 0;
    if (group.current) {
      group.current.rotation.y = planet.orbitPhase + state.clock.elapsedTime * planet.orbitSpeed;
    }
    if (body.current) {
      if (destroying) {
        const next = Math.max(0.02, body.current.scale.x - d * 1.6);
        body.current.scale.setScalar(next);
        body.current.rotation.y += d * 7;
        body.current.rotation.z += d * 3;
      } else {
        const target = planet.estado === "destruido" ? baseScale * 0.45 : baseScale;
        const cur = body.current.scale.x;
        const k = 1 - Math.exp(-d * 8);
        body.current.scale.setScalar(cur + (target - cur) * k);
        body.current.rotation.y += planet.spin * d;
      }
    }
    if (ring.current) {
      ring.current.rotation.z += d * 0.6;
    }
  });

  const atmos = planet.tipo !== "Cristalino" && planet.estado !== "destruido";
  const labelColor = planet.esCapital ? "#d4b45a" : planet.superTipo ? glow ?? "#d4b45a" : "#efe6d2";

  return (
    <group ref={group}>
      <group position={[planet.orbitRadius, 0, 0]}>
        <mesh
          ref={body}
          scale={baseScale}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          <icosahedronGeometry args={[1, 16]} />
          <shaderMaterial vertexShader={planetVert} fragmentShader={planetFrag} uniforms={uniforms} />
        </mesh>
        {atmos ? (
          <mesh scale={baseScale * 1.08}>
            <sphereGeometry args={[1, 32, 32]} />
            <shaderMaterial
              vertexShader={atmosVert}
              fragmentShader={atmosFrag}
              uniforms={{ uColor: { value: hex(BIOME_COLORS[planet.tipo][1]) } }}
              transparent
              depthWrite={false}
              side={THREE.BackSide}
            />
          </mesh>
        ) : null}
        {showRings && planet.estado !== "destruido" ? (
          <mesh rotation={[Math.PI / 2.4, 0.2, 0.1]} scale={baseScale}>
            <ringGeometry args={[1.45, 2.15, 64]} />
            <meshBasicMaterial color={glow ?? "#d4b45a"} transparent opacity={0.45} side={THREE.DoubleSide} />
          </mesh>
        ) : null}
        {glow && planet.estado !== "destruido" ? (
          <mesh scale={baseScale * 1.35}>
            <sphereGeometry args={[1, 16, 16]} />
            <meshBasicMaterial color={glow} transparent opacity={0.08} depthWrite={false} />
          </mesh>
        ) : null}
        {selected ? (
          <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} scale={baseScale}>
            <ringGeometry args={[1.55, 1.68, 48]} />
            <meshBasicMaterial color="#d4b45a" transparent opacity={0.92} side={THREE.DoubleSide} />
          </mesh>
        ) : null}
        {moonCount > 0 && planet.estado !== "destruido"
          ? Array.from({ length: moonCount }, (_, i) => <Moon key={i} index={i} parentScale={baseScale} />)
          : null}
        {(planet.esCapital || planet.estado === "anexado" || planet.estado === "invadido") &&
        planet.estado !== "destruido" ? (
          <Fleet parentScale={baseScale} tint={planet.esCapital ? "#d4b45a" : "#4ecdc4"} />
        ) : null}
        {destroying ? <Debris parentScale={baseScale} /> : null}
        {labeled ? (
          <Html
            position={[0, baseScale * 1.45, 0]}
            center
            distanceFactor={22}
            zIndexRange={[0, 0]}
            style={{ pointerEvents: "none", userSelect: "none" }}
          >
            <div
              style={{
                fontFamily: "Cinzel, Palatino, serif",
                fontSize: 11,
                letterSpacing: "0.12em",
                color: labelColor,
                textAlign: "center",
                whiteSpace: "nowrap",
                textShadow: "0 1px 8px #05040a",
                opacity: selected ? 1 : 0.82,
              }}
            >
              {planet.esCapital || revealed ? planet.nombre : planet.catalogo}
            </div>
          </Html>
        ) : null}
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[planet.orbitRadius - 0.014, planet.orbitRadius + 0.014, 96]} />
        <meshBasicMaterial
          color={orbitColor}
          transparent
          opacity={selected ? 0.55 : planet.estado ? 0.32 : 0.16}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function Moon({ index, parentScale }: { index: number; parentScale: number }) {
  const ref = useRef<THREE.Group>(null);
  const radius = parentScale * (1.7 + index * 0.35);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = state.clock.elapsedTime * (0.35 + index * 0.12) + index;
    }
  });
  return (
    <group ref={ref}>
      <mesh position={[radius, 0.1 * index, 0]} scale={0.12 + index * 0.03}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial color="#c8c2b4" roughness={0.9} metalness={0.05} />
      </mesh>
    </group>
  );
}

function Fleet({ parentScale, tint }: { parentScale: number; tint: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.55;
  });
  return (
    <group ref={ref}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * parentScale * 1.85, 0.15, Math.sin(a) * parentScale * 1.85]}
            rotation={[Math.PI / 2, a, 0.15]}
            scale={0.08}
          >
            <coneGeometry args={[1, 3.2, 5]} />
            <meshBasicMaterial color={tint} />
          </mesh>
        );
      })}
    </group>
  );
}

function Debris({ parentScale }: { parentScale: number }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const count = 48;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(2 * Math.random() - 1);
      const r = parentScale * (0.2 + Math.random() * 0.4);
      positions[i * 3] = Math.sin(v) * Math.cos(u) * r;
      positions[i * 3 + 1] = Math.cos(v) * r;
      positions[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r;
      velocities[i * 3] = (Math.random() - 0.5) * 4;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 4;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    (g as THREE.BufferGeometry & { userData: { vel: Float32Array } }).userData = { vel: velocities };
    return g;
  }, [parentScale]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    const d = Math.min(delta, 0.1);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const vel = (geo as THREE.BufferGeometry & { userData: { vel: Float32Array } }).userData.vel;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + vel[i * 3]! * d,
        pos.getY(i) + vel[i * 3 + 1]! * d,
        pos.getZ(i) + vel[i * 3 + 2]! * d,
      );
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#c4453c" size={0.12} sizeAttenuation />
    </points>
  );
}

function Star({ tipo }: { tipo: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const corona = useRef<THREE.Mesh>(null);
  const color = STAR_COLOR[tipo] ?? "#ffe9a8";
  const uniforms = useMemo(
    () => ({
      uColor: { value: hex(color) },
      uTime: { value: 0 },
    }),
    [color],
  );
  useFrame((state, delta) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    if (ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * 0.08;
    if (corona.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.4) * 0.04;
      corona.current.scale.setScalar(pulse);
    }
  });
  return (
    <group>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1.7, 12]} />
        <shaderMaterial vertexShader={sunVert} fragmentShader={sunFrag} uniforms={uniforms} />
      </mesh>
      <mesh ref={corona}>
        <sphereGeometry args={[2.15, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[3.1, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.06} depthWrite={false} />
      </mesh>
      <pointLight color={color} intensity={3.1} distance={80} decay={2} />
    </group>
  );
}

function Nebula() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh>
      <sphereGeometry args={[90, 24, 24]} />
      <shaderMaterial
        vertexShader={nebulaVert}
        fragmentShader={nebulaFrag}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

export function SystemScene() {
  const sistema = useGame((s) => s.sistema);
  const selected = useGame((s) => s.selectedIndex);
  const selectPlanet = useGame((s) => s.selectPlanet);
  const reduced = useGame((s) => s.settings.reducedFx);
  const cinematic = useGame((s) => s.cinematic);
  const controls = useRef<OrbitControlsImpl>(null);
  const world = useRef<THREE.Group>(null);
  const trauma = useRef(0);
  const focus = useRef(new THREE.Vector3());
  const warp = useRef(0);

  useEffect(() => {
    if (reduced) return;
    if (cinematic?.kind === "destroy") trauma.current = 1;
    else if (cinematic?.kind === "combat") trauma.current = 0.55;
    else if (cinematic?.kind === "warp") {
      trauma.current = 0.28;
      warp.current = 1;
    }
  }, [cinematic, reduced]);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.1);
    const p = sistema.planetas[selected];
    if (p) orbitWorld(p, state.clock.elapsedTime, focus.current);
    else focus.current.set(0, 0, 0);
    if (controls.current?.target) {
      controls.current.target.lerp(focus.current, 1 - Math.exp(-d * 3));
      controls.current.update();
    }
    trauma.current = Math.max(0, trauma.current - d * 1.5);
    warp.current = Math.max(0, warp.current - d * 1.1);
    if (world.current) {
      const shake = trauma.current * trauma.current;
      if (shake > 0.002) {
        world.current.position.set((Math.random() - 0.5) * shake * 0.45, (Math.random() - 0.5) * shake * 0.28, 0);
      } else {
        world.current.position.set(0, 0, 0);
      }
    }
    const cam = state.camera as THREE.PerspectiveCamera;
    if (warp.current > 0.02) {
      cam.fov = 48 + warp.current * 18;
      cam.updateProjectionMatrix();
    } else if (Math.abs(cam.fov - 48) > 0.2) {
      cam.fov += (48 - cam.fov) * (1 - Math.exp(-d * 6));
      cam.updateProjectionMatrix();
    }
  });

  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 9, 20]} fov={48} near={0.1} far={250} onUpdate={(self) => self.lookAt(0, 0, 0)} />
      <color attach="background" args={["#05040a"]} />
      <fog attach="fog" args={["#05040a", 52, 140]} />
      <ambientLight intensity={0.08} />
      {!reduced ? <Nebula /> : null}
      <Stars radius={120} depth={50} count={reduced ? 900 : 2800} factor={3.2} saturation={0} fade speed={0.4} />
      <group ref={world}>
        <Star tipo={sistema.tipo} />
        {sistema.planetas.map((p, i) => (
          <PlanetBody
            key={p.id}
            planet={p}
            selected={selected === i}
            labeled={!reduced}
            onSelect={() => selectPlanet(i)}
          />
        ))}
        <FleetShip />
      </group>
      <OrbitControls
        ref={controls}
        enablePan={false}
        minDistance={7}
        maxDistance={42}
        minPolarAngle={0.35}
        maxPolarAngle={1.45}
        enableDamping
        dampingFactor={0.08}
      />
    </>
  );
}

function MenuSceneContent() {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 4, 14]} fov={50} onUpdate={(self) => self.lookAt(0, 0, 0)} />
      <color attach="background" args={["#05040a"]} />
      <Nebula />
      <Stars radius={80} depth={40} count={1800} factor={3} saturation={0} fade speed={0.25} />
      <ambientLight intensity={0.1} />
      <MenuWorld />
    </>
  );
}

/**
 * Ten low-poly hull models (CC0, mehrasaur — "3D Spaceships Pack" on itch.io) plus 3 built
 * from scratch in Blender, all re-exported as rigged/animated glTF (see NAMED_ROLE and
 * paintByMaterialName) — each carries its own "Idle" (resting float/engine pulse) and
 * "Thrust" clip instead of a script-driven bob standing in for real motion.
 */
const SHIP_MODELS = [
  "/models/ships/ship1.glb",
  "/models/ships/ship2.glb",
  "/models/ships/ship3.glb",
  "/models/ships/ship4.glb",
  "/models/ships/ship5.glb",
  "/models/ships/ship6.glb",
  "/models/ships/ship7.glb",
  "/models/ships/ship8.glb",
  "/models/ships/ship9.glb",
  "/models/ships/tie-fighter.glb",
  "/models/ships/gen-interceptor.glb",
  "/models/ships/gen-cruiser.glb",
  "/models/ships/gen-transport.glb",
];

const TROOP_MODELS = ["/models/troops/imperio-soldado.glb"];

/** Structural-role lookup by the glTF material's own name — both the rig AI's own
 * convention (Gen*), this project's original Blender export names (Troop*), and the
 * newer hand-built Imperial soldier's own material names (Imp_*) map directly, no
 * size-ranking needed. Anything else (the itch.io pack ships' original hull
 * sub-materials, e.g. "Material.010") falls through to size-ranking in
 * paintByMaterialName below, same heuristic classifyAndColor used for raw OBJ groups. */
const NAMED_ROLE: Record<string, 0 | 1 | 2 | 3> = {
  GenHull: 0,
  GenPanel: 1,
  GenAccent: 2,
  GenEngine: 3,
  TroopPlate: 0,
  TroopArmor: 1,
  TroopGear: 2,
  TroopVisor: 3,
  Imp_Blanco: 0,
  Imp_Negro: 1,
  Arma: 1,
  Imp_Rojo: 2,
  Imp_Visor: 3,
};

/** Muzzle-flash and laser-bolt materials on the new Imperial soldier are combat VFX, not
 * body armor — they must keep their own bright color no matter which faction palette or
 * squad visor tint is being applied, and they're excluded outright from the static
 * instanced crowd (see splitGltfByRole) since a formation at rest has nothing to flash. */
const VFX_MATERIALS = new Set(["Laser", "Fogonazo"]);

/**
 * One material recipe per structural role, not just a color. Hull/panel read as brushed
 * armor plate (mid metalness, moderate roughness); accent reads as canopy glass (low
 * roughness, a faint glow so it isn't pitch black in shadow); engine is the one region
 * that's genuinely emissive — it's the ship's own light source, not just a bright color.
 * `wear` is a small per-ship deterministic roughness jitter (see pickShipWear) so sister
 * ships in the same palette variant don't read as laser-identical plastic copies.
 */
/**
 * `dull` (troops only) kills the specular hotspot smooth round shapes like a helmet dome
 * catch under the scene's strong directional key light — at ship scale that highlight
 * reads as "metal hull catching the sun," but on a small sphere repeated hundreds of times
 * it reads as a field of glossy eyeballs. Matte armor is the correct look either way.
 */
function roleMaterial(role: 0 | 1 | 2 | 3, palette: ShipPalette, wear: number, dull = false): THREE.MeshStandardMaterial {
  const jitter = (wear - 0.5) * 0.18;
  if (role === 0) {
    return new THREE.MeshStandardMaterial(
      dull
        ? { color: palette.hull, metalness: 0.05, roughness: THREE.MathUtils.clamp(0.85 + jitter, 0.7, 1) }
        : { color: palette.hull, metalness: 0.3, roughness: THREE.MathUtils.clamp(0.38 + jitter, 0.2, 0.7) },
    );
  }
  if (role === 1) {
    return new THREE.MeshStandardMaterial(
      dull
        ? { color: palette.panel, metalness: 0.05, roughness: THREE.MathUtils.clamp(0.9 + jitter, 0.75, 1) }
        : { color: palette.panel, metalness: 0.28, roughness: THREE.MathUtils.clamp(0.5 + jitter, 0.25, 0.75) },
    );
  }
  if (role === 2) {
    return new THREE.MeshStandardMaterial({
      color: palette.accent,
      metalness: 0.15,
      roughness: 0.2,
      emissive: palette.accent,
      emissiveIntensity: 0.35,
    });
  }
  // toneMapped:false sends this straight to output — at ship-engine intensity (2.2) any
  // hue this bright clips toward white, which is fine for one big exhaust glow but erases
  // the whole point of a troop's visor color (telling squads apart at a glance). Lower
  // intensity keeps it lit without cooking the color out.
  return new THREE.MeshStandardMaterial({
    color: palette.engine,
    metalness: 0.1,
    roughness: 0.3,
    emissive: palette.engine,
    emissiveIntensity: dull ? 1.1 : 2.2,
    toneMapped: false,
  });
}

/**
 * Colors a loaded glTF hierarchy by walking every mesh and reading its OWN material name
 * — "GenHull"/"GenPanel"/"GenAccent"/"GenEngine" (the rig pass's convention) or
 * "TroopPlate"/"TroopArmor"/"TroopGear"/"TroopVisor" (this project's original Blender
 * export names) map straight to a role via NAMED_ROLE. Anything unnamed (the itch.io ship
 * pack's original hull sub-materials, e.g. "Material.010") falls back to the same
 * size-ranking classifyAndColor used on raw OBJ groups — biggest unclaimed mesh is hull,
 * next is panel, and so on — filling in whichever roles the named materials didn't cover.
 */
function paintByMaterialName(root: THREE.Object3D, palette: ShipPalette, wear: number, dull = false) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  const unnamed: THREE.Mesh[] = [];
  const usedRoles = new Set<0 | 1 | 2 | 3>();
  for (const mesh of meshes) {
    const name = Array.isArray(mesh.material) ? undefined : mesh.material?.name;
    if (name && VFX_MATERIALS.has(name)) continue;
    const role = name ? NAMED_ROLE[name] : undefined;
    if (role !== undefined) {
      mesh.material = roleMaterial(role, palette, wear, dull);
      usedRoles.add(role);
    } else {
      unnamed.push(mesh);
    }
  }
  if (unnamed.length) {
    const sized = unnamed
      .map((mesh) => {
        const geo = mesh.geometry;
        const count = geo.index ? geo.index.count : (geo.attributes.position?.count ?? 0);
        return { mesh, count };
      })
      .sort((a, b) => b.count - a.count);
    const openRoles = ([0, 1, 2, 3] as const).filter((r) => !usedRoles.has(r));
    const roleSeq = openRoles.length ? openRoles : ([0, 1, 2, 3] as const);
    sized.forEach(({ mesh }, i) => {
      mesh.material = roleMaterial(roleSeq[i % roleSeq.length]!, palette, wear, dull);
    });
  }
}

function ShipModel({ path, palette, wear }: { path: string; palette: ShipPalette; wear: number }) {
  const gltf = useLoader(GLTFLoader, path);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const normalized = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    paintByMaterialName(clone, palette, wear);
    const mixer = new THREE.AnimationMixer(clone);
    const idle = THREE.AnimationClip.findByName(gltf.animations, "Idle");
    if (idle) mixer.clipAction(idle).play();
    mixerRef.current = mixer;
    return { object: clone, center, invScale: 1 / maxDim };
  }, [gltf, palette, wear]);
  useFrame((_, delta) => mixerRef.current?.update(delta));
  return (
    <group scale={normalized.invScale}>
      <primitive object={normalized.object} position={[-normalized.center.x, -normalized.center.y, -normalized.center.z]} />
    </group>
  );
}

function HangarShip({
  position,
  scale,
  flagship,
  modelIndex,
  seedKey,
}: {
  position: [number, number, number];
  scale: number;
  flagship: boolean;
  bob: number;
  modelIndex: number;
  /** Stable per-slot key (game seed + formation index) — same game, same fleet colors, every reload. */
  seedKey: string;
}) {
  // The gentle float/sway is now baked into each model's own "Idle" clip (see ShipModel) —
  // no more script-driven bob standing in for what the animation itself provides.
  // Every ship in the Fleet Hall today is the player's own — "imperial" — so variety
  // comes from the 3 hand-picked variants within that faction, not from randomizing the
  // faction itself. The palette registry (game/ship-palettes.ts) already has five more
  // factions sitting unused for whenever a rival fleet or pirate raid needs one.
  const palette = useMemo(() => pickShipPalette("imperial", seedKey), [seedKey]);
  const wear = useMemo(() => pickShipWear(seedKey), [seedKey]);
  const path = SHIP_MODELS[modelIndex % SHIP_MODELS.length]!;
  return (
    <group position={position} scale={scale} rotation={[0, Math.PI, 0]}>
      <ShipModel path={path} palette={palette} wear={wear} />
      <pointLight color={palette.light} intensity={flagship ? 2.2 : 1} distance={flagship ? 6 : 3.2} />
      <pointLight color={palette.engine} intensity={flagship ? 2.4 : 1.1} distance={flagship ? 4 : 2} position={[0, 0, -0.5]} />
    </group>
  );
}

/**
 * glTF equivalent of the old OBJ-groups slicer: each structural region is already its own
 * mesh/primitive after loading (see NAMED_ROLE), so this just sorts those meshes' geometries
 * into role buckets by name — falling back to size-ranking for anything unnamed. An
 * InstancedMesh needs ONE geometry + ONE material per draw call, so "4 role colors on one
 * rigged trooper" becomes "4 separate geometries, each instanced" once we're drawing
 * hundreds of copies. The geometry is used as-is (bind pose) for the static instanced
 * formation — see AnimatedTrooper for the one real skinned+animated copy.
 */
function splitGltfByRole(root: THREE.Object3D): Partial<Record<0 | 1 | 2 | 3, THREE.BufferGeometry>> {
  // The old gen-trooper rig was one skinned mesh already laid out in full-body bind-pose
  // space, so grabbing its per-role sub-geometry as-is was enough. The Imperial soldier is
  // a hierarchy of ~40 separate part meshes, each authored in its OWN joint's local space
  // (a pelvis mesh doesn't know where the hip empty placed it) — so every part's geometry
  // has to be baked into root-space with its rest-pose matrixWorld before it can be merged
  // with its role-mates into one static InstancedMesh geometry.
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  const byRole: Record<0 | 1 | 2 | 3, THREE.BufferGeometry[]> = { 0: [], 1: [], 2: [], 3: [] };
  const unnamed: THREE.Mesh[] = [];
  const usedRoles = new Set<0 | 1 | 2 | 3>();
  for (const mesh of meshes) {
    const name = Array.isArray(mesh.material) ? undefined : mesh.material?.name;
    if (name && VFX_MATERIALS.has(name)) continue; // muzzle flash/laser: nothing to show at rest
    const role = name ? NAMED_ROLE[name] : undefined;
    if (role !== undefined) {
      byRole[role].push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
      usedRoles.add(role);
    } else {
      unnamed.push(mesh);
    }
  }
  if (unnamed.length) {
    const sized = unnamed
      .map((mesh) => {
        const geo = mesh.geometry;
        const count = geo.index ? geo.index.count : (geo.attributes.position?.count ?? 0);
        return { mesh, count };
      })
      .sort((a, b) => b.count - a.count);
    const openRoles = ([0, 1, 2, 3] as const).filter((r) => !usedRoles.has(r));
    const roleSeq = openRoles.length ? openRoles : ([0, 1, 2, 3] as const);
    sized.forEach(({ mesh }, i) => {
      const role = roleSeq[i % roleSeq.length]!;
      byRole[role].push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    });
  }
  const result: Partial<Record<0 | 1 | 2 | 3, THREE.BufferGeometry>> = {};
  for (const role of [0, 1, 2, 3] as const) {
    const geos = byRole[role];
    if (geos.length === 0) continue;
    result[role] = geos.length === 1 ? geos[0] : (mergeBufferGeometries(geos) ?? geos[0]);
  }
  return result;
}

const TROOP_VARIANTS = 5;
const TROOP_SQUAD_VISORS = ["#4ecdc4", "#e0685c", "#e8c060", "#9a6cff", "#7dba7a"];
/** Full mode vs reduced-fx: same tradeoff the ship formation already makes, just at a much
 * higher ceiling since instancing is cheap per-instance (one matrix write, no extra draw
 * calls). Still nowhere near "one soldier per real unit" for a six-figure army — see
 * InstancedTroops below for how the gap is covered honestly instead of hidden. */
const TROOP_CAP = { full: 220, reduced: 48 };

/**
 * Renders up to TROOP_CAP soldiers with 4 draw calls per palette variant (one per role
 * geometry) no matter how many instances — instead of 4 draw calls PER SOLDIER, which is
 * what cloning HangarShip's approach thousands of times would cost. A real army the player
 * can see is worth this; the exact count (which can be in the hundreds of thousands) still
 * isn't literally renderable in a browser, so past the cap the formation reads as "dense
 * ranks fading into the fog" rather than silently lying about how many are actually drawn —
 * the 2D stat strip in FleetHall (Overlays.tsx) always shows the true jugador.sold.
 */
/** Real rig now (skins:1, joints for hips/spine/arms/legs — see gen-trooper.glb) — so a
 * click plays actual Idle->Attack->Idle animation on ONE dedicated SkinnedMesh clone
 * (AnimatedTrooper) instead of faking motion with a raw instance-matrix trick. InstancedMesh
 * itself still can't skin per-instance, so the formation stays a static bind-pose crowd and
 * only the tapped soldier gets swapped for the real animated copy, hidden again on finish. */

function AnimatedTrooper({
  gltf,
  matrix,
  palette,
  wear,
  onDone,
}: {
  gltf: GLTF;
  matrix: THREE.Matrix4;
  palette: ShipPalette;
  wear: number;
  onDone: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(pos, quat, scale);
    group.position.copy(pos);
    group.quaternion.copy(quat);
    group.scale.copy(scale);

    const clone = SkeletonUtils.clone(gltf.scene);
    paintByMaterialName(clone, palette, wear, true);
    group.add(clone);
    const mixer = new THREE.AnimationMixer(clone);
    mixerRef.current = mixer;
    const idle = THREE.AnimationClip.findByName(gltf.animations, "Idle");
    const attack = THREE.AnimationClip.findByName(gltf.animations, "Atacar");
    if (idle) mixer.clipAction(idle).play();
    let fallback: number | null = null;
    if (attack) {
      const action = mixer.clipAction(attack);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.reset().play();
      const onFinished = (e: { action: THREE.AnimationAction }) => {
        if (e.action === action) onDoneRef.current();
      };
      mixer.addEventListener("finished", onFinished);
      return () => {
        mixer.removeEventListener("finished", onFinished);
        mixer.stopAllAction();
        group.remove(clone);
      };
    }
    fallback = window.setTimeout(() => onDoneRef.current(), 700);
    return () => {
      if (fallback) window.clearTimeout(fallback);
      mixer.stopAllAction();
      group.remove(clone);
    };
  }, [gltf, matrix, palette, wear]);

  useFrame((_, delta) => mixerRef.current?.update(delta));
  return <group ref={groupRef} />;
}

function InstancedTroops({ seed }: { seed: number }) {
  const gltf = useLoader(GLTFLoader, TROOP_MODELS[0]!);
  const jugador = useGame((s) => s.jugador);
  const reduced = useGame((s) => s.settings.reducedFx);
  const cap = reduced ? TROOP_CAP.reduced : TROOP_CAP.full;
  const count = Math.max(0, Math.min(Math.floor(jugador.sold), cap));
  const [anim, setAnim] = useState<{ variant: number; index: number } | null>(null);

  const roleGeometries = useMemo(() => splitGltfByRole(gltf.scene), [gltf]);

  // Each squad gets its own visor color — the one part of the model that's always bright,
  // always facing camera, and unmistakable at a glance (emissive, not just a tinted panel)
  // — instead of every squad wearing the same teal-ish "engine" tone from the ship palette.
  // That's what actually separates soldiers visually; hull/panel/accent still come from the
  // real imperial palette so squads stay a coherent army, not a rainbow.
  const variants = useMemo(
    () =>
      Array.from({ length: TROOP_VARIANTS }, (_, i) => ({
        palette: { ...pickShipPalette("imperial", `${seed}-troop-${i}`), engine: TROOP_SQUAD_VISORS[i % TROOP_SQUAD_VISORS.length]! },
        wear: pickShipWear(`${seed}-troop-${i}`),
      })),
    [seed],
  );

  // Packed marching grid, receding into -Z like the ship rows — dense enough that a real
  // six-figure army fills the frame and fades into the scene's existing fog instead of
  // trailing off into visibly empty space. Spacing wide enough that neighbors read as
  // distinct soldiers, not a solid stacked wall.
  const columns = 34;
  const layout = useMemo(() => {
    const buckets: { matrix: THREE.Matrix4; variant: number }[][] = Array.from({ length: TROOP_VARIANTS }, () => []);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const col = i % columns;
      const row = Math.floor(i / columns);
      const x = (col - (columns - 1) / 2) * 0.62;
      const z = 2 - row * 0.72;
      const jitter = Math.sin(i * 12.9898) * 0.05;
      m.compose(
        new THREE.Vector3(x + jitter, 0, z),
        new THREE.Quaternion(),
        new THREE.Vector3(1.1, 1.1, 1.1),
      );
      const variant = i % TROOP_VARIANTS;
      buckets[variant]!.push({ matrix: m.clone(), variant });
    }
    return buckets;
  }, [count]);

  const animatedMatrix = anim ? layout[anim.variant]?.[anim.index]?.matrix : null;
  const animatedVariant = anim ? variants[anim.variant] : null;

  return (
    <group>
      {variants.map((v, vi) =>
        ([0, 1, 2, 3] as const).map((role) => {
          const geometry = roleGeometries[role];
          const matrices = layout[vi];
          if (!geometry || !matrices || matrices.length === 0) return null;
          return (
            <TroopInstanceBucket
              key={`${vi}-${role}`}
              variant={vi}
              geometry={geometry}
              material={roleMaterial(role, v.palette, v.wear, true)}
              matrices={matrices.map((m) => m.matrix)}
              anim={anim}
              onPick={(index) => setAnim({ variant: vi, index })}
            />
          );
        }),
      )}
      {anim && animatedMatrix && animatedVariant ? (
        <AnimatedTrooper
          key={`${anim.variant}-${anim.index}`}
          gltf={gltf}
          matrix={animatedMatrix}
          palette={animatedVariant.palette}
          wear={animatedVariant.wear}
          onDone={() => setAnim(null)}
        />
      ) : null}
    </group>
  );
}

function TroopInstanceBucket({
  variant,
  geometry,
  material,
  matrices,
  anim,
  onPick,
}: {
  variant: number;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  matrices: THREE.Matrix4[];
  anim: { variant: number; index: number } | null;
  onPick: (index: number) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const hiddenIndex = useRef<number | null>(null);
  const zeroScale = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    hiddenIndex.current = null;
  }, [matrices]);

  // The tapped instance is hidden (scaled to 0) while AnimatedTrooper shows the real
  // skinned+animated version in its place — restored the moment anim moves on or clears.
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const targetIndex = anim && anim.variant === variant ? anim.index : null;
    if (hiddenIndex.current !== null && hiddenIndex.current !== targetIndex) {
      const base = matrices[hiddenIndex.current];
      if (base) {
        mesh.setMatrixAt(hiddenIndex.current, base);
        mesh.instanceMatrix.needsUpdate = true;
      }
      hiddenIndex.current = null;
    }
    if (targetIndex !== null && hiddenIndex.current !== targetIndex) {
      mesh.setMatrixAt(targetIndex, zeroScale);
      mesh.instanceMatrix.needsUpdate = true;
      hiddenIndex.current = targetIndex;
    }
  });
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      frustumCulled={false}
      onClick={(e) => {
        e.stopPropagation();
        if (e.instanceId != null) onPick(e.instanceId);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    />
  );
}

function FleetHallScene() {
  const jugador = useGame((s) => s.jugador);
  const reduced = useGame((s) => s.settings.reducedFx);
  const tab = useGame((s) => s.fleetHallTab);
  const shipCount = Math.min(jugador.flota, reduced ? 9 : 19);
  // Rows receding into depth, not rings expanding outward — depth shrinks with
  // perspective on its own, so a wide back row stays inside the frame in a way a wide
  // ring at the SAME depth as everything else never does.
  const positions = useMemo(() => {
    const pts: [number, number, number][] = [[0, 0, 3]];
    let remaining = shipCount - 1;
    const rows = [
      { count: 4, z: -1, spread: 3.6 },
      { count: 6, z: -5, spread: 5.6 },
      { count: 8, z: -9.5, spread: 7.8 },
    ];
    for (const row of rows) {
      if (remaining <= 0) break;
      const n = Math.min(remaining, row.count);
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        pts.push([(t - 0.5) * 2 * row.spread, Math.sin(i * 1.7) * 0.3, row.z]);
      }
      remaining -= n;
    }
    return pts;
  }, [shipCount]);

  return (
    <>
      {tab === "soldados" ? (
        <PerspectiveCamera makeDefault position={[0, 1.3, 5.6]} fov={44} near={0.05} far={200} onUpdate={(self) => self.lookAt(0, 0.15, 1.4)} />
      ) : (
        <PerspectiveCamera makeDefault position={[0, 5, 18]} fov={44} near={0.1} far={200} onUpdate={(self) => self.lookAt(0, -0.5, -4)} />
      )}
      <color attach="background" args={["#05040a"]} />
      <fog attach="fog" args={["#05040a", 26, 65]} />
      {/* Real lit materials now (see classifyAndColor) need real lights to read as
          dimensional hulls instead of silhouettes: a warm key from camera-front-upper
          for the shading gradient across curved plating, a cool rim from behind for a
          sci-fi edge-glow, and just enough ambient that shadowed panels stay readable
          instead of dropping to pure black. */}
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 10, 14]} intensity={2.8} color="#fff4dc" />
      <directionalLight position={[-5, 4, -14]} intensity={1.4} color="#6cf0d0" />
      <pointLight position={[0, 6, 10]} intensity={1.6} distance={30} color="#ffffff" />
      {!reduced ? <Nebula /> : null}
      <Stars radius={100} depth={50} count={reduced ? 700 : 1700} factor={3} saturation={0} fade speed={0.3} />
      <Suspense fallback={null}>
        {tab === "soldados" ? (
          <InstancedTroops seed={jugador.seed} />
        ) : (
          positions.map((p, i) => (
            <HangarShip
              key={i}
              position={p}
              scale={i === 0 ? 3.6 : 2.2}
              flagship={i === 0}
              bob={i}
              modelIndex={i === 0 ? 5 : i}
              seedKey={`${jugador.seed}-${i}`}
            />
          ))
        )}
      </Suspense>
      <OrbitControls
        enablePan={false}
        minDistance={tab === "soldados" ? 1.4 : 7}
        maxDistance={tab === "soldados" ? 16 : 34}
        minPolarAngle={0.5}
        maxPolarAngle={1.3}
        enableDamping
        dampingFactor={0.08}
      />
    </>
  );
}

const IMPERIAL_BATTLE_MODEL = "/models/troops/imperio-soldado.glb";
const ENEMY_BATTLE_MODEL: Record<EnemyTier, string> = {
  primitivo: "/models/troops/enemigo-primitivo.glb",
  industrial: "/models/troops/enemigo-industrial.glb",
  avanzado: "/models/troops/enemigo-avanzado.glb",
  elite: "/models/troops/enemigo-elite.glb",
};

type BattleClip = "Idle" | "Atacar" | "Caminar" | "Morir";
type UnitState = "advance" | "fighting" | "fleeing" | "dead";
const BATTLE_UNITS_PER_SIDE = 5;
/** Rows of the battle line, in depth. The camera sits off-axis (see BattleScene3D) so this
 * separation actually reads as a formation instead of five soldiers hiding behind each
 * other; the zigzag X stagger keeps the front rank from eclipsing the back one head-on. */
const BATTLE_LANES: { z: number; xStagger: number }[] = [
  { z: -1.6, xStagger: 0.55 },
  { z: -0.8, xStagger: 0.1 },
  { z: 0, xStagger: 0.45 },
  { z: 0.8, xStagger: 0.05 },
  { z: 1.6, xStagger: 0.5 },
];
/** How far a unit may creep toward the enemy line over the course of the fight. */
const BATTLE_MAX_PUSH = 0.8;

interface UnitPlan {
  laneZ: number;
  /** Pushes back ranks away from the center line so they stay visible past the front rank. */
  laneXStagger: number;
  attackSeed: number;
  dieAtMs: number | null;
  fleeAtMs: number | null;
}

/** Per-side casualty/flee schedule derived from the same BattlePlan the DOM overlay
 * uses — built once per battle (memoized on the plan+planet), not recomputed per frame. */
function buildSideSchedule(lossShare: number, routedSide: boolean, plan: BattlePlan): UnitPlan[] {
  const n = BATTLE_UNITS_PER_SIDE;
  const deaths = Math.min(n, Math.round(lossShare * n));
  const clashStart = plan.advanceMs;
  const clashEnd = routedSide ? plan.breakMs : plan.totalMs * 0.92;
  const span = Math.max(1, clashEnd - clashStart);
  return Array.from({ length: n }, (_, i) => {
    const dies = i < deaths;
    const dieAtMs = dies ? clashStart + span * ((i + 1) / (deaths + 1)) * 0.85 + Math.random() * span * 0.1 : null;
    const fleeAtMs = routedSide && !dies ? plan.breakMs : null;
    const lane = BATTLE_LANES[i % BATTLE_LANES.length]!;
    return { laneZ: lane.z, laneXStagger: lane.xStagger, attackSeed: Math.random(), dieAtMs, fleeAtMs };
  });
}

/**
 * One rigged, skinned fighter (real bones + IK) in the multi-unit battle cutaway. Reads
 * an absolute battle clock (clockRef, updated once per frame by BattleScene3D) rather
 * than its own phase prop, so N independently-timed units can advance/fight/die/flee on
 * one shared timeline without each needing a React state update to change behavior.
 * Materials are kept as authored (unlike ShipModel/paintByMaterialName) — an enemy's
 * leather/bronze or armor palette IS the character, not a faction hull to recolor.
 */
function BattleUnit({
  path,
  standX: standXBase,
  startX: startXBase,
  faceDir,
  laneZ,
  laneXStagger,
  attackSeed,
  dieAtMs,
  fleeAtMs,
  advanceMs,
  clockRef,
  shakeRef,
}: {
  path: string;
  standX: number;
  startX: number;
  faceDir: 1 | -1;
  laneZ: number;
  laneXStagger: number;
  attackSeed: number;
  dieAtMs: number | null;
  fleeAtMs: number | null;
  advanceMs: number;
  clockRef: React.MutableRefObject<{ ms: number }>;
  /** Shared camera-trauma accumulator (see BattleCameraRig) — every unit bumps it on
   * fire/death instead of the old single-clash flash, so the shake reads as the ongoing
   * roar of a real firefight rather than one flinch at the start. */
  shakeRef: React.MutableRefObject<number>;
}) {
  // Back ranks sit further from the center line, on their own side.
  const standX = standXBase - faceDir * laneXStagger;
  const startX = startXBase - faceDir * laneXStagger;
  const gltf = useLoader(GLTFLoader, path);
  const groupRef = useRef<THREE.Group>(null);
  const rotGroupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<BattleClip, THREE.AnimationAction>>>({});
  const stateRef = useRef<UnitState>("advance");
  const nextAttackAtRef = useRef(advanceMs + attackSeed * 1000);
  const attackUntilRef = useRef(0);
  const fleeStartRef = useRef<number | null>(null);
  const fleeStartXRef = useRef(startX);
  // Creeping pressure on the enemy line: fighters don't stand rooted, they push forward
  // in short bursts between volleys, which is what makes the line look alive.
  const pushRef = useRef(0);
  const nextPushAtRef = useRef(advanceMs + 1200 + attackSeed * 2500);
  const pushUntilRef = useRef(0);
  const pushStartRef = useRef(0);
  const pushFromRef = useRef(0);
  const pushToRef = useRef(0);
  /** Battle-clock timestamp of this unit's last attack fire — read by MuzzleFlash below
   * to trigger its own short-lived particle burst without a React state update per shot. */
  const lastFireMsRef = useRef(-Infinity);

  const facing = faceDir > 0 ? -Math.PI / 2 : Math.PI / 2;

  const rig = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const height = size.y || 1.7;
    const mixer = new THREE.AnimationMixer(clone);
    const actions: Partial<Record<BattleClip, THREE.AnimationAction>> = {};
    (["Idle", "Atacar", "Caminar", "Morir"] as const).forEach((name) => {
      const clip = THREE.AnimationClip.findByName(gltf.animations, name);
      if (clip) actions[name] = mixer.clipAction(clip);
    });
    mixerRef.current = mixer;
    actionsRef.current = actions;
    // Recenter on X/Z and drop feet to y=0 in local space — these rigs' own root-bone
    // placement isn't guaranteed to sit at the origin, so anchoring by raw (x, 0, z)
    // without this used to put fighters mostly out of frame.
    return { object: clone, invScale: 1.7 / height, offset: [-center.x, -box.min.y, -center.z] as [number, number, number] };
  }, [gltf]);

  useEffect(() => {
    stateRef.current = "advance";
    nextAttackAtRef.current = advanceMs + attackSeed * 1000;
    attackUntilRef.current = 0;
    fleeStartRef.current = null;
    actionsRef.current.Caminar?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).play();
    if (groupRef.current) groupRef.current.position.set(startX, 0, laneZ);
    if (rotGroupRef.current) rotGroupRef.current.rotation.y = facing;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf]);

  useFrame((_, delta) => {
    mixerRef.current?.update(delta);
    const ms = clockRef.current.ms;
    const actions = actionsRef.current;
    const group = groupRef.current;
    if (!group) return;


    let state: UnitState;
    if (dieAtMs != null && ms >= dieAtMs) state = "dead";
    else if (fleeAtMs != null && ms >= fleeAtMs) state = "fleeing";
    else if (ms < advanceMs) state = "advance";
    else state = "fighting";

    if (state !== stateRef.current) {
      stateRef.current = state;
      if (state === "dead") {
        Object.values(actions).forEach((a) => a?.fadeOut(0.15));
        const die = actions.Morir;
        if (die) {
          die.reset();
          die.setLoop(THREE.LoopOnce, 1);
          die.clampWhenFinished = true;
          die.fadeIn(0.15).play();
        }
        shakeRef.current = Math.min(1, shakeRef.current + 0.22);
      } else if (state === "fleeing") {
        Object.values(actions).forEach((a) => a?.fadeOut(0.15));
        actions.Caminar?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).fadeIn(0.2).play();
        fleeStartRef.current = ms;
        fleeStartXRef.current = group.position.x;
        if (rotGroupRef.current) rotGroupRef.current.rotation.y = facing + Math.PI;
      } else if (state === "fighting") {
        actions.Caminar?.fadeOut(0.2);
        actions.Idle?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).fadeIn(0.2).play();
      }
    }

    if (state === "advance") {
      const t = Math.min(1, ms / Math.max(1, advanceMs));
      group.position.set(startX + (standX - startX) * t, 0, laneZ);
    } else if (state === "fleeing") {
      const fleeX = standX + (startX - standX) * 1.7;
      const t = Math.min(1, (ms - (fleeStartRef.current ?? ms)) / 1500);
      group.position.set(fleeStartXRef.current + (fleeX - fleeStartXRef.current) * t, 0, laneZ);
    } else if (state === "fighting") {
      const atk = actions.Atacar;
      const idle = actions.Idle;

      // Short forward push toward the enemy line, walked (not slid) and never past
      // BATTLE_MAX_PUSH so the two lines close distance without interpenetrating.
      if (ms >= nextPushAtRef.current && ms >= attackUntilRef.current && ms >= pushUntilRef.current) {
        const next = Math.min(BATTLE_MAX_PUSH, pushRef.current + 0.12 + Math.random() * 0.2);
        if (next > pushRef.current + 0.02) {
          pushFromRef.current = pushRef.current;
          pushToRef.current = next;
          pushRef.current = next;
          pushStartRef.current = ms;
          pushUntilRef.current = ms + 700;
          idle?.fadeOut(0.12);
          atk?.fadeOut(0.1);
          actions.Caminar?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).fadeIn(0.12).play();
        }
        nextPushAtRef.current = ms + 3000 + Math.random() * 4000;
      }

      if (ms < pushUntilRef.current) {
        const t = Math.min(1, (ms - pushStartRef.current) / 700);
        const off = pushFromRef.current + (pushToRef.current - pushFromRef.current) * t;
        group.position.set(standX + faceDir * off, 0, laneZ);
        return;
      }
      if (pushUntilRef.current > 0) {
        pushUntilRef.current = 0;
        actions.Caminar?.fadeOut(0.15);
        idle?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).fadeIn(0.15).play();
      }

      group.position.set(standX + faceDir * pushRef.current, 0, laneZ);
      if (ms >= nextAttackAtRef.current) {
        if (atk) {
          idle?.fadeOut(0.1);
          atk.reset();
          atk.setLoop(THREE.LoopOnce, 1);
          atk.clampWhenFinished = true;
          atk.fadeIn(0.1).play();
          const durMs = atk.getClip().duration * 1000;
          attackUntilRef.current = ms + durMs;
          nextAttackAtRef.current = ms + durMs + 900 + Math.random() * 900;
          lastFireMsRef.current = ms;
          shakeRef.current = Math.min(1, shakeRef.current + 0.1);
        } else {
          nextAttackAtRef.current = ms + 1500;
        }
      } else if (attackUntilRef.current > 0 && ms >= attackUntilRef.current) {
        attackUntilRef.current = 0;
        idle?.reset().setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY).fadeIn(0.2).play();
        atk?.fadeOut(0.2);
      }
    }
    // "dead" needs no per-frame position/action work — Morir is already clamped in place.
  });

  return (
    <group ref={groupRef} position={[startX, 0, laneZ]}>
      <group ref={rotGroupRef} rotation={[0, facing, 0]} scale={rig.invScale}>
        <primitive object={rig.object} position={rig.offset} />
      </group>
      <MuzzleFlash fireMsRef={lastFireMsRef} clockRef={clockRef} faceDir={faceDir} />
    </group>
  );
}

/** Short-lived particle burst fired from a unit's own group whenever it lands a shot —
 * a handful of points scattering toward the enemy line and fading over ~260ms. Reads
 * the shared battle clock rather than local timers so it stays in lockstep with the
 * mixer even if a frame hitches, and re-seeds only when lastFireMsRef actually changes
 * (one burst per shot, not one per frame). */
function MuzzleFlash({
  fireMsRef,
  clockRef,
  faceDir,
}: {
  fireMsRef: React.MutableRefObject<number>;
  clockRef: React.MutableRefObject<{ ms: number }>;
  faceDir: 1 | -1;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const seenFireMsRef = useRef(-Infinity);
  const velocitiesRef = useRef(new Float32Array(7 * 3));
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(7 * 3), 3));
    return geo;
  }, []);
  const BURST_LIFE_MS = 260;

  useFrame(() => {
    const points = pointsRef.current;
    if (!points) return;
    const fireMs = fireMsRef.current;
    const age = clockRef.current.ms - fireMs;
    if (age < 0 || age > BURST_LIFE_MS) {
      points.visible = false;
      return;
    }
    const pos = geometry.attributes.position!.array as Float32Array;
    const vel = velocitiesRef.current;
    if (fireMs !== seenFireMsRef.current) {
      seenFireMsRef.current = fireMs;
      for (let i = 0; i < 7; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 0.6 + Math.random() * 1.4;
        vel[i * 3] = faceDir * (0.5 + Math.random() * 0.8);
        vel[i * 3 + 1] = Math.sin(a) * s * 0.4;
        vel[i * 3 + 2] = Math.cos(a) * s * 0.4;
      }
    }
    const t = age / BURST_LIFE_MS;
    for (let i = 0; i < 7; i++) {
      pos[i * 3] = vel[i * 3]! * t;
      pos[i * 3 + 1] = vel[i * 3 + 1]! * t;
      pos[i * 3 + 2] = vel[i * 3 + 2]! * t;
    }
    geometry.attributes.position!.needsUpdate = true;
    points.visible = true;
    (points.material as THREE.PointsMaterial).opacity = 1 - t;
  });

  return (
    <points ref={pointsRef} geometry={geometry} position={[faceDir * 0.35, 1.15, 0]} visible={false}>
      <pointsMaterial
        size={0.09}
        color="#ffd9a0"
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

/**
 * Replaces the old 2D pixel-sprite clash (BattleCutaway.tsx) with a real multi-unit
 * battle between rigged Blender models — a fireteam of Imperial soldiers against
 * whichever enemy tier this planet's defenders read as (see enemyTier). Duration and
 * casualties come from the SAME attack/defense ratio invadir() used to decide the real
 * outcome (see computeBattlePlan), so a curb-stomp reads as one and an evenly matched
 * fight actually drags out. Swapped in by AppCanvas whenever a "combat" cinematic is
 * active, same one-Canvas-for-everything approach as the menu/system/fleet scenes so no
 * second WebGL context ever coexists with this one.
 */
/** Camera that jitters on a decaying "trauma" value instead of a fixed shake amplitude —
 * every unit's shot or death bumps shakeRef (see BattleUnit), so a lopsided curb-stomp
 * with volleys going off constantly reads as a rolling boil rather than one flinch, while
 * a quiet standoff between shots settles back to a still frame. Squaring trauma before
 * applying it (shake = trauma²) keeps small bumps barely noticeable and lets only a real
 * flurry of hits actually rattle the frame. */
function BattleCameraRig({
  base,
  lookAt,
  shakeRef,
}: {
  base: [number, number, number];
  lookAt: [number, number, number];
  shakeRef: React.MutableRefObject<number>;
}) {
  const camRef = useRef<THREE.PerspectiveCamera>(null);
  useFrame((_, delta) => {
    shakeRef.current = Math.max(0, shakeRef.current - delta * 1.6);
    const cam = camRef.current;
    if (!cam) return;
    const shake = shakeRef.current * shakeRef.current;
    const t = performance.now() / 1000;
    cam.position.set(
      base[0] + (Math.sin(t * 41) * 0.12 + Math.sin(t * 23) * 0.06) * shake,
      base[1] + Math.sin(t * 53) * 0.08 * shake,
      base[2] + Math.sin(t * 29) * 0.05 * shake,
    );
    cam.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  });
  return <PerspectiveCamera ref={camRef} makeDefault position={base} fov={40} near={0.05} far={120} />;
}

function BattleScene3D({ planetId, fuerzaRatio }: { planetId?: string; fuerzaRatio: number }) {
  const sistemas = useGame((s) => s.sistemas);
  const reduced = useGame((s) => s.settings.reducedFx);
  const planet = sistemas.flatMap((s) => s.planetas).find((p) => p.id === planetId);
  const tier = enemyTier(planet?.civ ?? null);
  const clockRef = useRef({ ms: 0 });
  const shakeRef = useRef(0);

  // The fight happens ON the planet being invaded, so the ground and the air take that
  // world's own biome palette (same BIOME_COLORS the orbital view paints it with) instead
  // of every battle playing out in the same black void.
  const scenery = useMemo(() => {
    const biome = BIOME_COLORS[planet?.tipo ?? "Desertico"];
    const ground = new THREE.Color(biome[1]);
    const dust = new THREE.Color(biome[2]);
    const sky = new THREE.Color(biome[0]).lerp(new THREE.Color("#05040a"), 0.55);
    return { ground, dust, sky };
  }, [planet?.tipo]);

  const plan = useMemo(() => computeBattlePlan(fuerzaRatio, reduced), [fuerzaRatio, reduced]);
  const schedule = useMemo(() => {
    clockRef.current.ms = 0;
    return {
      attacker: buildSideSchedule(plan.attackerLossShare, plan.routed === "attacker", plan),
      defender: buildSideSchedule(plan.defenderLossShare, plan.routed === "defender", plan),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planetId, plan]);

  useFrame((_, delta) => {
    clockRef.current.ms += delta * 1000;
  });

  return (
    <>
      {/* Off the center axis on purpose: straight down -Z would stack each side's three
          ranks directly behind one another (see BATTLE_LANES) and read as a single fighter. */}
      <BattleCameraRig base={[3, 2.3, 9.5]} lookAt={[0, 0.85, 0]} shakeRef={shakeRef} />
      <color attach="background" args={[scenery.sky]} />
      <fog attach="fog" args={[scenery.sky.getStyle(), 11, 26]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false}>
        <circleGeometry args={[26, 48]} />
        <meshStandardMaterial color={scenery.ground} roughness={0.95} metalness={0.02} />
      </mesh>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 6, 5]} intensity={2.4} color="#fff2da" />
      <directionalLight position={[-4, 3, -3]} intensity={1.1} color={scenery.dust} />
      <pointLight position={[0, 2.4, 2]} intensity={1.3} distance={14} color="#ffe9c4" />
      <Suspense fallback={null}>
        {schedule.attacker.map((u, i) => (
          <BattleUnit
            key={`a-${i}`}
            path={IMPERIAL_BATTLE_MODEL}
            standX={-1.1}
            startX={-4.2}
            faceDir={1}
            advanceMs={plan.advanceMs}
            clockRef={clockRef}
            shakeRef={shakeRef}
            {...u}
          />
        ))}
        {schedule.defender.map((u, i) => (
          <BattleUnit
            key={`d-${i}`}
            path={ENEMY_BATTLE_MODEL[tier]}
            standX={1.1}
            startX={4.2}
            faceDir={-1}
            advanceMs={plan.advanceMs}
            clockRef={clockRef}
            shakeRef={shakeRef}
            {...u}
          />
        ))}
      </Suspense>
    </>
  );
}

/**
 * The whole app's single, persistent WebGL context. Menu and in-game views used to each
 * mount their own `<Canvas>` — but @react-three/fiber's unmount cleanup only calls
 * `gl.forceContextLoss()` on the OLD canvas 500ms after it unmounts (see
 * `unmountComponentAtNode` in its source), so for that half-second two live WebGL
 * contexts briefly coexisted. Constrained/virtualized GPUs — mobile browsers, low-end
 * or software rendering — can have very tight concurrent-context budgets and will evict
 * one, which showed up as the in-game canvas going permanently black after leaving the
 * menu. One Canvas that outlives both screens, swapping only its scene content, removes
 * the race instead of racing it.
 */
export function AppCanvas() {
  const screen = useGame((s) => s.screen);
  const overlay = useGame((s) => s.overlay);
  const cinematic = useGame((s) => s.cinematic);
  const reduced = useGame((s) => s.settings.reducedFx);
  const scene =
    screen === "menu" ? (
      <MenuSceneContent />
    ) : cinematic?.kind === "combat" ? (
      <BattleScene3D planetId={cinematic.planetId} fuerzaRatio={cinematic.fuerzaRatio} />
    ) : overlay === "fleet" ? (
      <FleetHallScene />
    ) : (
      <SystemScene />
    );
  return (
    <Canvas
      dpr={reduced ? [1, 1] : [1, 1.75]}
      gl={{ antialias: !reduced, alpha: false, powerPreference: "high-performance" }}
      onPointerMissed={() => {
        const s = useGame.getState();
        if (s.overlay === "planet") s.closeOverlay();
      }}
    >
      {scene}
    </Canvas>
  );
}

function MenuWorld() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * 0.12;
  });
  const dummy: Planeta = {
    id: "menu",
    nombre: "Trono",
    catalogo: "IMP-0a",
    nombreNativo: "Trono",
    nombreEpico: "Trono de Nebulae",
    nameOrigin: "colonial",
    nameFamily: "colonial",
    tipo: "Oceanico",
    radio: 60000,
    temp: 18,
    grav: 1,
    lunas: 1,
    atmosfera: "respirable",
    vida: true,
    bioma: "",
    recurso: "",
    recursos: {
      primario: { id: "energia", riqueza: 3, revelado: true },
      secundario: { id: "alimentos", riqueza: 2, revelado: true },
      oculto: null,
    },
    civ: null,
    estado: "colonia",
    edificios: [],
    superTipo: "",
    esCapital: true,
    orbitRadius: 6.2,
    orbitSpeed: 0.15,
    orbitPhase: 0.4,
    spin: 0.3,
    lealtad: 100,
    unrest: "",
    conocimiento: "conocido",
    dna: {
      habitabilidad: 80,
      riqueza: 50,
      peligrosidad: 10,
      rareza: 40,
      estabilidad: 80,
      potencialColonial: 90,
      potencialCientifico: 40,
      valorEstrategico: 100,
      tendenciaCultural: "pacifista",
      calidadVida: 80,
    },
    seed: 1,
    ruinas: false,
    senales: false,
    anomalia: false,
  };
  return (
    <group ref={ref}>
      <Star tipo="Enana Amarilla" />
      <PlanetBody planet={dummy} selected={false} labeled={false} onSelect={() => {}} />
      <PlanetBody
        planet={{
          ...dummy,
          id: "m2",
          tipo: "Volcanico",
          orbitRadius: 9.2,
          orbitPhase: 2.1,
          superTipo: "sagrado",
          esCapital: false,
          lunas: 0,
          estado: "",
        }}
        selected={false}
        labeled={false}
        onSelect={() => {}}
      />
    </group>
  );
}

export function planetCaption(p: Planeta): string {
  if (p.superTipo) return NOMBRES_SUPER[p.superTipo];
  if (p.esCapital) return "CAPITAL IMPERIAL";
  return p.tipo;
}
