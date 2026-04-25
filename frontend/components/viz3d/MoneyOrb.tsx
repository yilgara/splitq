"use client";
import { useEffect, useRef } from "react";

/**
 * Rotating point-cloud sphere where each point's brightness pulses with
 * the budget fill ratio. Pure canvas, no deps.
 */
type Props = {
  size?: number;
  fill?: number; // 0..1 — share of budget consumed
  color?: string; // hex without #
  count?: number;
};

export default function MoneyOrb({
  size = 320,
  fill = 0.55,
  color = "f4f4f6",
  count = 1100,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const dpr = window.devicePixelRatio || 1;
    cvs.width = size * dpr;
    cvs.height = size * dpr;
    const ctx = cvs.getContext("2d")!;
    ctx.scale(dpr, dpr);

    // fibonacci sphere
    const pts: [number, number, number][] = [];
    const phi = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const t = phi * i;
      pts.push([Math.cos(t) * r, y, Math.sin(t) * r]);
    }

    let raf = 0;
    let t0 = performance.now();
    const tone = parseHex(color);

    const draw = (now: number) => {
      const dt = (now - t0) / 1000;
      ctx.clearRect(0, 0, size, size);

      // soft halo
      const halo = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.1,
        size / 2,
        size / 2,
        size * 0.55,
      );
      halo.addColorStop(0, `rgba(${tone.r},${tone.g},${tone.b},${0.06 + fill * 0.18})`);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const R = size * 0.36;

      const cosY = Math.cos(dt * 0.4);
      const sinY = Math.sin(dt * 0.4);
      const cosX = Math.cos(dt * 0.18);
      const sinX = Math.sin(dt * 0.18);

      // depth sort
      const proj = pts.map((p) => {
        // rotate around Y
        let x = p[0] * cosY + p[2] * sinY;
        let z = -p[0] * sinY + p[2] * cosY;
        let y = p[1];
        // rotate around X
        const y2 = y * cosX - z * sinX;
        z = y * sinX + z * cosX;
        y = y2;
        return [x, y, z] as [number, number, number];
      });
      proj.sort((a, b) => a[2] - b[2]);

      for (let i = 0; i < proj.length; i++) {
        const [x, y, z] = proj[i];
        const depth = (z + 1) / 2; // 0..1
        const px = cx + x * R;
        const py = cy + y * R;
        const sz = 0.6 + depth * 1.6;
        const lit = depth > 0.5 ? 1 : 0.25;
        const live =
          fill > 0
            ? 0.4 + 0.6 * Math.max(0, Math.sin(dt * 1.4 + i * 0.05) * fill)
            : 0.3;
        const a = lit * (0.25 + 0.75 * live);
        ctx.fillStyle = `rgba(${tone.r},${tone.g},${tone.b},${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, sz, 0, Math.PI * 2);
        ctx.fill();
      }

      // central core throbs with fill
      const coreR = R * 0.18 * (0.85 + 0.25 * Math.sin(dt * 2));
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, `rgba(${tone.r},${tone.g},${tone.b},${0.5 * fill + 0.1})`);
      core.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, fill, color, count]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, display: "block" }}
    />
  );
}

function parseHex(h: string) {
  const m = h.replace("#", "");
  return {
    r: parseInt(m.slice(0, 2), 16),
    g: parseInt(m.slice(2, 4), 16),
    b: parseInt(m.slice(4, 6), 16),
  };
}
