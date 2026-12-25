"use client";

import { useRef } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Group } from "three";

function Book() {
  const group = useRef<Group>(null);
  const aim = useRef({ x: 0.15, y: 0.35 });

  useFrame((state, delta) => {
    const node = group.current;
    if (!node) return;
    const time = state.clock.elapsedTime;
    const step = 1 - Math.exp(-3 * delta);
    const nextY = aim.current.y + Math.sin(time * 0.45) * 0.2;
    const nextX = aim.current.x + Math.cos(time * 0.35) * 0.06;
    node.rotation.y += (nextY - node.rotation.y) * step;
    node.rotation.x += (nextX - node.rotation.x) * step;
    node.position.y = Math.sin(time * 0.9) * 0.08;
  });

  function tilt(event: ThreeEvent<PointerEvent>) {
    aim.current.y = event.pointer.x * 0.7;
    aim.current.x = -event.pointer.y * 0.4;
  }

  return (
    <group ref={group} rotation={[0.15, 0.35, 0]} onPointerMove={tilt}>
      <mesh position={[0, 0, -0.06]} castShadow>
        <boxGeometry args={[1.45, 1.9, 0.16]} />
        <meshStandardMaterial
          color="#292899"
          roughness={0.45}
          metalness={0.05}
        />
      </mesh>
      <mesh position={[0, -0.02, 0.06]}>
        <boxGeometry args={[1.28, 1.7, 0.12]} />
        <meshStandardMaterial color="#fff8ee" roughness={0.8} />
      </mesh>
      <mesh position={[-0.62, -0.02, 0.08]}>
        <boxGeometry args={[0.06, 1.7, 0.14]} />
        <meshStandardMaterial color="#1d1a78" roughness={0.4} />
      </mesh>
      <mesh position={[0.28, 0.72, 0.14]}>
        <boxGeometry args={[0.14, 0.55, 0.04]} />
        <meshStandardMaterial color="#fcc943" roughness={0.35} />
      </mesh>
      <mesh position={[0.82, 0.62, 0.28]}>
        <sphereGeometry args={[0.16, 24, 24]} />
        <meshStandardMaterial
          color="#27c4e5"
          roughness={0.25}
          metalness={0.1}
        />
      </mesh>
      <mesh position={[0, 0, 0.2]} onPointerMove={tilt}>
        <planeGeometry args={[4.2, 4.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function HeroScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 4.2], fov: 32 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
    >
      <ambientLight intensity={0.85} />
      <directionalLight position={[2.4, 3.2, 4]} intensity={1.35} />
      <Book />
    </Canvas>
  );
}
