"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface MobileNavBarCanvasProps {
  activeIndex: number;
  itemCount: number;
  horizontalPaddingPx?: number;
}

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
  uniform float uActiveX;
  uniform float uOrbVisible;
  uniform float uStretch;
  uniform float uDip;
  uniform float uPulse;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  float opSmoothSubtraction(float d1, float d2, float k) {
    float h = clamp(0.5 - 0.5 * (d2 + d1) / k, 0.0, 1.0);
    return mix(d2, -d1, h) + k * h * (1.0 - h);
  }

  void main() {
    vec2 px = vUv * uResolution;
    float w = max(uResolution.x, 1.0);
    float h = max(uResolution.y, 1.0);

    // Dark curved pill base (60px height at bottom of 78px canvas)
    float barHeight = 60.0;
    vec2 barCenter = vec2(w * 0.5, barHeight * 0.5);
    vec2 barHalf = vec2(max(w * 0.5 - 0.5, 1.0), barHeight * 0.5 - 0.5);
    float barSdf = sdRoundedBox(px - barCenter, barHalf, 22.0);

    // Raised orb center & subtle transit deformation
    vec2 orbCenter = vec2(uActiveX, 53.0 - uDip);
    vec2 orbRel = px - orbCenter;
    vec2 orbScaled = vec2(orbRel.x / (1.0 + uStretch), orbRel.y * (1.0 + uStretch * 0.35));

    float orbRadius = 23.0 * uOrbVisible;
    float cutoutRadius = 29.5 * uOrbVisible;
    float cutoutSdf = length(orbScaled) - cutoutRadius;

    float carvedBarSdf = opSmoothSubtraction(cutoutSdf, barSdf, 11.5 * max(uOrbVisible, 0.01));
    float finalBarSdf = mix(barSdf, carvedBarSdf, uOrbVisible);

    // Smoked-glass curved pill base (60px height at bottom of 78px canvas)
    float barMask = 1.0 - smoothstep(-0.75, 0.75, finalBarSdf);
    float borderRim = smoothstep(-1.5, -0.45, finalBarSdf) * (1.0 - smoothstep(-0.25, 0.65, finalBarSdf));
    float topFactor = smoothstep(26.0, 60.0, px.y);
    float verticalSheen = smoothstep(0.0, barHeight, px.y);
    float notchProximity = exp(-abs(cutoutSdf) * 0.24) * uPulse * uOrbVisible;

    vec3 barColor = vec3(0.085, 0.085, 0.105);
    barColor += vec3(0.055, 0.055, 0.065) * verticalSheen;
    barColor += vec3(0.85, 0.86, 0.92) * borderRim * (0.14 + topFactor * 0.14);
    barColor += vec3(0.482, 0.067, 0.075) * notchProximity * 0.24;
    float barA = barMask * 0.76;

    // Satin translucent 3D-lit HAU Maroon orb (#7B1113)
    float orbSdf = length(orbScaled) - orbRadius;
    float orbMask = (1.0 - smoothstep(-0.75, 0.75, orbSdf)) * uOrbVisible;
    float orbBorder = smoothstep(-1.4, -0.35, orbSdf) * (1.0 - smoothstep(-0.2, 0.65, orbSdf)) * uOrbVisible;

    vec2 norm2d = orbRadius > 0.01 ? orbScaled / orbRadius : vec2(0.0);
    float r2 = clamp(dot(norm2d, norm2d), 0.0, 1.0);
    vec3 normal = vec3(norm2d, sqrt(max(0.0, 1.0 - r2)));
    float diffuse = dot(normal, normalize(vec3(-0.32, 0.55, 0.77)));
    float rim = pow(1.0 - normal.z, 2.5);

    vec3 maroonBase = vec3(0.482, 0.067, 0.075);
    vec3 maroonHighlight = vec3(0.65, 0.14, 0.16);
    vec3 orbColor = mix(maroonBase * 0.88, maroonHighlight, clamp(diffuse * 0.55 + 0.35, 0.0, 1.0));
    orbColor += vec3(0.16, 0.06, 0.07) * rim * (0.35 + uPulse * 0.4);
    orbColor += vec3(0.95, 0.82, 0.82) * orbBorder * 0.16;
    float orbA = orbMask * 0.90;

    // Exact premultiplied Porter-Duff compositing
    vec3 premulBar = barColor * barA;
    vec3 premulOrb = orbColor * orbA;
    vec3 outRgb = premulOrb + premulBar * (1.0 - orbA);
    float outAlpha = orbA + barA * (1.0 - orbA);

    gl_FragColor = vec4(outRgb, outAlpha);
  }
