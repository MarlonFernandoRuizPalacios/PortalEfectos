// src/components/PortalEfects.jsx
import * as THREE from "three";
import portalVertexShader from "../shaders/portal/vertex.glsl";
import portalFragmentShader from "../shaders/portal/fragment.glsl";
import {
  useGLTF,
  OrbitControls,
  Center,
  Sparkles,
  useTexture,
  shaderMaterial,
} from "@react-three/drei";
import { extend, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Physics, useBox, usePlane, useSphere } from "@react-three/cannon";

/** ─────────────────────────────
 *  Shader del portal (con controles)
 *  ───────────────────────────── */
const PortalMaterial = shaderMaterial(
  {
    uTime: 0,
    uColorStart: new THREE.Color("#7ad7ff"),
    uColorEnd: new THREE.Color("#4c00ff"),
    uDistortAmp: 0.04, // vertex
    uNoiseScale: 4.0, // fragment
    uSwirlStrength: 1.2, // fragment
    uGlowStrength: 0.6, // fragment
    uFogStrength: 0.6, // fragment
  },
  portalVertexShader,
  portalFragmentShader
);
extend({ PortalMaterial });

export default function PortalEfects() {
  const { nodes } = useGLTF("./models/portal.glb");
  const bakedTexture = useTexture("/models/baked.jpg");
  bakedTexture.flipY = false;

  const { camera } = useThree();
  const portalRef = useRef();
  const audioRef = useRef({ ambient: null, click: null });

  // Refs para acceder a APIs/posiciones de cubo y esfera
  const cubeApiRef = useRef(null);
  const sphereApiRef = useRef(null);
  const cubePosRef = useRef([0, 0, 0]);

  // Anima el tiempo del shader
  useFrame((_, dt) => {
    if (portalRef.current) portalRef.current.uTime += dt;
  });

  /** ─────────────────────────────
   *  Util: reproducir sonido de click
   *  ───────────────────────────── */
  const playClick = () => {
    const snd = audioRef.current.click;
    if (snd?.buffer) {
      snd.stop();
      snd.play();
    }
  };

  /** ─────────────────────────────
   *  Piso físico (click para mover el cubo hacia el punto)
   *  ───────────────────────────── */
  function Floor() {
    const [ref] = usePlane(() => ({
      rotation: [-Math.PI / 2, 0, 0],
      position: [0, -0.01, 0],
      type: "Static",
      restitution: 0.4,
    }));

    return (
      <mesh
        ref={ref}
        receiveShadow
        onPointerDown={(e) => {
          // Punto de impacto en el mundo
          const p = e.point; // THREE.Vector3
          // Tomar posición actual del cubo
          const [cx, cy, cz] = cubePosRef.current;
          // Vector desde el cubo hacia el punto (solo XZ)
          const dir = new THREE.Vector3(p.x - cx, 0, p.z - cz);
          const dist = dir.length() || 1;
          dir.normalize();
          // Impulso proporcional (más distancia, más impulso, pero limitado)
          const strength = Math.min(6, 2 + dist * 0.8);
          const impulse = [dir.x * strength, 0.0, dir.z * strength];

          if (cubeApiRef.current) {
            // pequeño “salto” si está muy pegado al piso para evitar quedarse trabado
            cubeApiRef.current.applyImpulse(impulse, [0, 0, 0]);
          }
          playClick();
        }}
      >
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="green" transparent opacity={0.2} />
      </mesh>
    );
  }

  /** ─────────────────────────────
   *  Cubo que cae desde arriba — click para empujarlo
   *  ───────────────────────────── */
  function FallingBox() {
    const [ref, api] = useBox(() => ({
      mass: 1,
      position: [0.3, 6, 0],
      args: [0.5, 0.5, 0.5],
      restitution: 0.5,
      linearDamping: 0.2,
      angularDamping: 0.4,
    }));

    // guardar API y posición para usar fuera
    useEffect(() => {
      cubeApiRef.current = api;
      const unsub = api.position.subscribe((p) => (cubePosRef.current = p));
      return () => unsub();
    }, [api]);

    return (
      <mesh
        ref={ref}
        castShadow
        onPointerDown={(e) => {
          e.stopPropagation();
          // Empuje en dirección de la cámara (hacia adelante desde cámara)
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          dir.y = Math.max(0.15, dir.y); // leve componente vertical
          dir.normalize();
          const impulse = [dir.x * 3.5, dir.y * 3.0, dir.z * 3.5];
          api.applyImpulse(impulse, [0, 0, 0]);
          playClick();
        }}
      >
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshStandardMaterial color="orange" />
      </mesh>
    );
  }

  /** ─────────────────────────────
   *  Esfera que cae desde arriba — click para empujarla
   *  ───────────────────────────── */
  function FallingSphere() {
    const radius = 0.35;
    const [ref, api] = useSphere(() => ({
      mass: 1,
      position: [-0.6, 7, 0],
      args: [radius],
      restitution: 0.6,
      linearDamping: 0.15,
      angularDamping: 0.3,
    }));

    useEffect(() => {
      sphereApiRef.current = api;
    }, [api]);

    return (
      <mesh
        ref={ref}
        castShadow
        onPointerDown={(e) => {
          e.stopPropagation();
          // Empuje hacia la cámara (como si “la pateáramos” desde el punto de vista)
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          dir.y = Math.max(0.1, dir.y);
          dir.normalize();
          const impulse = [dir.x * 3.2, dir.y * 2.6, dir.z * 3.2];
          api.applyImpulse(impulse, [0, 0, 0]);
          playClick();
        }}
      >
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial color="#67e8f9" />
      </mesh>
    );
  }

  /** ─────────────────────────────
   *  Audio: ambiente (opcional) + click compartido
   *  ───────────────────────────── */
  useEffect(() => {
    const listener = new THREE.AudioListener();
    camera.add(listener);
    const loader = new THREE.AudioLoader();

    // Ambiente del portal (opcional)
    const ambient = new THREE.Audio(listener);
    loader.load("./sounds/vortice.mp3", (buffer) => {
      ambient.setBuffer(buffer);
      ambient.setLoop(true);
      ambient.setVolume(0.3);
      ambient.play();
    });

    // Sonido de click (compartido por cubo/esfera y click en piso)
    const click = new THREE.Audio(listener);
    loader.load("/sounds/hit.mp3", (buffer) => {
      click.setBuffer(buffer);
      click.setLoop(false);
      click.setVolume(0.9);
    });

    audioRef.current = { ambient, click };
    return () => {
      ambient.stop();
      camera.remove(listener);
    };
  }, [camera]);

  return (
    <>
      <OrbitControls makeDefault minDistance={2} maxDistance={10} />
      <color args={["#030202"]} attach="background" />
      <ambientLight intensity={0.3} />
      <directionalLight position={[5, 5, 5]} intensity={1} />
      <pointLight position={[0, 5, 0]} intensity={1.5} />

      <Physics gravity={[0, -9.81, 0]} allowSleep>
        <Center>
          {/* PORTAL + SHADER */}
          <group scale={[2, 2, 2]} position={[0, 0, 0]}>
            <mesh geometry={nodes.baked.geometry}>
              <meshBasicMaterial map={bakedTexture} />
            </mesh>

            {nodes.poleLightA && (
              <mesh
                geometry={nodes.poleLightA.geometry}
                position={nodes.poleLightA.position}
              >
                <meshBasicMaterial color="#ffffe5" />
              </mesh>
            )}
            {nodes.poleLightB && (
              <mesh
                geometry={nodes.poleLightB.geometry}
                position={nodes.poleLightB.position}
              >
                <meshBasicMaterial color="#ffffe5" />
              </mesh>
            )}

            {nodes.portalLight && (
              <mesh
                geometry={nodes.portalLight.geometry}
                position={nodes.portalLight.position}
                rotation={nodes.portalLight.rotation}
              >
                <portalMaterial
                  ref={portalRef}
                  uColorStart={new THREE.Color("#7ad7ff")}
                  uColorEnd={new THREE.Color("#4c00ff")}
                  uDistortAmp={0.04}
                  uNoiseScale={4.0}
                  uSwirlStrength={1.2}
                  uGlowStrength={0.6}
                  uFogStrength={0.6}
                  transparent
                />
              </mesh>
            )}

            <Sparkles
              size={6}
              scale={[4, 2, 4]}
              position-y={1}
              speed={0.2}
              count={40}
            />
          </group>

          {/* Interactividad por CLICKS */}
          <FallingBox />
          <FallingSphere />
          <Floor />
        </Center>
      </Physics>
    </>
  );
}
