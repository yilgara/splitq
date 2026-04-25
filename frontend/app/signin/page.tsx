"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthShell from "../../components/auth/AuthShell";
import { Field, BigButton, SocialRow } from "../../components/auth/parts";
import { signin } from "../../lib/auth";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("you@splitq.app");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signin(email, pw);
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "sign in failed");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      caretHeight={76}
      footerTopRight={
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.55)" }}>
          New here?{" "}
          <Link
            href="/signup"
            style={{
              color: "var(--fg)",
              fontWeight: 500,
              borderBottom: "1px solid rgba(244,244,246,0.4)",
              textDecoration: "none",
            }}
          >
            Create an account
          </Link>
        </div>
      }
    >
      <div style={{ width: 420, maxWidth: "100%" }}>
        <div style={{ marginBottom: 30 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "rgba(244,244,246,0.8)",
              marginBottom: 12,
            }}
          >
            WELCOME BACK
          </div>
          <h1
            style={{
              fontSize: 36,
              fontWeight: 500,
              margin: 0,
              color: "var(--fg)",
              letterSpacing: "-0.02em",
              lineHeight: 1.1,
            }}
          >
            Sign in to your money.
          </h1>
          <p
            style={{
              margin: "12px 0 0",
              fontSize: 14,
              color: "rgba(255,255,255,0.55)",
              letterSpacing: "-0.005em",
              lineHeight: 1.5,
            }}
          >
            Pick up where you left off — the agent, your splits, and the crew
            are waiting.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            autoFocus
            onEnter={submit}
          />
          <Field
            label="Password"
            type={show ? "text" : "password"}
            value={pw}
            onChange={setPw}
            onEnter={submit}
            right={
              <button
                onClick={() => setShow((s) => !s)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "rgba(255,255,255,0.55)",
                  fontFamily: "var(--font-sans)",
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: "0.02em",
                }}
              >
                {show ? "hide" : "show"}
              </button>
            }
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 2,
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
                fontSize: 13,
                color: "rgba(255,255,255,0.6)",
              }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 4,
                  background: "rgba(246,243,235,0.18)",
                  border: "1px solid rgba(246,243,235,0.55)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="#F6F3EB"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="2 7 6 11 12 3" />
                </svg>
              </span>
              Keep me signed in
            </label>
          </div>

          {error && (
            <div
              style={{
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

          <div style={{ marginTop: 8 }}>
            <BigButton variant="bunq" disabled={busy} onClick={submit}>
              {busy ? "Signing in…" : "Sign in →"}
            </BigButton>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              margin: "14px 0 4px",
            }}
          >
            <div
              style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.08)" }}
            />
            <div
              style={{
                fontSize: 11,
                letterSpacing: "0.18em",
                color: "rgba(255,255,255,0.35)",
              }}
            >
              OR CONTINUE WITH
            </div>
            <div
              style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.08)" }}
            />
          </div>

          <SocialRow />
        </div>
      </div>
    </AuthShell>
  );
}
