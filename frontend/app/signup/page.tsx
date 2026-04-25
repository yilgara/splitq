"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthShell from "../../components/auth/AuthShell";
import { Field, BigButton, SocialRow } from "../../components/auth/parts";
import { signup } from "../../lib/auth";
import { bunqConnect, bunqConnectSandbox } from "../../lib/api";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("alex@splitq.app");
  const [pw, setPw] = useState("");
  const [bunqKey, setBunqKey] = useState("");
  const [agree, setAgree] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy || !agree) return;
    setError(null);
    setBusy(true);
    try {
      await signup(email, pw);
      try {
        if (bunqKey.trim()) await bunqConnect(bunqKey.trim());
        else await bunqConnectSandbox();
      } catch (e) {
        console.warn("bunq connect failed, continuing to dashboard", e);
      }
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "sign up failed");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      caretHeight={76}
      footerTopRight={
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.55)" }}>
          Already a member?{" "}
          <Link
            href="/signin"
            style={{
              color: "var(--fg)",
              fontWeight: 500,
              borderBottom: "1px solid rgba(244,244,246,0.4)",
              textDecoration: "none",
            }}
          >
            Sign in
          </Link>
        </div>
      }
    >
      <div style={{ width: 440, maxWidth: "100%" }}>
        <div style={{ marginBottom: 26 }}>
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
            Create your Splitq.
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
            Email, password, and a bunq key if you have one — otherwise we hand
            you a €500 sandbox to play with.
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
            type="password"
            value={pw}
            onChange={setPw}
            onEnter={submit}
          />
          <Field
            label="Bunq API key (optional)"
            type="text"
            value={bunqKey}
            onChange={setBunqKey}
            onEnter={submit}
          />
          <div
            style={{
              fontSize: 12,
              color: "rgba(255,255,255,0.5)",
              lineHeight: 1.5,
              marginTop: -4,
            }}
          >
            Leave blank and we'll spin up a sandbox account with €500 to start —
            your net is calculated on that.
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              cursor: "pointer",
              fontSize: 13,
              color: "rgba(255,255,255,0.6)",
              marginTop: 4,
              lineHeight: 1.5,
            }}
            onClick={() => setAgree((a) => !a)}
          >
            <span
              style={{
                flexShrink: 0,
                marginTop: 2,
                width: 16,
                height: 16,
                borderRadius: 4,
                background: agree
                  ? "rgba(246,243,235,0.18)"
                  : "rgba(255,255,255,0.04)",
                border: `1px solid ${agree ? "rgba(246,243,235,0.55)" : "rgba(255,255,255,0.18)"}`,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {agree && (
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
              )}
            </span>
            <span>
              I agree to the{" "}
              <span
                style={{
                  color: "var(--fg)",
                  borderBottom: "1px dashed rgba(255,255,255,0.3)",
                }}
              >
                Terms
              </span>{" "}
              and{" "}
              <span
                style={{
                  color: "var(--fg)",
                  borderBottom: "1px dashed rgba(255,255,255,0.3)",
                }}
              >
                Privacy Policy
              </span>
              .
            </span>
          </label>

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
            <BigButton
              variant="bunq"
              disabled={!agree || busy}
              onClick={submit}
            >
              {busy ? "Creating…" : "Create account →"}
            </BigButton>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              margin: "10px 0 4px",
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
              OR SIGN UP WITH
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
