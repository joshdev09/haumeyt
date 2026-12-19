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
  uniform float uTime;
  uniform vec2 uMouse;

  // Single continuous C-infinity wave profile spanning full width (left hill -> calm trough -> gentle shoulder -> high right rise)
  float waveHeight(float u, float t, float isWide, float mouseX) {
    float base = 0.105;
    float leftHill = 0.135 * exp(-pow((u - 0.0) / 0.15, 2.0));
    float midShoulder = 0.125 * exp(-pow((u - 0.64) / 0.16, 2.0));
    float rightRise = mix(0.40, 0.56, isWide) * exp(-pow((u - 1.02) / 0.20, 2.0));

    float undulation =
      0.014 * sin(u * 5.2 + t * 0.85) +
      0.009 * cos(u * 8.4 - t * 0.62) +
      0.006 * sin(u * 3.1 - t * 0.45);

    float mouseSwell = 0.022 * exp(-pow((u - mouseX) / 0.14, 2.0));

    return base + leftHill + midShoulder + rightRise + undulation + mouseSwell;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float isWide = smoothstep(0.75, 1.15, aspect);
    float t = uTime * 0.85;
    float u = vUv.x;
    float y = vUv.y;

    float h = waveHeight(u, t, isWide, uMouse.x);

    // Distance below wave crest (negative inside wave, positive above in white sky)
    float d = y - h;

    // Smooth anti-aliased edge scaled cleanly across viewports
    float aa = 1.6 / max(uResolution.y, 1.0);
    float alpha = smoothstep(aa, -aa, d);

    // Finite-difference slope for silky lighting along the single connected crest
    float eps = 0.004;
    float dhdu = (waveHeight(u + eps, t, isWide, uMouse.x) -
                  waveHeight(u - eps, t, isWide, uMouse.x)) / (2.0 * eps);
    vec2 curveNormal = normalize(vec2(-dhdu * 0.35, 1.0));

    // Soft rose-maroon shadow just above the wave curve on pure white
    float shadowA = smoothstep(0.055, -0.004, d - 0.005) * 0.09;
    vec3 shadowCol = vec3(0.48, 0.08, 0.10);

    // Smooth internal liquid depth bands inside the continuous red wave
    float depth = clamp((h - y) / max(h, 0.18), 0.0, 1.0);
    float flowBand = 0.5 + 0.5 * sin(u * 4.2 - y * 3.4 + t * 0.55);
    float crestRim = smoothstep(-0.045, 0.0, d);
    float lightRim = clamp(dot(curveNormal, normalize(vec2(-0.35, 0.94))), 0.0, 1.0);

    vec3 deepMaroon = vec3(0.490, 0.055, 0.068);
    vec3 hauMaroon  = vec3(0.675, 0.075, 0.098);
    vec3 vividRed   = vec3(0.875, 0.130, 0.170);
    vec3 rimGlow    = vec3(0.960, 0.340, 0.380);

    vec3 waveColor = mix(hauMaroon, deepMaroon, smoothstep(0.15, 0.92, depth));
    waveColor = mix(waveColor, vividRed, flowBand * 0.35 + lightRim * 0.25);
    waveColor = mix(waveColor, rimGlow, crestRim * 0.22);

    vec3 premulShadow = shadowCol * shadowA;
    vec3 premulWave = clamp(waveColor, 0.0, 1.0) * alpha;
    vec3 outRgb = premulWave + premulShadow * (1.0 - alpha);
    float outAlpha = alpha + shadowA * (1.0 - alpha);
    gl_FragColor = vec4(outRgb, outAlpha);
  }
`;

export function LoginFluidCanvas() {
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

    const rect = container.getBoundingClientRect();
    let width = Math.max(320, rect.width || window.innerWidth);
    let height = Math.max(320, rect.height || window.innerHeight);
    renderer.setSize(width, height, false);

    const uniforms = {
      uResolution: { value: new THREE.Vector2(width, height) },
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
      targetMouse.x = Math.min(1, Math.max(0, event.clientX / Math.max(width, 1)));
      targetMouse.y = Math.min(
        1,
        Math.max(0, 1 - event.clientY / Math.max(height, 1))
      );
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    let disposed = false;
    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      if (disposed) return;
      uniforms.uTime.value = (now - startTime) / 1000;
      uniforms.uMouse.value.lerp(targetMouse, 0.06);
      renderer.render(scene, camera);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    };

    if (reducedMotion) {
      uniforms.uTime.value = 1.4;
      renderer.render(scene, camera);
    } else {
      rafId = requestAnimationFrame(animate);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(320, entry.contentRect.width);
      const nextH = Math.max(320, entry.contentRect.height);
      if (Math.abs(nextW - width) < 0.5 && Math.abs(nextH - height) < 0.5) {
        return;
      }
      width = nextW;
      height = nextH;
      renderer.setSize(width, height, false);
      uniforms.uResolution.value.set(width, height);
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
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
      className="pointer-events-none fixed inset-0 z-0 data-[fallback=true]:bg-transparent"
    />
  );
}
