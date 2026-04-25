"use client";
import { useEffect, useState } from "react";
import { listFriends, type Friend } from "../lib/api";
import { API_BASE, getToken } from "../lib/auth";

export default function RequestModal({
  onClose,
  onCreated,
  kind = "request",
}: {
  onClose: () => void;
  onCreated?: () => void;
  kind?: "request" | "send";
}) {
  const isSend = kind === "send";
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("");
  const [location, setLocation] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const CATS = ["food", "drinks", "fun", "shopping", "transport", "rent", "groceries", "other"];

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("geolocation not supported");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setError(err.message || "could not get location");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  useEffect(() => {
    listFriends().then(setFriends).catch(() => {});
  }, []);

  const toggle = (id: string) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const amt = parseFloat(amount);
  const valid =
    !!title.trim() && selected.size > 0 && !isNaN(amt) && amt > 0;
  const total = valid ? amt * selected.size : 0;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = {
        title: title.trim(),
        total_amount: total,
        currency: "EUR",
        kind,
        category: category || null,
        location: location.trim() || null,
        lat: coords?.lat ?? null,
        lon: coords?.lon ?? null,
        shares: Array.from(selected).map((fid) => ({
          friend_id: fid,
          amount: amt,
        })),
      };
      const token = getToken();
      const res = await fetch(`${API_BASE}/api/splits`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `failed (${res.status})`);
      onCreated?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed");
      setBusy(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 460,
          maxWidth: "92%",
          maxHeight: "85vh",
          overflowY: "auto",
          background: "#0c0c0c",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 20,
          padding: 28,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 500, marginBottom: 6 }}>
          {isSend ? "Send money" : "New request"}
        </div>
        <div
          style={{
            fontSize: 13,
            color: "rgba(255,255,255,0.5)",
            marginBottom: 20,
          }}
        >
          {isSend
            ? "Pick one or more friends. Each receives the same amount."
            : "Pick one or more friends. Each pays the same amount."}
        </div>

        <Label>What&apos;s this for</Label>
        <Text
          value={title}
          onChange={setTitle}
          placeholder="Dinner at Oliviero"
          autoFocus
        />

        <div style={{ height: 14 }} />

        <Label>Amount per person (€)</Label>
        <Text
          value={amount}
          onChange={setAmount}
          placeholder="15.00"
          type="number"
        />

        <div style={{ height: 14 }} />

        <Label>Category</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {CATS.map((c) => {
            const on = category === c;
            return (
              <button
                key={c}
                onClick={() => setCategory(on ? "" : c)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${on ? "#F6F3EB" : "rgba(255,255,255,0.12)"}`,
                  background: on ? "rgba(246,243,235,0.12)" : "transparent",
                  color: "var(--fg)",
                  fontSize: 12,
                  cursor: "pointer",
                  fontFamily: "var(--font-sans)",
                  textTransform: "capitalize",
                }}
              >
                {c}
              </button>
            );
          })}
        </div>

        <div style={{ height: 14 }} />

        <Label>Location</Label>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <Text
              value={location}
              onChange={setLocation}
              placeholder="Oliviero, Amsterdam"
            />
          </div>
          <button
            onClick={useMyLocation}
            disabled={locating}
            style={{
              padding: "0 14px",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.12)",
              background: coords ? "rgba(246,243,235,0.12)" : "transparent",
              color: "var(--fg)",
              fontSize: 12,
              cursor: locating ? "wait" : "pointer",
              fontFamily: "var(--font-sans)",
              whiteSpace: "nowrap",
            }}
          >
            {locating ? "…" : coords ? "✓ pinned" : "Use GPS"}
          </button>
        </div>

        <div style={{ height: 18 }} />

        <Label>Split with</Label>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            maxHeight: 220,
            overflowY: "auto",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 12,
            padding: 6,
          }}
        >
          {friends.length === 0 && (
            <div
              style={{
                fontSize: 12,
                color: "var(--fg-mute)",
                padding: "10px 12px",
              }}
            >
              No friends yet — search someone up top first.
            </div>
          )}
          {friends.map((f) => {
            const on = selected.has(f.id);
            return (
              <button
                key={f.id}
                onClick={() => toggle(f.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 10px",
                  borderRadius: 10,
                  background: on
                    ? "rgba(246,243,235,0.10)"
                    : "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--fg)",
                  fontFamily: "var(--font-sans)",
                  textAlign: "left",
                }}
              >
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    background: on
                      ? "#F6F3EB"
                      : "rgba(255,255,255,0.04)",
                    border: `1px solid ${on ? "#F6F3EB" : "rgba(255,255,255,0.2)"}`,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {on && (
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 14 14"
                      fill="none"
                      stroke="#0a0e0c"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="2 7 6 11 12 3" />
                    </svg>
                  )}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13 }}>{f.name}</div>
                  {f.email && (
                    <div style={{ fontSize: 11, color: "var(--fg-mute)" }}>
                      {f.email}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {valid && (
          <div
            style={{
              marginTop: 16,
              padding: "12px 14px",
              borderRadius: 12,
              background: "rgba(255,255,255,0.04)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              fontSize: 13,
            }}
          >
            <span style={{ color: "var(--fg-dim)" }}>
              {selected.size} {selected.size === 1 ? "person" : "people"} × €
              {amt.toFixed(2)}
            </span>
            <span
              style={{
                fontSize: 16,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              €{total.toFixed(2)}
            </span>
          </div>
        )}

        {error && (
          <div
            style={{
              marginTop: 14,
              fontSize: 13,
              color: "#ff8888",
              background: "rgba(255,80,80,0.08)",
              border: "1px solid rgba(255,80,80,0.25)",
              borderRadius: 10,
              padding: "10px 12px",
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: "12px",
              borderRadius: 999,
              background: "rgba(255,255,255,0.06)",
              border: "none",
              color: "var(--fg)",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
              fontFamily: "var(--font-sans)",
            }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!valid || busy}
            style={{
              flex: 1,
              padding: "12px",
              borderRadius: 999,
              background: !valid || busy ? "rgba(246,243,235,0.4)" : "#F6F3EB",
              border: "none",
              color: "#0a0e0c",
              fontSize: 14,
              fontWeight: 500,
              cursor: !valid || busy ? "not-allowed" : "pointer",
              fontFamily: "var(--font-sans)",
            }}
          >
            {busy ? "Working…" : isSend ? "Send money" : "Send request"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 500,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        color: "rgba(255,255,255,0.52)",
        marginBottom: 6,
      }}
    >
      {children}
    </div>
  );
}

function Text({
  value,
  onChange,
  placeholder,
  type = "text",
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoFocus?: boolean;
}) {
  return (
    <input
      autoFocus={autoFocus}
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: "100%",
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 10,
        padding: "11px 12px",
        fontFamily: "var(--font-sans)",
        fontSize: 14,
        color: "var(--fg)",
        outline: "none",
      }}
    />
  );
}
