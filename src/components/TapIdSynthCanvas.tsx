"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uResolution;
  uniform vec2 uCardSize;
  uniform float uCardRadius;
  uniform float uTime;
  uniform vec2 uMouse;

  const float PI = 3.14159265359;
  const float TWO_PI = 6.28318530718;

  // Exact rounded-rectangle signed distance function (0 on border, > 0 outside)
  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Smooth neon red / crimson spectrum cycling seamlessly around the card perimeter
  vec3 neonRedPalette(float t) {
    vec3 deepCrimson = vec3(0.58, 0.04, 0.09);
    vec3 neonRed     = vec3(0.98, 0.07, 0.15);
    vec3 scarlet     = vec3(1.00, 0.19, 0.24);
    vec3 roseGlow    = vec3(1.00, 0.38, 0.36);

    float p = fract(t) * 4.0;
    if (p < 1.0) return mix(deepCrimson, neonRed, smoothstep(0.0, 1.0, p));
    if (p < 2.0) return mix(neonRed, scarlet, smoothstep(0.0, 1.0, p - 1.0));
    if (p < 3.0) return mix(scarlet, roseGlow, smoothstep(0.0, 1.0, p - 2.0));
    return mix(roseGlow, deepCrimson, smoothstep(0.0, 1.0, p - 3.0));
  }

  void main() {
    vec2 p = (vUv - 0.5) * uResolution;
    float d = sdRoundedBox(p, uCardSize * 0.5, uCardRadius);

    // Seamless angle around the closed rounded-rectangle loop
    float angle = atan(p.y, p.x);

    // Traveling multi-harmonic synth waves (integer angular frequencies => zero seam)
    float waveA = 0.5 + 0.5 * sin(angle * 2.0 - uTime * 1.45);
    float waveB = 0.5 + 0.5 * cos(angle * 3.0 + uTime * 1.95);
    float waveC = 0.5 + 0.5 * sin(angle * 5.0 - uTime * 2.65);
    float synthPulse = clamp(waveA * 0.45 + waveB * 0.35 + waveC * 0.20, 0.0, 1.0);

    // Smooth pointer-reactive boost near cursor along the card perimeter
    vec2 mouseP = (uMouse - 0.5) * uResolution;
    float mouseDist = length(p - mouseP);
    float pointerBoost = exp(-pow(mouseDist / 160.0, 2.0)) * 0.42;
    float energy = clamp(synthPulse + pointerBoost, 0.0, 1.25);

    float distOut = max(d, 0.0);

    // 3 silky layered glow bands strictly hugging the card's exact rounded contour
    float innerRim = exp(-distOut / (2.6 + 1.8 * energy));
    float midAura = exp(-distOut / (8.5 + 6.5 * energy));
    float outerBloom = exp(-distOut / (17.0 + 9.0 * waveA));
    float contourRipple = exp(-pow((d - (3.0 + 3.5 * energy)) / 4.5, 2.0)) * 0.24;

    // Color cycling smoothly around the card border
    float colorPhase = angle / TWO_PI - uTime * 0.14;
    vec3 baseCol = neonRedPalette(colorPhase + waveB * 0.10);
    vec3 rimCol = mix(baseCol, vec3(1.0, 0.48, 0.44), 0.35 + 0.25 * energy);
    vec3 finalCol = mix(baseCol, rimCol, clamp(innerRim * 0.85, 0.0, 1.0));

    // Fade completely to 0 before touching the outer canvas boundary (zero hard edges)
    float margin = max(12.0, min((uResolution.x - uCardSize.x) * 0.5, (uResolution.y - uCardSize.y) * 0.5));
    float outerFade = 1.0 - smoothstep(margin * 0.52, margin * 0.96, d);

    float rawAlpha = innerRim * 0.72 + midAura * 0.34 + outerBloom * 0.16 + contourRipple;
    float finalAlpha = clamp(rawAlpha * outerFade, 0.0, 0.92);

    // Standard non-premultiplied alpha for THREE.NormalBlending on white
    gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), finalAlpha);
  }
`;

export function TapIdSynthCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);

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

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    container.replaceChildren(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const readSizes = () => {
      const bounds = container.getBoundingClientRect();
      const width = Math.max(120, bounds.width || 640);
      const height = Math.max(120, bounds.height || 480);

      const parentBounds = container.parentElement?.getBoundingClientRect();
      const cardW = parentBounds?.width
        ? Math.max(80, parentBounds.width)
        : Math.max(80, width - 48);
      const cardH = parentBounds?.height
        ? Math.max(80, parentBounds.height)
        : Math.max(80, height - 48);

      return { width, height, cardW, cardH };
    };

    let { width, height, cardW, cardH } = readSizes();
    renderer.setSize(width, height, false);

    const uniforms = {
      uResolution: { value: new THREE.Vector2(width, height) },
      uCardSize: { value: new THREE.Vector2(cardW, cardH) },
      uCardRadius: { value: 24.0 },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    scene.add(new THREE.Mesh(geometry, material));

    const targetMouse = new THREE.Vector2(0.5, 0.5);
    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const bounds = container.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const nx = (event.clientX - bounds.left) / bounds.width;
      const ny = 1 - (event.clientY - bounds.top) / bounds.height;
      targetMouse.x = Math.min(1, Math.max(0, nx));
      targetMouse.y = Math.min(1, Math.max(0, ny));
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    let disposed = false;
    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      if (disposed || document.hidden) return;
      uniforms.uTime.value = (now - startTime) / 1000;
      uniforms.uMouse.value.lerp(targetMouse, 0.06);
      renderer.render(scene, camera);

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
      uniforms.uTime.value = 1.8;
      renderer.render(scene, camera);
    } else if (!document.hidden) {
      rafId = requestAnimationFrame(animate);
    }

    const syncSizes = () => {
      const next = readSizes();
      if (
        Math.abs(next.width - width) < 0.5 &&
        Math.abs(next.height - height) < 0.5 &&
        Math.abs(next.cardW - cardW) < 0.5 &&
        Math.abs(next.cardH - cardH) < 0.5
      ) {
        return;
      }
      width = next.width;
      height = next.height;
      cardW = next.cardW;
      cardH = next.cardH;
      renderer.setSize(width, height, false);
      uniforms.uResolution.value.set(width, height);
      uniforms.uCardSize.value.set(cardW, cardH);
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    };

    const resizeObserver = new ResizeObserver(syncSizes);
    resizeObserver.observe(container);
    if (container.parentElement) {
      resizeObserver.observe(container.parentElement);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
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
      className="pointer-events-none absolute -inset-6 z-0 sm:-inset-9 data-[fallback=true]:rounded-[2.25rem] data-[fallback=true]:bg-[radial-gradient(closest-side,rgba(239,24,46,0.28),transparent_100%)]"
    />
  );
}
