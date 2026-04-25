"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthGate from "../../components/auth/AuthGate";
import { SplitqLogo } from "../../components/Icons";
import {
  bunqConnect,
  bunqConnectSandbox,
  bunqDisconnect,
  bunqStatus,
  bunqTopup,
  getGoalStatus,
  setGoal,
  type BunqStatus,
  type GoalStatus,
} from "../../lib/api";
import {
  deleteAccount,
  getUser,
  signout,
  updateProfile,
  type User,
} from "../../lib/auth";

export default function Page() {
  return (
    <AuthGate>
      <Settings />
    </AuthGate>
  );
}

function Settings() {
  const router = useRouter();
  const [me, setMe] = useState<User | null>(null);
  const [status, setStatus] = useState<BunqStatus | null>(null);
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [topupAmt, setTopupAmt] = useState("1000");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const [goal, setGoalState] = useState<GoalStatus | null>(null);
  const [goalBudget, setGoalBudget] = useState("");
  const [goalCats, setGoalCats] = useState<string[]>([]);
  const [goalSavedFlash, setGoalSavedFlash] = useState(false);

  useEffect(() => {
    const u = getUser();
    setMe(u);
    setName(u?.display_name || "");
    setEmail(u?.email || "");
    bunqStatus().then(setStatus).catch(() => {});
    getGoalStatus()
      .then((g) => {
        setGoalState(g);
        setGoalBudget(g.budget != null ? String(g.budget) : "");
        setGoalCats(g.categories);
      })
      .catch(() => {});
  }, []);

  const refresh = () => bunqStatus().then(setStatus).catch(() => {});

  async function handleDeleteAccount() {
    const confirmed = window.confirm(
      "Permanently delete your account?\n\nThis erases your friends, splits, debts, notifications, chat history and budget. This cannot be undone.",
    );
    if (!confirmed) return;
    setBusy("delete");
    try {
      await deleteAccount();
      router.push("/signin");
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : "delete failed");
      setBusy(null);
    }
  }

  async function handleSignout() {
    setBusy("signout");
    try {
      await signout();
    } finally {
      router.push("/signin");
    }
  }

  async function saveProfile() {
    if (!me) return;
    if (name === me.display_name && email === me.email) return;
    setBusy("profile");
    setProfileError(null);
    try {
      const u = await updateProfile({ display_name: name, email });
      setMe(u);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1600);
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : "save failed");
    } finally {
      setBusy(null);
    }
  }

  async function run(label: string, fn: () => Promise<BunqStatus>) {
    setBusy(label);
    setError(null);
    try {
      const s = await fn();
      setStatus(s);
      setApiKey("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed");
    } finally {
      setBusy(null);
    }
  }

  const profileDirty =
    me != null && (name !== me.display_name || email !== me.email);

  async function removeGoal() {
    setBusy("goal-remove");
    try {
      const g = await setGoal({
        monthly_social_budget: null,
        social_categories: [],
      });
      setGoalState(g);
      setGoalBudget("");
      setGoalCats([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "remove failed");
    } finally {
      setBusy(null);
    }
  }

  async function saveGoal() {
    setBusy("goal");
    try {
      const n = parseFloat(goalBudget);
      const g = await setGoal({
        monthly_social_budget: isFinite(n) && n > 0 ? n : null,
        social_categories: goalCats,
      });
      setGoalState(g);
      setGoalSavedFlash(true);
      setTimeout(() => setGoalSavedFlash(false), 1600);
    } catch (e) {
      setError(e instanceof Error ? e.message : "save failed");
    } finally {
      setBusy(null);
    }
  }

  const ALL_CATS = [
    "food",
    "drinks",
    "fun",
    "shopping",
    "transport",
    "groceries",
    "rent",
    "other",
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#000",
        color: "var(--fg)",
        fontFamily: "var(--font-sans)",
      }}
    >
      <header
        style={{
          padding: "24px 32px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          maxWidth: 720,
          margin: "0 auto",
        }}
      >
        <Link href="/" style={{ textDecoration: "none" }}>
          <SplitqLogo size={17} />
        </Link>
        <span
          style={{
            color: "var(--fg-mute)",
            fontSize: 13,
            letterSpacing: "-0.01em",
          }}
        >
          / settings
        </span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Link href="/" className="btn" style={{ textDecoration: "none" }}>
            Home
          </Link>
        </div>
      </header>

      <main
        style={{
          maxWidth: 640,
          margin: "8px auto 64px",
          padding: "0 32px",
          display: "flex",
          flexDirection: "column",
          gap: 32,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 34,
              fontWeight: 500,
              letterSpacing: "-0.02em",
              margin: 0,
              fontFamily: "var(--font-sans)",
            }}
          >
            Settings
          </h1>
          <p
            style={{
              margin: "8px 0 0",
              fontSize: 14,
              color: "var(--fg-dim)",
              lineHeight: 1.5,
            }}
          >
            Manage your profile and the bunq sandbox account behind your splits.
          </p>
        </div>

        {/* PROFILE */}
        <Section title="Profile" subtitle="Your name and email on Splitq">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field
              label="Display name"
              value={name}
              onChange={setName}
              placeholder="Your name"
            />
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="you@example.com"
            />
            {profileError && <ErrorBox>{profileError}</ErrorBox>}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginTop: 4,
              }}
            >
              <button
                className="btn btn-primary"
                onClick={saveProfile}
                disabled={!profileDirty || busy !== null}
                style={{ padding: "10px 18px" }}
              >
                {busy === "profile" ? "Saving…" : "Save changes"}
              </button>
              {savedFlash && (
                <span style={{ fontSize: 12, color: "var(--accent-a)" }}>
                  Saved ✓
                </span>
              )}
              <div style={{ flex: 1 }} />
              <button
                className="btn"
                onClick={handleSignout}
                disabled={busy !== null}
                style={{ color: "var(--warn)" }}
              >
                {busy === "signout" ? "…" : "Sign out"}
              </button>
            </div>
          </div>
        </Section>

        {/* GOALS */}
        <Section
          title="Social-spending goal"
          subtitle="Set a monthly cap for hangouts. Splitq will warn you in Notifications when you cross 80% / 100%."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field
              label="Monthly social budget (€)"
              value={goalBudget}
              onChange={setGoalBudget}
              placeholder="e.g. 200"
              mono
            />
            <div>
              <div
                style={{
                  fontSize: 11,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "var(--fg-mute)",
                  marginBottom: 8,
                }}
              >
                Categories that count
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {ALL_CATS.map((c) => {
                  const on = goalCats.includes(c);
                  return (
                    <button
                      key={c}
                      onClick={() =>
                        setGoalCats((prev) =>
                          on ? prev.filter((x) => x !== c) : [...prev, c],
                        )
                      }
                      style={{
                        padding: "6px 12px",
                        borderRadius: 999,
                        border: `1px solid ${on ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.1)"}`,
                        background: on
                          ? "rgba(255,255,255,0.1)"
                          : "rgba(255,255,255,0.03)",
                        color: on ? "var(--fg)" : "var(--fg-dim)",
                        fontSize: 12,
                        cursor: "pointer",
                        textTransform: "capitalize",
                      }}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <button
                className="btn btn-primary"
                onClick={saveGoal}
                disabled={busy !== null}
                style={{ padding: "10px 18px" }}
              >
                {busy === "goal" ? "Saving…" : "Save goal"}
              </button>
              <button
                className="btn"
                onClick={removeGoal}
                disabled={busy !== null || (goal?.budget == null && goalCats.length === 0)}
                style={{ padding: "10px 18px" }}
              >
                {busy === "goal-remove" ? "Removing…" : "Remove goal"}
              </button>
              {goalSavedFlash && (
                <span style={{ fontSize: 12, color: "var(--accent-a)" }}>
                  Saved ✓
                </span>
              )}
            </div>
          </div>
        </Section>

        {/* BUNQ */}
        <Section
          title="Bunq sandbox"
          subtitle={
            status?.connected
              ? "Wired to a bunq sandbox account."
              : "Connect a bunq account to track real balance."
          }
        >
          {status?.connected ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Stat label="Status" value="Connected" accent />
              <Stat label="IBAN" value={status.iban || "—"} mono />
              <Stat
                label="Balance"
                value={
                  status.balance != null && status.currency
                    ? `${status.balance.toFixed(2)} ${status.currency}`
                    : "—"
                }
                strong
              />

              <div
                style={{
                  marginTop: 8,
                  padding: 14,
                  borderRadius: 12,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "var(--fg-mute)",
                    marginBottom: 10,
                  }}
                >
                  Top up via Sugar Daddy
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 10,
                      padding: "0 12px",
                      flex: "0 0 130px",
                    }}
                  >
                    <span style={{ color: "var(--fg-mute)", marginRight: 4 }}>€</span>
                    <input
                      value={topupAmt}
                      onChange={(e) => setTopupAmt(e.target.value)}
                      inputMode="decimal"
                      style={{
                        width: "100%",
                        background: "transparent",
                        border: 0,
                        outline: "none",
                        padding: "10px 0",
                        color: "var(--fg)",
                        fontFamily: "var(--font-mono)",
                        fontSize: 13,
                      }}
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      const n = parseFloat(topupAmt);
                      if (!isFinite(n) || n <= 0) return;
                      run("topup", () => bunqTopup(n));
                    }}
                    disabled={busy !== null}
                    style={{ padding: "10px 16px" }}
                  >
                    {busy === "topup" ? "…" : "Top up"}
                  </button>
                </div>
                <p
                  style={{
                    margin: "10px 0 0",
                    fontSize: 11,
                    color: "var(--fg-mute)",
                    lineHeight: 1.5,
                  }}
                >
                  Sugar Daddy is bunq's sandbox funding bot. It auto-accepts any
                  request and credits the amount instantly.
                </p>
              </div>

              <div
                style={{
                  marginTop: 8,
                  padding: 14,
                  borderRadius: 12,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "var(--fg-mute)",
                    marginBottom: 10,
                  }}
                >
                  Replace API key
                </div>
                <Field
                  label="New bunq API key"
                  value={apiKey}
                  onChange={setApiKey}
                  placeholder="paste a different key"
                  mono
                />
                <button
                  className="btn"
                  onClick={() => run("paste", () => bunqConnect(apiKey.trim()))}
                  disabled={busy !== null || !apiKey.trim()}
                  style={{ marginTop: 10 }}
                >
                  {busy === "paste" ? "Switching…" : "Switch to this key"}
                </button>
                <p
                  style={{
                    margin: "10px 0 0",
                    fontSize: 11,
                    color: "var(--fg-mute)",
                    lineHeight: 1.5,
                  }}
                >
                  Replaces the active context. Useful for swapping between sandbox
                  users or moving from sandbox to production.
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 4,
                }}
              >
                <button className="btn" onClick={refresh} disabled={busy !== null}>
                  Refresh
                </button>
                <div style={{ flex: 1 }} />
                <button
                  className="btn"
                  onClick={() => run("disc", bunqDisconnect)}
                  disabled={busy !== null}
                  style={{ color: "var(--warn)" }}
                >
                  {busy === "disc" ? "…" : "Disconnect"}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--fg-dim)",
                  margin: 0,
                  lineHeight: 1.55,
                }}
              >
                Spin up a fresh disposable test user with €500 starting balance,
                or paste an existing bunq API key.
              </p>
              <button
                className="btn btn-primary"
                onClick={() => run("mint", bunqConnectSandbox)}
                disabled={busy !== null}
                style={{
                  alignSelf: "flex-start",
                  padding: "12px 18px",
                  fontSize: 13,
                }}
              >
                {busy === "mint" ? "Minting…" : "Mint sandbox user & connect"}
              </button>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  margin: "4px 0",
                }}
              >
                <div
                  style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(255,255,255,0.06)",
                  }}
                />
                <span
                  style={{
                    fontSize: 11,
                    letterSpacing: "0.14em",
                    color: "var(--fg-mute)",
                  }}
                >
                  OR
                </span>
                <div
                  style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(255,255,255,0.06)",
                  }}
                />
              </div>
              <Field
                label="Bunq API key"
                value={apiKey}
                onChange={setApiKey}
                placeholder="paste your key"
                mono
              />
              <button
                className="btn"
                onClick={() => run("paste", () => bunqConnect(apiKey.trim()))}
                disabled={busy !== null || !apiKey.trim()}
                style={{ alignSelf: "flex-start" }}
              >
                {busy === "paste" ? "Connecting…" : "Connect with key"}
              </button>
            </div>
          )}
          {error && <ErrorBox>{error}</ErrorBox>}
        </Section>

        {/* DANGER ZONE */}
        <Section
          title="Danger zone"
          subtitle="Permanently delete your account and all associated data."
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <button
              onClick={handleDeleteAccount}
              disabled={busy !== null}
              style={{
                padding: "10px 18px",
                borderRadius: 12,
                border: "1px solid rgba(255,84,112,0.4)",
                background: "rgba(255,84,112,0.08)",
                color: "#ff5470",
                fontSize: 13,
                fontWeight: 500,
                cursor: busy !== null ? "default" : "pointer",
                opacity: busy !== null ? 0.6 : 1,
              }}
            >
              {busy === "delete" ? "Deleting…" : "Delete account"}
            </button>
            <span style={{ fontSize: 12, color: "var(--fg-mute)" }}>
              No undo. Friends, splits, chat, and budget all go.
            </span>
          </div>
        </Section>
      </main>
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 24,
      }}
    >
      <div style={{ marginBottom: 18 }}>
        <h2
          style={{
            margin: 0,
            fontSize: 16,
            fontWeight: 500,
            letterSpacing: "-0.01em",
          }}
        >
          {title}
        </h2>
        {subtitle && (
          <p
            style={{
              margin: "4px 0 0",
              fontSize: 12,
              color: "var(--fg-mute)",
              lineHeight: 1.5,
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  mono,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  mono?: boolean;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span
        style={{
          fontSize: 11,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "var(--fg-mute)",
        }}
      >
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 12,
          padding: "12px 14px",
          color: "var(--fg)",
          fontFamily: mono ? "var(--font-mono)" : "var(--font-sans)",
          fontSize: 14,
          outline: "none",
          transition: "border-color 0.15s",
        }}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = "rgba(244,244,246,0.3)";
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)";
        }}
      />
    </label>
  );
}

function Stat({
  label,
  value,
  mono,
  accent,
  strong,
}: {
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
  strong?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 12,
      }}
    >
      <span
        style={{
          fontSize: 12,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: "var(--fg-mute)",
        }}
      >
        {label}
      </span>
      <span
        style={{
          color: accent ? "var(--accent-a)" : "var(--fg)",
          fontFamily: mono ? "var(--font-mono)" : "var(--font-sans)",
          fontSize: strong ? 18 : mono ? 13 : 14,
          fontWeight: strong ? 500 : 400,
          fontVariantNumeric: "tabular-nums",
          textAlign: "right",
          wordBreak: "break-all",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 12,
        color: "#ff8888",
        background: "rgba(255,80,80,0.08)",
        border: "1px solid rgba(255,80,80,0.25)",
        borderRadius: 10,
        padding: "10px 12px",
      }}
    >
      {children}
    </div>
  );
}
