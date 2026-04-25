"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

const MoneyOrb = dynamic(() => import("../../components/viz3d/MoneyOrb"), {
  ssr: false,
});
const DebtGalaxy = dynamic(() => import("../../components/viz3d/DebtGalaxy"), {
  ssr: false,
});
const FlowRiver = dynamic(() => import("../../components/viz3d/FlowRiver"), {
  ssr: false,
});
const BudgetTower = dynamic(
  () => import("../../components/viz3d/BudgetTower"),
  { ssr: false },
);
const NudgePulse = dynamic(() => import("../../components/viz3d/NudgePulse"), {
  ssr: false,
});

export default function DemoPage() {
  const [fill, setFill] = useState(0.6);
  const [level, setLevel] = useState<0 | 1 | 2 | 3 | 4 | 5>(2);
  const spent = Math.round(fill * 250);

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at 30% 0%, #0e0e16 0%, #060608 60%, #000 100%)",
        color: "var(--fg)",
        fontFamily: "ui-sans-serif, system-ui",
        padding: "32px 28px 80px",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          maxWidth: 1280,
          margin: "0 auto 24px",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "rgba(244,244,246,0.5)",
            }}
          >
            splitq · viz lab
          </div>
          <div style={{ fontSize: 28, fontWeight: 500, letterSpacing: "-0.02em" }}>
            3D demo stage
          </div>
        </div>
        <Link
          href="/"
          style={{
            fontSize: 12,
            color: "rgba(244,244,246,0.6)",
            textDecoration: "none",
          }}
        >
          ← back to dashboard
        </Link>
      </header>

      <Controls
        fill={fill}
        setFill={setFill}
        level={level}
        setLevel={setLevel}
      />

      <div
        style={{
          maxWidth: 1280,
          margin: "32px auto 0",
          display: "grid",
          gridTemplateColumns: "repeat(12, 1fr)",
          gap: 20,
        }}
      >
        <Card span={6} title="Money orb" sub="point-cloud sphere · pulses with budget %">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 12,
            }}
          >
            <MoneyOrb fill={fill} size={340} />
          </div>
        </Card>

        <Card span={6} title="Debt galaxy" sub="friends orbit you · radius scales with debt">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <DebtGalaxy size={400} me="Ig" />
          </div>
        </Card>

        <Card span={12} title="Flow river" sub="incoming vs outgoing particles in 3D">
          <div style={{ display: "flex", justifyContent: "center" }}>
            <FlowRiver width={Math.min(1080, 1080)} height={300} />
          </div>
        </Card>

        <Card
          span={6}
          title="Budget tower"
          sub="CSS-3D cylinder · tilts on hover · over=red"
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 8,
            }}
          >
            <BudgetTower spent={spent} budget={250} />
          </div>
        </Card>

        <Card
          span={6}
          title="Nudge pulse"
          sub="tilted disk · ring cadence speeds up with level"
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <NudgePulse level={level} label={`Reminder · L${level}`} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Controls({
  fill,
  setFill,
  level,
  setLevel,
}: {
  fill: number;
  setFill: (n: number) => void;
  level: 0 | 1 | 2 | 3 | 4 | 5;
  setLevel: (n: 0 | 1 | 2 | 3 | 4 | 5) => void;
}) {
  return (
    <div
      style={{
        maxWidth: 1280,
        margin: "0 auto",
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        padding: "14px 18px",
        borderRadius: 16,
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 220 }}>
        <span style={{ fontSize: 11, color: "rgba(244,244,246,0.5)", letterSpacing: "0.1em", textTransform: "uppercase" }}>
          budget fill — {Math.round(fill * 100)}%
        </span>
        <input
          type="range"
          min={0}
          max={140}
          value={Math.round(fill * 100)}
          onChange={(e) => setFill(Number(e.target.value) / 100)}
        />
      </label>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: 11, color: "rgba(244,244,246,0.5)", letterSpacing: "0.1em", textTransform: "uppercase" }}>
          nudge level
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => setLevel(n as 0 | 1 | 2 | 3 | 4 | 5)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                border: `1px solid ${level === n ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.1)"}`,
                background: level === n ? "rgba(255,255,255,0.1)" : "transparent",
                color: "var(--fg)",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({
  title,
  sub,
  span,
  children,
}: {
  title: string;
  sub: string;
  span: number;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        gridColumn: `span ${span}`,
        background: "linear-gradient(180deg, #0c0c0f, #08080a)",
        borderRadius: 24,
        border: "1px solid rgba(255,255,255,0.05)",
        padding: 20,
        boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
      }}
    >
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>{title}</div>
        <div
          style={{
            fontSize: 11,
            color: "rgba(244,244,246,0.5)",
            letterSpacing: "0.06em",
            marginTop: 3,
          }}
        >
          {sub}
        </div>
      </div>
      {children}
    </div>
  );
}
