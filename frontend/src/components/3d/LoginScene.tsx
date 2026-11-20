// ============================================================
// SmartSite AI – LoginScene (Three.js / React Three Fiber)
// Enhanced construction scene for the login left panel.
// Features: animated buildings, crane, excavator, particles,
// floating data chips, glowing ground grid.
// ============================================================
import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Float, MeshWobbleMaterial } from '@react-three/drei';
import * as THREE from 'three';

// ── Animated glowing ground grid ───────────────────────────
function GroundGrid() {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.opacity = 0.15 + Math.sin(clock.getElapsedTime() * 0.8) * 0.05;
    }
  });
  return (
    <group position={[0, -0.51, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#0a1628" roughness={1} />
      </mesh>
      {/* Grid lines */}
      <gridHelper args={[40, 20, '#1e3a5f', '#152a44']} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

// ── Building with eased rise animation ─────────────────────
function Building({ position, height, color, delay = 0, width = 1.4 }: {
  position: [number, number, number];
  height: number;
  color: string;
  delay?: number;
  width?: number;
}) {
  const bodyRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = Math.max(0, clock.getElapsedTime() - delay);
    const progress = Math.min(1, t / 2.5);
    const eased = 1 - Math.pow(1 - progress, 4); // quartic ease-out
    if (bodyRef.current) {
      bodyRef.current.scale.y = Math.max(0.001, eased);
      bodyRef.current.position.y = (height * eased) / 2 - 0.5;
    }
    if (glowRef.current) {
      const material = glowRef.current.material;
      if (!Array.isArray(material)) {
        material.opacity = eased * (0.12 + Math.sin(clock.getElapsedTime() * 1.2 + delay) * 0.04);
      }
    }
  });

  // Window positions procedurally
  const windows = useMemo(() => {
    const wins = [];
    const cols = Math.floor(width / 0.45);
    const rows = Math.floor(height / 0.8);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        wins.push({
          x: (c - (cols - 1) / 2) * 0.45,
          y: r * 0.8 - height / 2 + 0.5,
          lit: Math.random() > 0.3,
        });
      }
    }
    return wins;
  }, [height, width]);

  return (
    <group position={position}>
      {/* Main body */}
      <mesh ref={bodyRef} castShadow receiveShadow>
        <boxGeometry args={[width, height, width * 0.9]} />
        <meshStandardMaterial color={color} roughness={0.25} metalness={0.55} />
      </mesh>

      {/* Glow halo at base */}
      <mesh ref={glowRef} position={[0, -0.5, 0]}>
        <cylinderGeometry args={[width * 0.9, width * 1.2, 0.1, 16]} />
        <meshStandardMaterial color={color} transparent opacity={0.1} emissive={color} emissiveIntensity={0.8} />
      </mesh>

      {/* Animated windows */}
      {windows.map((w, i) => (
        <mesh key={i} position={[0, w.y, width * 0.46]}>
          <planeGeometry args={[0.22, 0.28]} />
          <meshStandardMaterial
            color={w.lit ? '#a8d8ff' : '#1a2540'}
            emissive={w.lit ? '#4fa8ff' : '#000'}
            emissiveIntensity={w.lit ? 0.6 : 0}
            transparent opacity={0.9}
          />
        </mesh>
      ))}

      {/* Rooftop beacon */}
      <mesh position={[0, height / 2 + 0.15, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="#ff4444" emissive="#ff2222" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

// ── Construction Crane ──────────────────────────────────────
function Crane({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const armRef = useRef<THREE.Group>(null);
  const hookRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (armRef.current) armRef.current.rotation.y = Math.sin(t * 0.25) * 0.7;
    if (hookRef.current) hookRef.current.position.y = Math.sin(t * 0.5) * 0.4 - 1.5;
  });

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {/* Tower */}
      <mesh position={[0, 3.5, 0]} castShadow>
        <boxGeometry args={[0.28, 8, 0.28]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* Counter-jib */}
      <group position={[0, 7.2, 0]}>
        <mesh position={[-1.2, 0, 0]}>
          <boxGeometry args={[2.5, 0.2, 0.2]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[-2.2, 0, 0]}>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshStandardMaterial color="#78716c" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
      {/* Rotating arm */}
      <group ref={armRef} position={[0, 7.2, 0]}>
        <mesh position={[2.2, 0, 0]}>
          <boxGeometry args={[5, 0.18, 0.18]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.25} />
        </mesh>
        {/* Trolley */}
        <mesh position={[2.5, -0.2, 0]}>
          <boxGeometry args={[0.3, 0.2, 0.3]} />
          <meshStandardMaterial color="#78716c" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Cable + hook */}
        <mesh ref={hookRef} position={[2.5, -1.5, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 1.8, 6]} />
          <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Load block */}
        <mesh position={[2.5, -2.6, 0]}>
          <boxGeometry args={[0.35, 0.35, 0.35]} />
          <meshStandardMaterial color="#6b7280" metalness={0.5} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

// ── Excavator ───────────────────────────────────────────────
function Excavator() {
  const groupRef = useRef<THREE.Group>(null);
  const armRef = useRef<THREE.Mesh>(null);
  const bucketRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      // Orbit around origin
      groupRef.current.position.x = Math.sin(t * 0.28) * 7;
      groupRef.current.position.z = Math.cos(t * 0.28) * 5;
      groupRef.current.rotation.y = Math.atan2(
        Math.cos(t * 0.28) * 0.28,
        -Math.sin(t * 0.28) * 0.28
      ) + Math.PI;
    }
    if (armRef.current) {
      armRef.current.rotation.z = Math.sin(t * 0.9) * 0.3 - 0.2;
    }
    if (bucketRef.current) {
      bucketRef.current.rotation.z = Math.sin(t * 1.1 + 1) * 0.4 - 0.3;
    }
  });

  return (
    <group ref={groupRef} position={[7, -0.1, 0]} scale={[0.9, 0.9, 0.9]}>
      {/* Tracks */}
      {([-0.65, 0.65] as number[]).map((z, i) => (
        <mesh key={i} position={[0, 0.18, z]}>
          <boxGeometry args={[2.2, 0.36, 0.48]} />
          <meshStandardMaterial color="#374151" roughness={0.85} />
        </mesh>
      ))}
      {/* Chassis */}
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[1.8, 0.45, 1.1]} />
        <meshStandardMaterial color="#d97706" roughness={0.4} metalness={0.55} />
      </mesh>
      {/* Cab */}
      <mesh position={[-0.25, 1.0, 0]} castShadow>
        <boxGeometry args={[0.95, 0.65, 0.95]} />
        <meshStandardMaterial color="#d97706" roughness={0.35} metalness={0.5} />
      </mesh>
      {/* Cab glass */}
      <mesh position={[-0.25, 1.0, 0.48]}>
        <planeGeometry args={[0.7, 0.5]} />
        <meshStandardMaterial color="#93c5fd" transparent opacity={0.45} metalness={0.9} roughness={0.05} />
      </mesh>
      {/* Boom arm */}
      <mesh ref={armRef} position={[0.5, 1.1, 0]} rotation={[0, 0, 0.4]} castShadow>
        <boxGeometry args={[1.4, 0.22, 0.22]} />
        <meshStandardMaterial color="#b45309" roughness={0.5} metalness={0.6} />
      </mesh>
      {/* Bucket group */}
      <group ref={bucketRef} position={[1.3, 0.6, 0]}>
        <mesh>
          <boxGeometry args={[0.55, 0.38, 0.45]} />
          <meshStandardMaterial color="#78350f" roughness={0.6} metalness={0.5} />
        </mesh>
        {/* Teeth */}
        {[-0.15, 0, 0.15].map((z, i) => (
          <mesh key={i} position={[0.3, -0.15, z]}>
            <boxGeometry args={[0.1, 0.18, 0.06]} />
            <meshStandardMaterial color="#374151" roughness={0.5} metalness={0.7} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ── Floating data chip ──────────────────────────────────────
function DataChip({ position, label, color }: {
  position: [number, number, number];
  label: string;
  color: string;
}) {
  return (
    <Float speed={1.8} floatIntensity={0.6} rotationIntensity={0.1} position={position}>
      <mesh castShadow>
        <boxGeometry args={[1.4, 0.45, 0.08]} />
        <meshStandardMaterial color={color} transparent opacity={0.88} emissive={color} emissiveIntensity={0.3} roughness={0.2} metalness={0.8} />
      </mesh>
    </Float>
  );
}

// ── Particle field ──────────────────────────────────────────
function Particles({ count = 120, theme }: { count?: number; theme: 'dark' | 'light' }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 1] = Math.random() * 10;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    return pos;
  }, [count]);

  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.015;
      ref.current.rotation.x = Math.sin(clock.getElapsedTime() * 0.008) * 0.05;
    }
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={theme === 'dark' ? 0.055 : 0.04}
        color={theme === 'dark' ? '#4ade80' : '#16a34a'}
        transparent
        opacity={theme === 'dark' ? 0.65 : 0.45}
        sizeAttenuation
      />
    </points>
  );
}

