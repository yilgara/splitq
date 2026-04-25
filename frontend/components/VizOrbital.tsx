"use client";
import { useEffect, useRef } from "react";

export default function VizOrbital({ size = 260 }: { size?: number }) {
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

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const orbits = [
        { r: size * 0.18, n: 6, speed: 0.8, off: 0 },
        { r: size * 0.28, n: 10, speed: -0.5, off: 0.3 },
        { r: size * 0.4, n: 14, speed: 0.35, off: 0.7 },
      ];

      orbits.forEach((o) => {
        ctx.beginPath();
        ctx.arc(cx, cy, o.r, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      orbits.forEach((o) => {
        for (let i = 0; i < o.n; i++) {
          const a = (i / o.n) * Math.PI * 2 + t * o.speed + o.off;
          const x = cx + Math.cos(a) * o.r;
          const y = cy + Math.sin(a) * o.r;
          const s = 2 + Math.sin(t * 3 + i) * 1.2;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1, s), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(0,211,138,${0.55 + 0.35 * Math.sin(t * 2 + i)})`;
          ctx.fill();
        }
      });

      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return <canvas ref={ref} style={{ width: size, height: size }} />;
}
