"use client";
import { useEffect, useRef } from "react";

/**
 * Pseudo-3D galaxy of friend nodes orbiting "you" at the center on tilted
 * elliptical paths. Edges drawn from center, opacity = recency. Pure canvas.
 */
type Person = { name: string; owes: number; tone?: string };
type Props = {
  size?: number;
  me?: string;
  people?: Person[];
};

const DEFAULT_PEOPLE: Person[] = [
  { name: "Sam", owes: 32, tone: "#7fffb2" },
  { name: "Jess", owes: 18, tone: "#5fb8f5" },
  { name: "Alex", owes: 47, tone: "#ff9a42" },
  { name: "Mira", owes: 12, tone: "#c944ff" },
  { name: "Theo", owes: 24, tone: "#ffe08a" },
  { name: "Nora", owes: 9, tone: "#ffb3c7" },
];

export default function DebtGalaxy({
  size = 420,
  me = "You",
  people = DEFAULT_PEOPLE,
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

    const cx = size / 2;
    const cy = size / 2;

    // give each person an orbit radius scaled by debt size
    const max = Math.max(...people.map((p) => p.owes), 1);
    const orbits = people.map((p, i) => ({
      ...p,
      a: 0.18 * size + (p.owes / max) * 0.22 * size, // semi-major
      b: 0.14 * size + (p.owes / max) * 0.16 * size, // semi-minor (tilt)
      phase: (i / people.length) * Math.PI * 2,
      speed: 0.18 + (1 - p.owes / max) * 0.4,
      tilt: ((i % 3) - 1) * 0.45,
    }));

    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const dt = (now - t0) / 1000;
      ctx.clearRect(0, 0, size, size);

      // background nebula
      const neb = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.6);
      neb.addColorStop(0, "rgba(244,244,246,0.08)");
      neb.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, size, size);

      // orbit ellipses
      ctx.lineWidth = 1;
      for (const o of orbits) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(o.tilt);
        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.beginPath();
        ctx.ellipse(0, 0, o.a, o.b, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // sort nodes by depth so "behind" ones render first
      const proj = orbits.map((o) => {
        const ang = o.phase + dt * o.speed;
        const lx = Math.cos(ang) * o.a;
        const ly = Math.sin(ang) * o.b;
        // apply tilt rotation
        const rx = lx * Math.cos(o.tilt) - ly * Math.sin(o.tilt);
        const ry = lx * Math.sin(o.tilt) + ly * Math.cos(o.tilt);
        const depth = (Math.sin(ang) + 1) / 2; // 0 = behind, 1 = front
        return { o, x: cx + rx, y: cy + ry, depth };
      });
      proj.sort((a, b) => a.depth - b.depth);

      // edges
      for (const p of proj) {
        const a = 0.15 + p.depth * 0.35;
        const grad = ctx.createLinearGradient(cx, cy, p.x, p.y);
        grad.addColorStop(0, `rgba(244,244,246,${0.05 + p.depth * 0.1})`);
        grad.addColorStop(1, hexA(p.o.tone || "#f4f4f6", a));
        ctx.strokeStyle = grad;
        ctx.lineWidth = 0.6 + p.depth * 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      // center "you"
      const youR = 22;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, youR);
      cg.addColorStop(0, "rgba(244,244,246,0.95)");
      cg.addColorStop(1, "rgba(244,244,246,0.15)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, youR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0a0a0f";
      ctx.font = "600 11px ui-sans-serif, system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(me.slice(0, 2).toUpperCase(), cx, cy);

      // nodes
      for (const p of proj) {
        const r = 10 + p.depth * 10 + (p.o.owes / max) * 6;
        const tone = p.o.tone || "#f4f4f6";
        const ng = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.6);
        ng.addColorStop(0, hexA(tone, 0.85));
        ng.addColorStop(1, hexA(tone, 0));
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hexA(tone, 0.4 + p.depth * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(244,244,246,${0.45 + p.depth * 0.45})`;
        ctx.font = "500 10px ui-sans-serif, system-ui";
        ctx.fillText(p.o.name, p.x, p.y + r + 12);
        ctx.fillStyle = `rgba(244,244,246,${0.3 + p.depth * 0.3})`;
        ctx.font = "500 9px ui-monospace, monospace";
        ctx.fillText(`€${p.o.owes}`, p.x, p.y + r + 24);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, me, people]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, display: "block" }}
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
