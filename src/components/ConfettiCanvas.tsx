"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface ConfettiCanvasProps {
  active: boolean;
  burstKey: number;
}

interface ConfettiParticle {
  layerIndex: 0 | 1 | 2;
  instanceIndex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
  drag: number;
  gravity: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  baseScale: number;
  delay: number;
  age: number;
  life: number;
  alive: boolean;
}

const CONFETTI_PALETTE = [
  "#8B1518",
  "#E5A823",
  "#FDE047",
  "#F43F5E",
  "#38BDF8",
  "#10B981",
  "#A855F7",
  "#FB923C",
  "#FFFFFF",
];

const LAYER_COUNTS: readonly [number, number, number] = [160, 60, 40];

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createCurvedPaperGeometry(
  width: number,
  height: number,
  widthSegments: number,
  heightSegments: number,
  amplitude: number,
  cycles: number
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(
    width,
    height,
    widthSegments,
    heightSegments
  );
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const yNorm = (y + height * 0.5) / height;
    position.setZ(i, Math.sin(yNorm * Math.PI * cycles) * amplitude);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Full-viewport transparent WebGL Three.js 3D confetti physics overlay.
 */
export function ConfettiCanvas({ active, burstKey }: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const triggerBurstRef = useRef<(() => void) | null>(null);
  const handledBurstKeyRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      triggerBurstRef.current = null;
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0, width / height < 0.75 ? 16.5 : 14);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.85);
    keyLight.position.set(6, 10, 12);
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
    fillLight.position.set(-8, -4, 8);
    scene.add(ambientLight, keyLight, fillLight);

    const stripGeometry = createCurvedPaperGeometry(0.18, 0.32, 2, 4, 0.038, 1);
    const ribbonGeometry = createCurvedPaperGeometry(
      0.11,
      0.56,
      1,
      6,
      0.052,
      1.5
    );
    const discGeometry = new THREE.CircleGeometry(0.085, 10);

    const stripMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const ribbonMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.22,
      metalness: 0.55,
      side: THREE.DoubleSide,
    });
    const discMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.25,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });

    const stripMesh = new THREE.InstancedMesh(
      stripGeometry,
      stripMaterial,
      LAYER_COUNTS[0]
    );
    const ribbonMesh = new THREE.InstancedMesh(
      ribbonGeometry,
      ribbonMaterial,
      LAYER_COUNTS[1]
    );
    const discMesh = new THREE.InstancedMesh(
      discGeometry,
      discMaterial,
      LAYER_COUNTS[2]
    );

    const layers: [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh] = [
      stripMesh,
      ribbonMesh,
      discMesh,
    ];

    const tempColor = new THREE.Color();
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    layers.forEach((mesh, layerIdx) => {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const count = LAYER_COUNTS[layerIdx];
      for (let i = 0; i < count; i++) {
        const hex =
          CONFETTI_PALETTE[(i * 3 + layerIdx * 2) % CONFETTI_PALETTE.length];
        tempColor.set(hex);
        mesh.setColorAt(i, tempColor);
        mesh.setMatrixAt(i, dummy.matrix);
      }
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
    });

    const particles: ConfettiParticle[] = [];
    for (let layerIdx = 0; layerIdx < 3; layerIdx++) {
      const typedLayer = layerIdx as 0 | 1 | 2;
      for (let i = 0; i < LAYER_COUNTS[layerIdx]; i++) {
        particles.push({
          layerIndex: typedLayer,
          instanceIndex: i,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          rz: 0,
          wx: 0,
          wy: 0,
          wz: 0,
          drag: 2.0,
          gravity: 6.4,
          swayAmp: 1.5,
          swayFreq: 3.2,
          swayPhase: 0,
          baseScale: 1,
          delay: 0,
          age: 0,
          life: 4.5,
          alive: false,
        });
      }
    }

    function getViewBounds(): { viewW: number; viewH: number } {
      const viewH =
        2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const viewW = viewH * camera.aspect;
      return { viewW, viewH };
    }

    function spawnBurst() {
      const { viewW, viewH } = getViewBounds();
      const total = particles.length;
      const widthScale = Math.min(1, Math.max(viewW / 12.5, 0.42));
      const sizeScale = viewW < 8 ? 0.82 : 1;
      const cannonOriginFactor = viewW < 8 ? 0.44 : 0.42;
      const centerXSpread = Math.min(1.2, viewW * 0.25);

      for (let i = 0; i < total; i++) {
        const p = particles[i];
        const ratio = i / total;

        if (ratio < 0.35) {
          // Bottom-left cannon aimed upward-right
          p.x = -viewW * cannonOriginFactor + randomRange(-0.45, 0.45) * widthScale;
          p.y = -viewH * 0.42 + randomRange(-0.35, 0.35);
          p.z = randomRange(-1.2, 1.2);
          p.vx = randomRange(4, 13) * widthScale;
          p.vy = randomRange(11, 20);
          p.vz = randomRange(-3.5, 4.5);
          p.delay = randomRange(0, 0.14);
        } else if (ratio < 0.7) {
          // Bottom-right cannon aimed upward-left
          p.x = viewW * cannonOriginFactor + randomRange(-0.45, 0.45) * widthScale;
          p.y = -viewH * 0.42 + randomRange(-0.35, 0.35);
          p.z = randomRange(-1.2, 1.2);
          p.vx = randomRange(-13, -4) * widthScale;
          p.vy = randomRange(11, 20);
          p.vz = randomRange(-3.5, 4.5);
          p.delay = randomRange(0, 0.14);
        } else {
          // Center radial pop filling the upper/mid viewport
          const angle = randomRange(0, Math.PI * 2);
          const radialSpeed = randomRange(3, 11) * widthScale;
          p.x = randomRange(-centerXSpread, centerXSpread);
          p.y = -0.4 + randomRange(-0.5, 0.5);
          p.z = randomRange(-1.0, 1.5);
          p.vx = Math.cos(angle) * radialSpeed;
          p.vy = randomRange(6, 18);
          p.vz = Math.sin(angle) * randomRange(1.5, 4.5) + 0.5;
          p.delay = randomRange(0.04, 0.32);
        }

        p.rx = randomRange(0, Math.PI * 2);
        p.ry = randomRange(0, Math.PI * 2);
        p.rz = randomRange(0, Math.PI * 2);
        p.wx = randomRange(-9, 9);
        p.wy = randomRange(-9, 9);
        p.wz = randomRange(-7, 7);

        p.drag = randomRange(1.6, 2.7);
        p.gravity = randomRange(5.2, 7.8);
        p.swayAmp = randomRange(0.8, 2.5) * Math.max(widthScale, 0.55);
        p.swayFreq = randomRange(2.2, 4.8);
        p.swayPhase = randomRange(0, Math.PI * 2);
        p.baseScale = randomRange(0.72, 1.32) * sizeScale;
        p.age = 0;
        p.life = randomRange(3.8, 5.6);
        p.alive = true;
      }
    }

    let rafId: number | null = null;
    let lastTime = performance.now();

    function animate(now: number) {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;

      const { viewH } = getViewBounds();
      const killY = -viewH * 0.68;
      let aliveCount = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const mesh = layers[p.layerIndex];

        if (!p.alive) {
          continue;
        }

        p.age += dt;
        if (p.age < p.delay) {
          aliveCount++;
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(p.instanceIndex, dummy.matrix);
          continue;
        }

        const t = p.age - p.delay;
        if (t >= p.life || p.y < killY) {
          p.alive = false;
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(p.instanceIndex, dummy.matrix);
          continue;
        }

        aliveCount++;

        const damping = Math.exp(-p.drag * dt);
        p.vx *= damping;
        p.vz *= damping;
        p.vy = (p.vy - p.gravity * dt) * Math.exp(-p.drag * 0.72 * dt);

        const flutter = Math.sin(t * p.swayFreq + p.swayPhase) * p.swayAmp;
        const zFlutter =
          Math.cos(t * p.swayFreq * 0.8 + p.swayPhase) * p.swayAmp * 0.35;

        p.x += (p.vx + flutter) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + zFlutter) * dt;

        const angularDamp = Math.exp(-0.35 * dt);
        p.wx *= angularDamp;
        p.wy *= angularDamp;
        p.wz *= angularDamp;

        p.rx += (p.wx + Math.sin(t * p.swayFreq + p.swayPhase) * 2.4) * dt;
        p.ry += p.wy * dt;
        p.rz += (p.wz + Math.cos(t * p.swayFreq * 0.9 + p.swayPhase) * 1.8) * dt;

        const remaining = p.life - t;
        const fadeOut = remaining < 0.7 ? Math.max(remaining / 0.7, 0) : 1;
        const popIn = t < 0.08 ? 0.45 + (t / 0.08) * 0.55 : 1;
        const scale = p.baseScale * fadeOut * popIn;

        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(p.instanceIndex, dummy.matrix);
      }

      layers.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
      });

      renderer.render(scene, camera);

      if (aliveCount > 0) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = null;
      }
    }

    function startLoop() {
      lastTime = performance.now();
      if (rafId === null) {
        rafId = window.requestAnimationFrame(animate);
      }
    }

    triggerBurstRef.current = () => {
      spawnBurst();
      startLoop();
    };

    function handleResize() {
      const nextW = window.innerWidth || 1280;
      const nextH = window.innerHeight || 720;
      camera.aspect = nextW / nextH;
      camera.position.z = nextW / nextH < 0.75 ? 16.5 : 14;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(nextW, nextH, false);
      renderer.render(scene, camera);
    }

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", handleResize);

    return () => {
      triggerBurstRef.current = null;
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      vv?.removeEventListener("resize", handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      stripGeometry.dispose();
      ribbonGeometry.dispose();
      discGeometry.dispose();
      stripMaterial.dispose();
      ribbonMaterial.dispose();
      discMaterial.dispose();
      renderer.dispose();
    };
  }, [active]);

  useEffect(() => {
    if (!active) {
      handledBurstKeyRef.current = null;
      return;
    }

    if (handledBurstKeyRef.current !== burstKey) {
      handledBurstKeyRef.current = burstKey;
      triggerBurstRef.current?.();
    }
  }, [active, burstKey]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
