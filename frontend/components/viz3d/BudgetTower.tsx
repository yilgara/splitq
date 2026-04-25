"use client";
import { useEffect, useRef, useState } from "react";

/**
 * CSS-3D cylinder that fills as you spend. Tilts on mouse parallax.
 * Color shifts white → warn → red as fill crosses 0.8 / 1.0.
 */
type Props = {
  spent?: number;
  budget?: number;
  height?: number;
  radius?: number;
};

export default function BudgetTower({
  spent = 165,
  budget = 250,
  height = 320,
  radius = 80,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: -18, y: 24 });
  const pct = budget > 0 ? Math.min(spent / budget, 1.4) : 0;
  const fillH = Math.min(pct, 1) * height;
  const overspill = Math.max(0, pct - 1) * height;
  const tone =
    pct >= 1 ? "#ff5470" : pct >= 0.8 ? "#ff9a42" : "#f4f4f6";

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
      const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
      setTilt({ x: -18 + dy * 14, y: 24 + dx * 24 });
    };
    const onLeave = () => setTilt({ x: -18, y: 24 });
    el.addEventListener("mousemove", onMove);
    el.addEventListener("mouseleave", onLeave);
    return () => {
      el.removeEventListener("mousemove", onMove);
      el.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  // build cylinder side as 24 slats
  const slats = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div
      ref={wrap}
      style={{
        width: radius * 2 + 60,
        height: height + 80,
        perspective: 1200,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "relative",
          width: radius * 2,
          height,
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: "transform 220ms ease",
        }}
      >
        {/* outer cylinder slats */}
        {slats.map((i) => {
          const ang = (i / slats.length) * 360;
          return (
            <div
              key={`slat-${i}`}
              style={{
                position: "absolute",
                inset: 0,
                width: (Math.PI * 2 * radius) / slats.length + 1,
                left: radius - ((Math.PI * 2 * radius) / slats.length) / 2,
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0.04))",
                border: "1px solid rgba(255,255,255,0.06)",
                transformOrigin: "center center",
                transform: `rotateY(${ang}deg) translateZ(${radius}px)`,
              }}
            />
          );
        })}

        {/* inner fill */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: fillH,
            transformStyle: "preserve-3d",
          }}
        >
          {slats.map((i) => {
            const ang = (i / slats.length) * 360;
            return (
              <div
                key={`fill-${i}`}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: (Math.PI * 2 * (radius - 6)) / slats.length + 1,
                  left:
                    radius -
                    ((Math.PI * 2 * (radius - 6)) / slats.length) / 2,
                  background: `linear-gradient(180deg, ${tone} 0%, ${tone}cc 60%, ${tone}55 100%)`,
                  boxShadow: `0 0 24px ${tone}88`,
                  transformOrigin: "center center",
                  transform: `rotateY(${ang}deg) translateZ(${radius - 6}px)`,
                }}
              />
            );
          })}
        </div>

        {/* overspill ring on top */}
        {overspill > 0 && (
          <div
            style={{
              position: "absolute",
              left: -8,
              right: -8,
              top: -overspill,
              height: overspill,
              borderRadius: "50% / 30%",
              background: `radial-gradient(closest-side, ${tone}, transparent 70%)`,
              opacity: 0.7,
              filter: "blur(2px)",
            }}
          />
        )}

        {/* top cap */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: radius * 2,
            height: radius * 2,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 45% 35%, rgba(255,255,255,0.22), rgba(255,255,255,0.04) 60%, rgba(0,0,0,0.6))",
            transform: `rotateX(90deg) translateZ(${height}px)`,
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        />

        {/* bottom cap */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: radius * 2,
            height: radius * 2,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0.04), rgba(0,0,0,0.7))",
            transform: `rotateX(90deg) translateZ(0)`,
          }}
        />

        {/* fill cap on top of fluid */}
        <div
          style={{
            position: "absolute",
            left: 6,
            top: 6,
            width: (radius - 6) * 2,
            height: (radius - 6) * 2,
            borderRadius: "50%",
            background: `radial-gradient(ellipse at 45% 35%, ${tone}, ${tone}66 60%, ${tone}11)`,
            boxShadow: `0 0 30px ${tone}55`,
            transform: `rotateX(90deg) translateZ(${fillH}px)`,
            opacity: 0.85,
          }}
        />
      </div>

      <div
        style={{
          position: "absolute",
          bottom: 0,
          textAlign: "center",
          color: "var(--fg)",
          fontFamily: "ui-sans-serif",
        }}
      >
        <div
          style={{
            fontSize: 28,
            fontWeight: 500,
            color: tone,
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "-0.02em",
          }}
        >
          €{spent.toFixed(0)}
        </div>
        <div style={{ fontSize: 11, color: "rgba(244,244,246,0.5)" }}>
          of €{budget.toFixed(0)} · {Math.round(pct * 100)}%
        </div>
      </div>
    </div>
  );
}
