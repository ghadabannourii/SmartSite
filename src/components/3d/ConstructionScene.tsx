import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Float } from '@react-three/drei';
import * as THREE from 'three';

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      <meshStandardMaterial color="#2d4a3e" roughness={0.9} />
    </mesh>
  );
}

function Building({ position, height, color, delay = 0 }: { position: [number, number, number]; height: number; color: string; delay?: number }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetHeight = height;

  useFrame(({ clock }) => {
    if (meshRef.current) {
      const t = Math.max(0, clock.getElapsedTime() - delay);
      const progress = Math.min(1, t / 3);
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentHeight = targetHeight * eased;
      meshRef.current.scale.y = Math.max(0.01, eased);
      meshRef.current.position.y = currentHeight / 2 - 0.5;
    }
  });

  return (
    <mesh ref={meshRef} position={position} castShadow>
      <boxGeometry args={[1.5, targetHeight, 1.5]} />
      <meshStandardMaterial color={color} roughness={0.3} metalness={0.5} transparent opacity={0.85} />
    </mesh>
  );
}

function Crane({ position }: { position: [number, number, number] }) {
  const armRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (armRef.current) {
      armRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.3) * 0.5;
    }
  });

  return (
    <group position={position}>
      {/* Tower */}
      <mesh position={[0, 3, 0]} castShadow>
        <boxGeometry args={[0.3, 7, 0.3]} />
        <meshStandardMaterial color="#f5a623" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Arm */}
      <group ref={armRef} position={[0, 6.5, 0]}>
        <mesh position={[2, 0, 0]} castShadow>
          <boxGeometry args={[5, 0.2, 0.2]} />
          <meshStandardMaterial color="#f5a623" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Cable */}
        <mesh position={[3.5, -1, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 2]} />
          <meshStandardMaterial color="#888" />
        </mesh>
      </group>
    </group>
  );
}

function Tractor() {
  const groupRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Mesh>(null);
  const bladeRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      const t = clock.getElapsedTime();
      groupRef.current.position.x = Math.sin(t * 0.4) * 6;
      groupRef.current.position.z = Math.cos(t * 0.4) * 6;
      groupRef.current.rotation.y = -t * 0.4 + Math.PI / 2;
    }
    if (wheelRef.current) {
      wheelRef.current.rotation.z -= 0.08;
    }
    if (bladeRef.current) {
      bladeRef.current.rotation.x = Math.sin(clock.getElapsedTime() * 2) * 0.15 - 0.2;
    }
  });

  return (
    <group ref={groupRef} position={[6, -0.1, 0]}>
      {/* Body */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[2, 0.8, 1.2]} />
        <meshStandardMaterial color="#e8b030" roughness={0.4} metalness={0.6} />
      </mesh>
      {/* Cabin */}
      <mesh position={[-0.3, 1.1, 0]} castShadow>
        <boxGeometry args={[0.9, 0.7, 1]} />
        <meshStandardMaterial color="#e8b030" roughness={0.3} metalness={0.5} />
      </mesh>
      {/* Cabin glass */}
      <mesh position={[-0.3, 1.1, 0.01]}>
        <boxGeometry args={[0.7, 0.5, 1.02]} />
        <meshStandardMaterial color="#87ceeb" transparent opacity={0.4} metalness={0.9} roughness={0.1} />
      </mesh>
      {/* Blade */}
      <mesh ref={bladeRef} position={[1.2, 0.2, 0]} castShadow>
        <boxGeometry args={[0.15, 0.8, 1.4]} />
        <meshStandardMaterial color="#777" roughness={0.5} metalness={0.8} />
      </mesh>
      {/* Wheels */}
      {[[-0.5, 0, 0.7], [-0.5, 0, -0.7], [0.5, 0, 0.7], [0.5, 0, -0.7]].map((pos, i) => (
        <mesh key={i} ref={i === 0 ? wheelRef : undefined} position={pos as [number, number, number]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.2, 16]} />
          <meshStandardMaterial color="#333" roughness={0.8} />
        </mesh>
      ))}
      {/* Exhaust particles - simple spheres */}
      <Float speed={4} floatIntensity={0.5}>
        <mesh position={[-0.8, 1.5, 0.3]}>
          <sphereGeometry args={[0.08]} />
          <meshStandardMaterial color="#999" transparent opacity={0.3} />
        </mesh>
      </Float>
    </group>
  );
}

function Particles() {
  const count = 50;
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = Math.random() * 8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    return pos;
  }, []);

  const ref = useRef<THREE.Points>(null);

  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.02;
    }
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} color="#4CAF50" transparent opacity={0.6} sizeAttenuation />
    </points>
  );
}

interface ConstructionSceneProps {
  className?: string;
  style?: React.CSSProperties;
}

export default function ConstructionScene({ className, style }: ConstructionSceneProps) {
  return (
    <div className={className} style={style}>
      <Canvas
        camera={{ position: [12, 8, 12], fov: 45 }}
        shadows
        gl={{ alpha: true, antialias: true }}
        style={{ background: 'transparent' }}
      >
        <ambientLight intensity={0.3} />
        <directionalLight position={[10, 15, 10]} intensity={1} castShadow shadow-mapSize={1024} />
        <pointLight position={[-5, 5, -5]} intensity={0.5} color="#4FC3F7" />
        <pointLight position={[5, 3, 5]} intensity={0.3} color="#4CAF50" />

        <Ground />

        {/* Buildings at various stages */}
        <Building position={[-3, 0, -2]} height={4} color="#1E88E5" delay={0} />
        <Building position={[-1, 0, -3]} height={6} color="#4FC3F7" delay={0.5} />
        <Building position={[1, 0, -1]} height={3} color="#1E88E5" delay={1} />
        <Building position={[3, 0, -2]} height={5} color="#4FC3F7" delay={1.5} />
        <Building position={[-2, 0, 1]} height={2} color="#7ED957" delay={2} />
        <Building position={[2, 0, 2]} height={3.5} color="#4CAF50" delay={2.5} />

        <Crane position={[-1, 0, 0]} />
        <Crane position={[3, 0, 1]} />

        <Tractor />
        <Particles />

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.5}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={Math.PI / 4}
        />

        <fog attach="fog" args={['#0a1628', 15, 30]} />
      </Canvas>
    </div>
  );
}
