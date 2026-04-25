"use client";
import { useState } from "react";
import { IconReceipt, IconSend } from "./Icons";

export type SplitCardData = {
  merchant: string;
  total: number;
  you: { pct: number; amount: number };
  other: { name: string; pct: number; amount: number };
};

export default function SplitCard({ data }: { data: SplitCardData }) {
  const [status, setStatus] = useState<"pending" | "sent">("pending");
  return (
    <div
      style={{
        width: 380,
        marginTop: 4,
        background: "rgba(255,255,255,0.05)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "none",
        borderRadius: 24,
        padding: 20,
        boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <IconReceipt s={14} />
        <div style={{ fontSize: 12, color: "var(--accent-a)" }}>
          {data.merchant} receipt
        </div>
        <div style={{ flex: 1 }} />
        <div
          style={{
            fontSize: 12,
            color: "var(--fg-mute)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          €{data.total.toFixed(2)}
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div
          style={{
            flex: data.you.pct,
            background: "rgba(244,244,246,0.08)",
            borderRadius: 18,
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: 12, color: "var(--accent-a)" }}>
            You · {data.you.pct}%
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 500,
              marginTop: 4,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            €{data.you.amount.toFixed(2)}
          </div>
        </div>
        <div
          style={{
            flex: data.other.pct,
            background: "rgba(255,255,255,0.05)",
            borderRadius: 18,
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: 12, color: "var(--fg-dim)" }}>
            {data.other.name} · {data.other.pct}%
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 500,
              marginTop: 4,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            €{data.other.amount.toFixed(2)}
          </div>
        </div>
      </div>

      {status === "pending" ? (
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn"
            style={{
              flex: 1,
              justifyContent: "center",
              background: "rgba(255,255,255,0.04)",
            }}
          >
            Edit
          </button>
          <button
            className="btn btn-primary"
            style={{ flex: 2, justifyContent: "center" }}
            onClick={() => setStatus("sent")}
          >
            <IconSend s={13} /> Request €{data.other.amount.toFixed(2)} from{" "}
            {data.other.name}
          </button>
        </div>
      ) : (
        <div
          style={{
            fontSize: 13,
            color: "var(--accent-a)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span className="pulse-dot" /> Request sent · {data.other.name} notified
        </div>
      )}
    </div>
  );
}