// ── Ambient light rings (decorative) ───────────────────────
function LightRing({ y, radius, color }: { y: number; radius: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = clock.getElapsedTime() * 0.15;
  });
  return (
    <mesh ref={ref} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius - 0.05, radius, 64]} />
      <meshStandardMaterial color={color} transparent opacity={0.06} emissive={color} emissiveIntensity={0.5} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ── Main scene ──────────────────────────────────────────────
interface LoginSceneProps {
  className?: string;
  style?: React.CSSProperties;
  theme?: 'dark' | 'light';
}

export default function LoginScene({ className, style, theme = 'dark' }: LoginSceneProps) {
  const isDark = theme === 'dark';
  const fogColor = isDark ? '#040d1a' : '#dbeafe';
  const ambientColor = isDark ? '#1e3a5f' : '#bfdbfe';
  const bgColor = isDark ? '#040d1a' : '#e0f2fe';

  return (
    <div className={className} style={style}>
      <Canvas
        camera={{ position: [14, 9, 14], fov: 42 }}
        shadows
        gl={{ antialias: true, alpha: false }}
        style={{ background: bgColor }}
      >
        {/* Lighting */}
        <ambientLight intensity={isDark ? 0.25 : 0.7} color={ambientColor} />
        <directionalLight
          position={[12, 18, 10]}
          intensity={isDark ? 1.2 : 1.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-far={50}
          color={isDark ? '#ffffff' : '#fef9c3'}
        />
        <pointLight position={[-6, 6, -6]} intensity={isDark ? 0.6 : 0.3} color="#3b82f6" />
        <pointLight position={[6, 4, 6]} intensity={isDark ? 0.4 : 0.2} color="#10b981" />
        <pointLight position={[0, 10, 0]} intensity={isDark ? 0.3 : 0.1} color="#8b5cf6" />

        <GroundGrid />

        {/* Light decorative rings */}
        <LightRing y={0.2} radius={5} color="#3b82f6" />
        <LightRing y={0.3} radius={9} color="#10b981" />
        <LightRing y={0.4} radius={13} color="#8b5cf6" />

        {/* Buildings — varied heights, delays and colors */}
        <Building position={[-4, 0, -3]} height={5.5} color="#1e40af" delay={0.0} width={1.6} />
        <Building position={[-1.5, 0, -4]} height={8} color="#1d4ed8" delay={0.3} width={1.8} />
        <Building position={[1.5, 0, -3.5]} height={4} color="#1e3a5f" delay={0.6} width={1.4} />
        <Building position={[3.5, 0, -2.5]} height={6.5} color="#1e40af" delay={0.9} width={1.5} />
        <Building position={[-3, 0, 0.5]} height={3} color="#15803d" delay={1.2} width={1.3} />
        <Building position={[2.5, 0, 1.5]} height={4.5} color="#166534" delay={1.5} width={1.4} />
        <Building position={[-0.5, 0, -1.5]} height={2.5} color="#1e3a5f" delay={1.8} width={1.2} />
        <Building position={[5, 0, -1]} height={3.5} color="#1d4ed8" delay={2.1} width={1.3} />

        {/* Cranes */}
        <Crane position={[-1, 0, 0]} scale={0.9} />
        <Crane position={[4, 0, 0.5]} scale={0.75} />

        {/* Moving excavator */}
        <Excavator />

        {/* Floating data chips */}
        <DataChip position={[-5.5, 5, -1]} label="AI" color="#6366f1" />
        <DataChip position={[5, 6, -3]} label="BIM" color="#0891b2" />
        <DataChip position={[-2, 7, 3]} label="IoT" color="#059669" />
        <DataChip position={[3, 8, 2]} label="ML" color="#7c3aed" />

        {/* Particles */}
        <Particles count={130} theme={theme} />

        {/* Camera controls */}
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.4}
          maxPolarAngle={Math.PI / 2.1}
          minPolarAngle={Math.PI / 5}
        />

        <fog attach="fog" args={[fogColor, isDark ? 18 : 22, isDark ? 32 : 40]} />
      </Canvas>
    </div>
  );
}
