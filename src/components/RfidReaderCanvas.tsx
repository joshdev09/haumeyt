"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export interface RfidReaderCanvasProps {
  scanState: "idle" | "scanning" | "scanned";
  nfcSupported: boolean;
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number
): THREE.Shape {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createReaderFaceTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 640;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.clearRect(0, 0, width, height);

  // Clip to rounded top deck so corners match the extruded black shell
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 62);
  ctx.clip();

  // Satin matte-charcoal plastic gradient
  const grad = ctx.createLinearGradient(0, 0, width * 0.4, height);
  grad.addColorStop(0, "#313238");
  grad.addColorStop(0.28, "#25262B");
  grad.addColorStop(0.75, "#1E1F24");
  grad.addColorStop(1, "#18191D");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle recessed inner hairline highlight
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, width - 28, height - 28, 52);
  ctx.stroke();

  // Subtle top specular sheen across upper matte face
  const sheen = ctx.createLinearGradient(0, 0, 0, height * 0.45);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height * 0.45);

  // Top-left silkscreen: HAUmeyt
  ctx.fillStyle = "#F4F4F5";
  ctx.font = '600 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("HAUmeyt", 88, 96);

  // Top-right silkscreen: bold NFC emblem
  ctx.fillStyle = "#F4F4F5";
  ctx.font = '800 42px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("NFC", width - 86, 98);

  // Center-left iconic white line-art: ID card + hand + 3 top & 3 bottom RFID arcs
  ctx.strokeStyle = "#F4F4F5";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cardX = 160;
  const cardY = 262;
  const cardW = 286;
  const cardH = 166;
  const arcCenterX = cardX + cardW * 0.46;

  // Rounded ID card outline
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 24);
  ctx.stroke();

  // Soft interior highlight on card
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  ctx.fill();

  // 3 concentric RFID arcs above card
  const arcRadii = [44, 72, 100];
  ctx.lineWidth = 7.5;
  for (const r of arcRadii) {
    ctx.beginPath();
    ctx.arc(arcCenterX, cardY + 2, r, Math.PI * 1.28, Math.PI * 1.72);
    ctx.stroke();
  }

  // 3 concentric RFID arcs below card
  for (const r of arcRadii) {
    ctx.beginPath();
    ctx.arc(arcCenterX, cardY + cardH - 2, r, Math.PI * 0.28, Math.PI * 0.72);
    ctx.stroke();
  }

  // Stylized hand holding the right edge of the ID card
  ctx.lineWidth = 8.5;

  // Upper hand arch / wrist flowing from top-right to card
  ctx.beginPath();
  ctx.moveTo(648, 286);
  ctx.bezierCurveTo(600, 224, 520, 200, 446, 222);
  ctx.bezierCurveTo(412, 232, 398, 252, 408, 266);
  ctx.stroke();

  // Thumb curving over right edge of card
  ctx.beginPath();
  ctx.moveTo(410, 268);
  ctx.bezierCurveTo(438, 266, 464, 282, 466, 314);
  ctx.bezierCurveTo(468, 344, 448, 366, 412, 366);
  ctx.bezierCurveTo(384, 366, 376, 346, 396, 330);
  ctx.bezierCurveTo(416, 314, 442, 316, 462, 326);
  ctx.stroke();

  // Lower palm & curved fingers tucked beneath card edge
  ctx.beginPath();
  ctx.moveTo(448, 368);
  ctx.bezierCurveTo(462, 396, 488, 394, 496, 368);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(492, 372);
  ctx.bezierCurveTo(506, 402, 534, 400, 542, 370);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(536, 364);
  ctx.bezierCurveTo(552, 390, 578, 386, 586, 356);
  ctx.bezierCurveTo(602, 352, 622, 344, 650, 338);
  ctx.stroke();

  // Cuff / thumb-joint detail line
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(474, 312);
  ctx.quadraticCurveTo(510, 304, 548, 316);
  ctx.stroke();

  // Bottom-right silkscreen: RFID Reader (aligned left of physical LED bar)
  ctx.fillStyle = "#E4E4E7";
  ctx.font = '500 32px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("RFID Reader", width - 134, height - 102);

  // Subtle recessed slot behind LED indicator bar
  ctx.fillStyle = "#09090B";
  ctx.beginPath();
  ctx.roundRect(width - 114, height - 146, 26, 88, 6);
  ctx.fill();

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.14,
    size / 2,
    size / 2,
    size * 0.49
  );
  grad.addColorStop(0, "rgba(9, 9, 11, 0.34)");
  grad.addColorStop(0.55, "rgba(9, 9, 11, 0.16)");
  grad.addColorStop(1, "rgba(9, 9, 11, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function RfidReaderCanvas({
  scanState,
  nfcSupported,
}: RfidReaderCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<RfidReaderCanvasProps>({
    scanState,
    nfcSupported,
  });

  useEffect(() => {
    stateRef.current = { scanState, nfcSupported };
  }, [scanState, nfcSupported]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      container.dataset.fallback = "true";
      return;
    }

    container.dataset.fallback = "false";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    container.replaceChildren(canvas);

    const scene = new THREE.Scene();

    const rect = container.getBoundingClientRect();
    let width = Math.max(240, rect.width || 360);
    let height = Math.max(170, rect.height || 248);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 0.25, 5.4);
    camera.lookAt(0, 0, 0);
    renderer.setSize(width, height, false);

    // Track disposable resources for clean unmount
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // Studio 3-point lighting to catch glossy black beveled rim
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x27272a, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(-3.5, 4.5, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfde68a, 0.85);
    rimLight.position.set(4.2, -1.8, 3.0);
    scene.add(rimLight);

    const topRimLight = new THREE.DirectionalLight(0xe4e4e7, 0.9);
    topRimLight.position.set(0, 4.0, -2.5);
    scene.add(topRimLight);

    // Soft contact shadow floating behind hardware reader
    const shadowTexture = createShadowTexture();
    textures.push(shadowTexture);
    const shadowGeo = new THREE.PlaneGeometry(4.5, 2.95);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    });
    geometries.push(shadowGeo);
    materials.push(shadowMat);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0, -0.18, -0.45);
    scene.add(shadowMesh);

    // Main 3D RFID Reader group
    const readerGroup = new THREE.Group();
    const baseRotX = -0.14;
    const baseRotY = 0.06;
    readerGroup.rotation.set(baseRotX, baseRotY, 0);
    scene.add(readerGroup);

    // 1. Glossy Beveled Black Outer Shell
    const shellDepth = 0.18;
    const bevelThickness = 0.06;
    const shellShape = createRoundedRectShape(3.32, 2.08, 0.24);
    const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: shellDepth,
      bevelEnabled: true,
      bevelThickness,
      bevelSize: 0.06,
      bevelSegments: 8,
      curveSegments: 24,
    });
    shellGeo.center();
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b0b0e,
      roughness: 0.16,
      metalness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    geometries.push(shellGeo);
    materials.push(shellMat);
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    readerGroup.add(shellMesh);

    const frontZ = shellDepth / 2 + bevelThickness;

    // 2. Satin Matte-Charcoal Top Deck with High-DPI Silkscreen (exact 0..1 UVs)
    const faceTexture = createReaderFaceTexture();
    textures.push(faceTexture);
    const faceGeo = new THREE.PlaneGeometry(3.12, 1.88);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTexture,
      transparent: true,
      roughness: 0.52,
      metalness: 0.12,
    });
    geometries.push(faceGeo);
    materials.push(faceMat);
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.set(0, 0, frontZ + 0.003);
    readerGroup.add(faceMesh);

    // 3. Physical Vertical Recessed LED Indicator Bar
    const ledGeo = new THREE.BoxGeometry(0.065, 0.26, 0.018);
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.65,
      roughness: 0.22,
      metalness: 0.1,
    });
    geometries.push(ledGeo);
    materials.push(ledMat);
    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.position.set(1.24, -0.56, frontZ + 0.008);
    readerGroup.add(ledMesh);

    const ledPointLight = new THREE.PointLight(0xef4444, 0.8, 1.4, 2);
    ledPointLight.position.set(1.24, -0.56, frontZ + 0.12);
    readerGroup.add(ledPointLight);

    // 4. Right-Side Molded USB Strain-Relief Collar & Subtle Curved Cable
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x101014,
      roughness: 0.42,
      metalness: 0.18,
    });
    materials.push(cableMat);

    const reliefGeo = new THREE.CylinderGeometry(0.078, 0.105, 0.28, 16);
    reliefGeo.rotateZ(Math.PI / 2);
    geometries.push(reliefGeo);
    const reliefMesh = new THREE.Mesh(reliefGeo, cableMat);
    reliefMesh.position.set(1.78, -0.06, -0.02);
    readerGroup.add(reliefMesh);

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.88, -0.06, -0.02),
      new THREE.Vector3(2.26, 0.18, -0.14),
      new THREE.Vector3(2.14, 0.92, -0.28),
      new THREE.Vector3(1.38, 1.32, -0.34),
      new THREE.Vector3(0.45, 1.24, -0.38),
      new THREE.Vector3(-0.35, 1.42, -0.44),
    ]);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 36, 0.042, 10, false);
    geometries.push(cableGeo);
    const cableMesh = new THREE.Mesh(cableGeo, cableMat);
    readerGroup.add(cableMesh);

    // 5. Animated 3D RFID Wave Rings (active only during scanning)
    const waveRings: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      phase: number;
    }> = [];
    for (let i = 0; i < 3; i++) {
      const ringGeo = new THREE.RingGeometry(0.36, 0.415, 48);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      geometries.push(ringGeo);
      materials.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(-0.56, -0.04, frontZ + 0.04);
      readerGroup.add(ringMesh);
      waveRings.push({ mesh: ringMesh, mat: ringMat, phase: i / 3 });
    }

    // Colors cached outside RAF
    const colorRed = new THREE.Color(0xef4444);
    const colorGreen = new THREE.Color(0x22c55e);
    const colorEmerald = new THREE.Color(0x10b981);

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const bounds = container.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const nx = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      const ny = ((event.clientY - bounds.top) / bounds.height) * 2 - 1;
      pointerX = Math.max(-1, Math.min(1, nx));
      pointerY = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    let disposed = false;
    let rafId = 0;
    const startTime = performance.now();

    const applyVisualState = (elapsed: number) => {
      const { scanState: currentScan, nfcSupported: supported } =
        stateRef.current;

      if (currentScan === "scanning") {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
        ledMat.color.copy(colorGreen);
        ledMat.emissive.copy(colorGreen);
        ledMat.emissiveIntensity = 1.2 + pulse * 1.4;
        ledPointLight.color.copy(colorGreen);
        ledPointLight.intensity = 0.65 + pulse * 0.95;

        for (const ring of waveRings) {
          if (reducedMotion) {
            ring.mat.opacity = 0;
            continue;
          }
          const p = (elapsed * 0.68 + ring.phase) % 1;
          const scale = 0.9 + p * 1.85;
          ring.mesh.scale.set(scale, scale, 1);
          ring.mesh.position.z = frontZ + 0.03 + p * 0.55;
          ring.mat.opacity = (1 - p) * 0.62;
        }
      } else if (currentScan === "scanned") {
        ledMat.color.copy(colorEmerald);
        ledMat.emissive.copy(colorEmerald);
        ledMat.emissiveIntensity = 2.0;
        ledPointLight.color.copy(colorEmerald);
        ledPointLight.intensity = 1.1;
        for (const ring of waveRings) {
          ring.mat.opacity = 0;
        }
      } else {
        ledMat.color.copy(colorRed);
        ledMat.emissive.copy(colorRed);
        ledMat.emissiveIntensity = supported ? 1.65 : 1.1;
        ledPointLight.color.copy(colorRed);
        ledPointLight.intensity = supported ? 0.8 : 0.45;
        for (const ring of waveRings) {
          ring.mat.opacity = 0;
        }
      }
    };

    const renderFrame = (elapsed: number) => {
      applyVisualState(elapsed);

      if (!reducedMotion) {
        const breatheX = Math.sin(elapsed * 0.9) * 0.025;
        const breatheY = Math.cos(elapsed * 0.65) * 0.03;
        const targetRotX = baseRotX + breatheX + pointerY * 0.075;
        const targetRotY = baseRotY + breatheY + pointerX * 0.085;
        readerGroup.rotation.x += (targetRotX - readerGroup.rotation.x) * 0.08;
        readerGroup.rotation.y += (targetRotY - readerGroup.rotation.y) * 0.08;
      } else {
        readerGroup.rotation.set(baseRotX, baseRotY, 0);
      }

      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      if (disposed || document.hidden) return;
      renderFrame((now - startTime) / 1000);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    };

    const handleVisibilityChange = () => {
      if (disposed || reducedMotion) return;
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (reducedMotion) {
      renderFrame(0);
    } else if (!document.hidden) {
      rafId = requestAnimationFrame(animate);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(240, entry.contentRect.width);
      const nextH = Math.max(170, entry.contentRect.height);
      if (Math.abs(nextW - width) < 0.5 && Math.abs(nextH - height) < 0.5) {
        return;
      }
      width = nextW;
      height = nextH;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (reducedMotion) {
        renderFrame(0);
      }
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      renderer.dispose();
      if (container.contains(canvas)) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative mx-auto aspect-[16/11] w-full max-w-[340px] overflow-hidden data-[fallback=true]:flex data-[fallback=true]:items-center data-[fallback=true]:justify-center data-[fallback=true]:rounded-2xl data-[fallback=true]:border data-[fallback=true]:border-zinc-800 data-[fallback=true]:bg-zinc-900 data-[fallback=true]:text-white"
    />
  );
}
