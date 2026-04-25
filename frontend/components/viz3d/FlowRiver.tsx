"use client";
import { useEffect, useRef } from "react";

/**
 * Particle "river" — money flowing in (top-right) and out (bottom-left).
 * Particles are projected from 3D space onto canvas, giving depth/parallax.
 */
type Props = {
  width?: number;
  height?: number;
  inRate?: number; // particles/sec inbound
  outRate?: number;
};

type P = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  age: number;
  out: boolean;
  hue: string;
};

export default function FlowRiver({
  width = 720,
  height = 280,
  inRate = 28,
  outRate = 14,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const dpr = window.devicePixelRatio || 1;
    cvs.width = width * dpr;
    cvs.height = height * dpr;
    const ctx = cvs.getContext("2d")!;
    ctx.scale(dpr, dpr);

    const particles: P[] = [];
    let last = performance.now();
    let inBank = 0;
    let outBank = 0;
    let raf = 0;

    const spawn = (out: boolean) => {
      // 3D space: x in [-1,1] (left=out, right=in), y in [-0.6,0.6], z in [-1,1]
      const sx = out ? 1 : -1;
      particles.push({
        x: sx * 1.05,
        y: (Math.random() - 0.5) * 0.8,
        z: (Math.random() - 0.5) * 1.6,
        vx: (out ? -1 : 1) * (0.45 + Math.random() * 0.35),
        vy: (Math.random() - 0.5) * 0.06,
        vz: (Math.random() - 0.5) * 0.05,
        life: 2.6 + Math.random() * 1.2,
        age: 0,
        out,
        hue: out ? "#ff9a42" : "#7fffb2",
      });
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      inBank += inRate * dt;
      outBank += outRate * dt;
      while (inBank >= 1) { spawn(false); inBank -= 1; }
      while (outBank >= 1) { spawn(true); outBank -= 1; }

      // fade trail
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(0, 0, width, height);

      // central pillar (you)
      const cx = width / 2;
      const cy = height / 2;
      const pillarG = ctx.createLinearGradient(cx - 30, 0, cx + 30, 0);
      pillarG.addColorStop(0, "rgba(244,244,246,0)");
      pillarG.addColorStop(0.5, "rgba(244,244,246,0.08)");
      pillarG.addColorStop(1, "rgba(244,244,246,0)");
      ctx.fillStyle = pillarG;
      ctx.fillRect(cx - 30, 0, 60, height);

      // step + render
      const focal = 1.4;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.age > p.life || Math.abs(p.x) > 1.4) {
          particles.splice(i, 1);
          continue;
        }
        // perspective
        const scale = focal / (focal - p.z * 0.5);
        const px = cx + p.x * (width * 0.45) * scale;
        const py = cy + p.y * (height * 0.42) * scale;
        const r = 1.2 + scale * 1.4;
        const alpha = Math.min(1, (p.life - p.age) / p.life) * (0.4 + 0.6 * scale * 0.7);
        ctx.fillStyle = hexA(p.hue, alpha);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();

        // glow halo on closer particles
        if (scale > 1.05) {
          ctx.fillStyle = hexA(p.hue, alpha * 0.18);
          ctx.beginPath();
          ctx.arc(px, py, r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // labels
      ctx.font = "500 11px ui-sans-serif, system-ui";
      ctx.fillStyle = "rgba(127,255,178,0.75)";
      ctx.textAlign = "left";
      ctx.fillText("← incoming", 12, height - 14);
      ctx.fillStyle = "rgba(255,154,66,0.75)";
      ctx.textAlign = "right";
      ctx.fillText("outgoing →", width - 12, height - 14);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [width, height, inRate, outRate]);

  return (
    <canvas
      ref={ref}
      style={{
        width,
        height,
        display: "block",
        background: "#0a0a0f",
        borderRadius: 16,
      }}
    />
  );
}

function hexA(hex: string, a: number) {
  const m = hex.replace("#", "");
  const r = parseInt(m.slice(0, 2), 16);
  const g = parseInt(m.slice(2, 4), 16);
  const b = parseInt(m.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