`;

export function MobileNavBarCanvas({
  activeIndex,
  itemCount,
  horizontalPaddingPx = 18,
}: MobileNavBarCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const targetIndexRef = useRef(activeIndex);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetIndexRef.current = activeIndex;
    wakeRef.current?.();
  }, [activeIndex, itemCount, horizontalPaddingPx]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getSlotX = (index: number, width: number) => {
      const innerWidth = Math.max(1, width - horizontalPaddingPx * 2);
      const slotWidth = innerWidth / Math.max(1, itemCount);
      const clamped = Math.max(0, Math.min(itemCount - 1, index));
      return horizontalPaddingPx + slotWidth * (clamped + 0.5);
    };

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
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

    const initialRect = container.getBoundingClientRect();
    let width = Math.max(240, initialRect.width || 360);
    let height = Math.max(78, initialRect.height || 78);
    renderer.setSize(width, height, false);

    let currentX = getSlotX(
      targetIndexRef.current >= 0 ? targetIndexRef.current : 0,
      width
    );
    let velocityX = 0;
    let orbVisible = targetIndexRef.current >= 0 ? 1 : 0;
    let pulse = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let isRunning = false;
    let lastTargetIndex = targetIndexRef.current;

    const uniforms = {
      uResolution: { value: new THREE.Vector2(width, height) },
      uActiveX: { value: currentX },
      uOrbVisible: { value: orbVisible },
      uStretch: { value: 0 },
      uDip: { value: 0 },
      uPulse: { value: 0 },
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

    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const renderFrame = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const desiredIndex = targetIndexRef.current;
      const desiredVisible = desiredIndex >= 0 ? 1 : 0;
      const desiredX = getSlotX(desiredIndex >= 0 ? desiredIndex : 0, width);

      if (desiredIndex !== lastTargetIndex) {
        lastTargetIndex = desiredIndex;
        pulse = 1;
      }

      if (reducedMotion) {
        currentX = desiredX;
        velocityX = 0;
        orbVisible = desiredVisible;
        pulse = 0;
      } else {
        // Subtle, crisp spring physics (non-exaggerated)
        const stiffness = 235;
        const damping = 26;
        const force = (desiredX - currentX) * stiffness;
        const accel = force - velocityX * damping;
        velocityX += accel * dt;
        currentX += velocityX * dt;
        orbVisible += (desiredVisible - orbVisible) * Math.min(1, dt * 12);
        pulse = Math.max(0, pulse - dt * 2.8);
      }

      const speed = Math.abs(velocityX);
      uniforms.uActiveX.value = currentX;
      uniforms.uOrbVisible.value = orbVisible;
      uniforms.uStretch.value = Math.min(0.045, speed * 0.00014);
      uniforms.uDip.value = Math.min(1.6, speed * 0.0024);
      uniforms.uPulse.value = pulse;

      renderer.render(scene, camera);

      const settled =
        reducedMotion ||
        (Math.abs(desiredX - currentX) < 0.15 &&
          speed < 0.8 &&
          Math.abs(desiredVisible - orbVisible) < 0.01 &&
          pulse < 0.01);

      if (settled) {
        currentX = desiredX;
        velocityX = 0;
        orbVisible = desiredVisible;
        pulse = 0;
        uniforms.uActiveX.value = currentX;
        uniforms.uOrbVisible.value = orbVisible;
        uniforms.uStretch.value = 0;
        uniforms.uDip.value = 0;
        uniforms.uPulse.value = 0;
        renderer.render(scene, camera);
        isRunning = false;
        rafId = 0;
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const wake = () => {
      if (isRunning) return;
      isRunning = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    };

    wakeRef.current = wake;
    wake();

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(240, entry.contentRect.width);
      const nextHeight = Math.max(78, entry.contentRect.height);
      if (
        Math.abs(nextWidth - width) < 0.5 &&
        Math.abs(nextHeight - height) < 0.5
      ) {
        return;
      }
      width = nextWidth;
      height = nextHeight;
      renderer.setSize(width, height, false);
      uniforms.uResolution.value.set(width, height);
      currentX = getSlotX(
        targetIndexRef.current >= 0 ? targetIndexRef.current : 0,
        width
      );
      wake();
    });
    resizeObserver.observe(container);

    return () => {
      wakeRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (container.contains(canvas)) {
        container.removeChild(canvas);
      }
    };
  }, [horizontalPaddingPx, itemCount]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible data-[fallback=true]:top-[18px] data-[fallback=true]:rounded-[22px] data-[fallback=true]:border data-[fallback=true]:border-white/15 data-[fallback=true]:bg-[#141418]/78 data-[fallback=true]:backdrop-blur-md"
    />
  );
}
