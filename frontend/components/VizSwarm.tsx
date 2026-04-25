"use client";
import { useEffect, useRef } from "react";

type Particle = {
  a: number;
  r: number;
  speed: number;
  offset: number;
  size: number;
  hue: number;
};

export default function VizSwarm({
  size = 380,
  active = true,
  count = 320,
}: {
  size?: number;
  active?: boolean;
  count?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const baseR = size * 0.32;

    const particles: Particle[] = Array.from({ length: count }, () => {
      const a = Math.random() * Math.PI * 2;
      const r = baseR * (0.7 + Math.random() * 0.5);
      return {
        a,
        r,
        speed: 0.002 + Math.random() * 0.008,
        offset: Math.random() * Math.PI * 2,
        size: 0.5 + Math.random() * 1.8,
        hue: Math.random(),
      };
    });

    // neutral white palette
    const palette = [
      "255,255,255",
      "244,244,246",
      "220,220,224",
      "200,200,204",
    ];

    let t = 0;
    let raf = 0;

    const render = () => {
      t += active ? 1 : 0.3;
      ctx.fillStyle = "rgba(7,7,11,0.22)";
      ctx.fillRect(0, 0, size, size);

      const breath = active ? Math.sin(t * 0.02) * 0.08 + 1 : 1;

      particles.forEach((p) => {
        p.a += p.speed * (active ? 1 : 0.4);
        const wob = Math.sin(t * 0.03 + p.offset) * (active ? 12 : 4);
        const r = (p.r + wob) * breath;
        const x = cx + Math.cos(p.a) * r;
        const y = cy + Math.sin(p.a) * r * 0.95;

        const phase = (p.hue * palette.length + t * 0.0015) % palette.length;
        const i0 = Math.floor(phase) % palette.length;
        const i1 = (i0 + 1) % palette.length;
        const mix = phase - Math.floor(phase);
        const c0 = palette[i0].split(",").map(Number);
        const c1 = palette[i1].split(",").map(Number);
        const color = c0
          .map((v, k) => Math.round(v + (c1[k] - v) * mix))
          .join(",");
        const alpha = 0.35 + Math.sin(t * 0.04 + p.offset) * 0.25;

        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${color},${alpha})`;
        ctx.shadowColor = `rgba(${color},0.8)`;
        ctx.shadowBlur = 8;
        ctx.fill();
      });
      ctx.shadowBlur = 0;

      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseR * 0.9);
      glow.addColorStop(0, `rgba(255,255,255,${active ? 0.18 : 0.08})`);
      glow.addColorStop(0.5, `rgba(244,244,246,${active ? 0.08 : 0.04})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.9, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(raf);
  }, [size, active, count]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, display: "block", background: "#07070b" }}
    />
  );
}
