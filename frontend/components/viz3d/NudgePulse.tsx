"use client";
import { useEffect, useRef } from "react";

/**
 * Concentric pulse rings shooting from a tilted disk in 3D — used to
 * visualise an outgoing nudge / incoming reminder. Pure SVG with CSS
 * 3D so it composites nicely over dark backgrounds.
 */
type Props = {
  size?: number;
  level?: 0 | 1 | 2 | 3 | 4 | 5;
  label?: string;
};

const TONES = [
  "#5fb8f5", // 0 — sky
  "#5fb8f5", // 1
  "#ff9a42", // 2
  "#ff9a42", // 3
  "#ff5470", // 4
  "#8b0a1f", // 5
];

export default function NudgePulse({
  size = 320,
  level = 2,
  label = "Reminder · L2",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const tone = TONES[Math.min(level, TONES.length - 1)];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
      const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
      el.style.transform = `rotateX(${52 + dy * 12}deg) rotateZ(${dx * 14}deg)`;
    };
    const onLeave = () => {
      el.style.transform = "rotateX(52deg) rotateZ(0deg)";
    };
    const parent = el.parentElement;
    parent?.addEventListener("mousemove", onMove);
    parent?.addEventListener("mouseleave", onLeave);
    return () => {
      parent?.removeEventListener("mousemove", onMove);
      parent?.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  // pulse durations get shorter as level rises (more urgent)
  const baseDur = Math.max(1.4, 3.6 - level * 0.45);

  return (
    <div
      style={{
        width: size,
        height: size,
        perspective: 900,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
      }}
    >
      <div
        ref={ref}
        style={{
          width: size,
          height: size,
          transformStyle: "preserve-3d",
          transform: "rotateX(52deg) rotateZ(0deg)",
          transition: "transform 220ms ease",
          position: "relative",
        }}
      >
        {/* base disk */}
        <div
          style={{
            position: "absolute",
            inset: size * 0.3,
            borderRadius: "50%",
            background: `radial-gradient(circle at 45% 35%, ${tone}, ${tone}55 50%, transparent 70%)`,
            boxShadow: `0 0 80px ${tone}66`,
          }}
        />
        {/* rings */}
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: size / 2,
              top: size / 2,
              width: 0,
              height: 0,
              borderRadius: "50%",
              border: `1.5px solid ${tone}`,
              animation: `np-ring-${level} ${baseDur}s linear infinite`,
              animationDelay: `${(i * baseDur) / 4}s`,
              opacity: 0,
            }}
          />
        ))}
      </div>

      <style>{`
        @keyframes np-ring-${level} {
          0%   { width: 0; height: 0; margin-left: 0; margin-top: 0; opacity: 0.85; border-width: 2.5px; }
          70%  { opacity: 0.25; }
          100% { width: ${size * 1.1}px; height: ${size * 1.1}px;
                 margin-left: ${-size * 0.55}px; margin-top: ${-size * 0.55}px;
                 opacity: 0; border-width: 0.5px; }
        }
      `}</style>

      <div
        style={{
          position: "absolute",
          bottom: 8,
          left: 0,
          right: 0,
          textAlign: "center",
          color: tone,
          fontSize: 12,
          fontWeight: 500,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          textShadow: `0 0 8px ${tone}66`,
        }}
      >
        {label}
      </div>
    </div>
  );
}
