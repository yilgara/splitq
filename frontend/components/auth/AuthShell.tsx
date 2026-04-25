"use client";
import { ReactNode } from "react";
import { SplitqLogo } from "../Icons";
import { BUNQ_STRIPE } from "./parts";

type Props = {
  children: ReactNode;
  footerTopRight?: ReactNode;
  caretHeight?: number;
};

export default function AuthShell({
  children,
  footerTopRight,
  caretHeight = 90,
}: Props) {
  const H = caretHeight;
  const tipTangent = H * 0.2;
  return (
    <div
      style={{
        width: "100%",
        minHeight: "100vh",
        position: "relative",
        overflow: "hidden",
        background: "#000",
        color: "var(--fg)",
        fontFamily: "var(--font-sans)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          position: "relative",
          zIndex: 2,
          padding: "28px 40px 0 40px",
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <SplitqLogo size={22} />
        <div style={{ flex: 1 }} />
        {footerTopRight}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 40px",
        }}
      >
        {children}
      </div>

      <div style={{ position: "relative", zIndex: 2 }}>
        <div
          style={{
            padding: "0 40px 90px 40px",
            display: "inline-flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <SplitqLogo size={28} />
          <div
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.24em",
              color: "#fff",
              textTransform: "uppercase",
              paddingLeft: 2,
            }}
          >
            MONEY, EFFORTLESSLY SHARED
          </div>
        </div>

        <div style={{ position: "relative", width: "100%", height: 0 }}>
          <svg
            width="200"
            height={H}
            viewBox={`0 0 200 ${H}`}
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              left: "calc(7.6923% - 100px)",
              bottom: 0,
              pointerEvents: "none",
              display: "block",
            }}
          >
            <path
              d={`M 0 ${H} L 100 ${H} L 100 0 L 98 2 C 92 ${tipTangent}, 76 ${H}, 0 ${H} Z`}
              fill={BUNQ_STRIPE[0]}
            />
            <path
              d={`M 100 ${H} L 200 ${H} C 124 ${H}, 108 ${tipTangent}, 102 2 L 100 0 L 100 ${H} Z`}
              fill={BUNQ_STRIPE[1]}
            />
          </svg>
        </div>

        <div style={{ position: "relative", width: "100%", height: 34 }}>
          <div style={{ position: "absolute", inset: 0, display: "flex" }}>
            {BUNQ_STRIPE.map((c, i) => (
              <div key={i} style={{ flex: 1, background: c }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
