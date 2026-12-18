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

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float sdTaperedCapsule(vec2 p, vec2 a, vec2 b, float r1, float r2) {
    vec2 ba = b - a;
    float l2 = dot(ba, ba);
    float h = l2 > 0.00001 ? clamp(dot(p - a, ba) / l2, 0.0, 1.0) : 0.0;
    float r = mix(r1, r2, h);
    return length(p - a - ba * h) - r;
  }

  float blobField(vec2 p, float aspect, vec2 mousePos, float t) {
    float halfW = 0.5 * aspect;
    float isWide = smoothstep(0.75, 1.15, aspect);

    // Subtle organic surface wobble
    float wobble = (noise(p * 3.2 + vec2(t * 0.45, -t * 0.35)) - 0.5) * 0.022;

    // Gentle pointer attraction near cursor
    vec2 toMouse = p - mousePos;
    float mouseDist = length(toMouse);
    vec2 pointerPull = toMouse * exp(-mouseDist * 4.5) * 0.065;
    vec2 q = p + pointerPull;

    // 1. Bottom-left sweeping liquid red wave (rising from lower-left corner)
    float leftWaveX = clamp(q.x, -halfW - 0.2, 0.15);
    float crestX = mix(-halfW * 0.48, -halfW * 0.60, isWide);
    float waveProfile =
      -0.46 +
      0.19 * exp(-pow((leftWaveX - crestX) / max(0.24, halfW * 0.44), 2.0)) +
      0.022 * sin(leftWaveX * 5.0 + t * 0.9) +
      0.014 * cos(leftWaveX * 8.0 - t * 0.65);
    float dBottomLeftWave = q.y - waveProfile;
    // Fade wave smoothly rightward under card center
    float rightFade = smoothstep(-0.02, 0.28, q.x) * 0.42;
    dBottomLeftWave += rightFade;

    // 2. Left curved teardrop / splash blob floating above the bottom-left wave
    float leftCardEdge = -mix(0.20, 0.29, isWide);
    vec2 lHead = vec2(leftCardEdge - mix(0.11, 0.21, isWide) + sin(t * 0.75) * 0.02, -0.02 + cos(t * 0.65) * 0.025);
    vec2 lMid  = vec2(leftCardEdge - mix(0.06, 0.11, isWide) + cos(t * 0.6) * 0.015, -0.11 + sin(t * 0.85) * 0.02);
    vec2 lTail = vec2(leftCardEdge - mix(0.03, 0.055, isWide) + sin(t * 0.9) * 0.01, -0.25 + cos(t * 0.7) * 0.018);

    float dLeftSplashA = sdTaperedCapsule(q, lHead, lMid, mix(0.048, 0.072, isWide), mix(0.038, 0.054, isWide));
    float dLeftSplashB = sdTaperedCapsule(q, lMid, lTail, mix(0.038, 0.054, isWide), 0.014);
    float dLeftSplash = smin(dLeftSplashA, dLeftSplashB, 0.035);

    // Combine bottom-left wave and left curved splash with liquid surface tension
    float dLeftCluster = smin(dBottomLeftWave, dLeftSplash, 0.048);

    // 3. Top-right / right-side S-curved wavy red splash
    float rightCardEdge = mix(0.20, 0.29, isWide);
    vec2 rTop   = vec2(rightCardEdge + mix(0.12, 0.28, isWide) + sin(t * 0.55) * 0.025, 0.54);
    vec2 rBend1 = vec2(rightCardEdge + mix(0.05, 0.13, isWide) + cos(t * 0.72) * 0.022, 0.28 + sin(t * 0.65) * 0.02);
    vec2 rBend2 = vec2(rightCardEdge + mix(0.11, 0.21, isWide) + sin(t * 0.68) * 0.024, 0.10 + cos(t * 0.78) * 0.02);
    vec2 rEnd   = vec2(rightCardEdge + mix(0.03, 0.06, isWide) + cos(t * 0.85) * 0.016, -0.05 + sin(t * 0.7) * 0.018);

    float dRightA = sdTaperedCapsule(q, rTop, rBend1, mix(0.11, 0.19, isWide), mix(0.065, 0.105, isWide));
    float dRightB = sdTaperedCapsule(q, rBend1, rBend2, mix(0.065, 0.105, isWide), mix(0.075, 0.12, isWide));
    float dRightC = sdTaperedCapsule(q, rBend2, rEnd, mix(0.075, 0.12, isWide), 0.022);
    float dRightFill = length(q - vec2(halfW + 0.08, 0.36 + sin(t * 0.4) * 0.03)) - mix(0.24, 0.42, isWide);

    float dRightWave = smin(smin(dRightA, dRightB, 0.07), smin(dRightC, dRightFill, 0.12), 0.08);

    // 4. Small floating liquid red droplet near right side of the card
    vec2 dropCenter = vec2(
      rightCardEdge + mix(0.035, 0.075, isWide) + sin(t * 1.15) * 0.014,
      0.095 + cos(t * 0.95) * 0.018
    );
    float dDrop = length(q - dropCenter) - (mix(0.02, 0.03, isWide) + 0.003 * sin(t * 1.6));

    // Tiny secondary accent bead on lower-left wave crest
    vec2 dropLeftCenter = vec2(
      leftCardEdge - mix(0.16, 0.28, isWide) + cos(t * 1.05) * 0.015,
      -0.15 + sin(t * 1.1) * 0.015
    );
    float dDropLeft = length(q - dropLeftCenter) - mix(0.014, 0.02, isWide);

    float d = min(dLeftCluster, smin(dRightWave, dDrop, 0.016));
    d = min(d, dDropLeft);

    return d + wobble;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    vec2 mouseScaled = (uMouse - 0.5) * vec2(aspect, 1.0);
    float t = uTime * 0.9;

    float d = blobField(p, aspect, mouseScaled, t);

    // Crisp anti-aliased edge
    float aa = 1.6 / max(uResolution.y, 1.0);
    float alpha = smoothstep(aa, -aa, d);

    // Finite-difference 3D liquid dome normal
    float eps = 0.0035;
    float dx = blobField(p + vec2(eps, 0.0), aspect, mouseScaled, t) -
               blobField(p - vec2(eps, 0.0), aspect, mouseScaled, t);
    float dy = blobField(p + vec2(0.0, eps), aspect, mouseScaled, t) -
               blobField(p - vec2(0.0, eps), aspect, mouseScaled, t);
    vec3 normal = normalize(vec3(-dx, -dy, 0.055));

    // Soft ambient rose-maroon cast shadow on white around liquid edges (premultiplied alpha)
    float shadowA = smoothstep(0.065, -0.005, d - 0.006) * 0.12;
    vec3 shadowCol = vec3(0.45, 0.08, 0.10);

    // Glossy HAU Maroon & Crimson liquid shading
    vec3 lightDir = normalize(vec3(-0.42, 0.62, 0.66));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float diff = clamp(dot(normal, lightDir), 0.0, 1.0);
    float spec = pow(clamp(dot(normal, halfVec), 0.0, 1.0), 26.0);
    float fresnel = pow(1.0 - clamp(normal.z, 0.0, 1.0), 2.2);

    vec3 deepMaroon = vec3(0.412, 0.047, 0.059);
    vec3 hauMaroon  = vec3(0.560, 0.070, 0.086);
    vec3 vividRed   = vec3(0.820, 0.125, 0.165);

    vec3 blobColor = mix(deepMaroon, hauMaroon, smoothstep(-0.08, 0.0, d) * 0.5 + 0.5);
    blobColor = mix(blobColor, vividRed, diff * 0.72);
    blobColor += vec3(0.98, 0.45, 0.48) * fresnel * 0.22;
    blobColor += vec3(1.0, 0.90, 0.90) * spec * 0.26;

    vec3 premulShadow = shadowCol * shadowA;
    vec3 premulBlob = clamp(blobColor, 0.0, 1.0) * alpha;
    vec3 outRgb = premulBlob + premulShadow * (1.0 - alpha);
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
