"use client";
import { useEffect, useRef, useState } from "react";
import { IconSearch } from "./Icons";
import { createFriend, searchUsers, type UserHit } from "../lib/api";

export default function HeaderSearch({ onAdded }: { onAdded: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<UserHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) {
        setHits([]);
        return;
      }
      setLoading(true);
      try {
        setHits(await searchUsers(q));
      } catch {
        setHits([]);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  async function add(u: UserHit) {
    if (busyId) return;
    setBusyId(u.id);
    try {
      await createFriend({ name: u.display_name, email: u.email });
      setHits((prev) =>
        prev.map((h) => (h.id === u.id ? { ...h, is_friend: true } : h)),
      );
      onAdded();
    } catch {
      // silent
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "rgba(255,255,255,0.04)",
          padding: "7px 14px",
          borderRadius: 999,
          color: "var(--fg-mute)",
        }}
      >
        <IconSearch s={14} />
        <input
          className="input"
          placeholder="Search people by name…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          style={{ width: 220, fontSize: 13 }}
        />
      </div>

      {open && q.trim().length >= 2 && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            width: 320,
            background: "#0c0c0c",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 14,
            padding: 6,
            zIndex: 50,
            boxShadow: "0 20px 50px rgba(0,0,0,0.55)",
          }}
        >
          {loading && (
            <div
              style={{
                padding: "12px 14px",
                fontSize: 12,
                color: "var(--fg-mute)",
              }}
            >
              Searching…
            </div>
          )}
          {!loading && hits.length === 0 && (
            <div
              style={{
                padding: "12px 14px",
                fontSize: 12,
                color: "var(--fg-mute)",
              }}
            >
              No one found matching &ldquo;{q}&rdquo;
            </div>
          )}
          {!loading &&
            hits.map((u) => (
              <div
                key={u.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 10px",
                  borderRadius: 10,
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 600,
                    color: "var(--fg)",
                    flexShrink: 0,
                  }}
                >
                  {u.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: "var(--fg)" }}>
                    {u.display_name}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--fg-mute)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {u.email}
                  </div>
                </div>
                {u.is_friend ? (
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--fg-mute)",
                      padding: "5px 10px",
                    }}
                  >
                    Added
                  </div>
                ) : (
                  <button
                    onClick={() => add(u)}
                    disabled={busyId === u.id}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 999,
                      border: "none",
                      background: "#F6F3EB",
                      color: "#0a0e0c",
                      fontFamily: "var(--font-sans)",
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    {busyId === u.id ? "…" : "Add"}
                  </button>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
