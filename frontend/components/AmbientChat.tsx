"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AmbientBG } from "./AmbientBG";
import VoiceOverlay from "./VoiceOverlay";
import RequestModal from "./RequestModal";
import Composer, { type Attachment } from "./Composer";
import {
  BotAvatar,
  IconHistory,
  IconSend,
  IconSettings,
  SplitqLogo,
} from "./Icons";
import {
  chatHistory,
  declineDebt,
  listSplits,
  sendChat,
  settleDebt,
  type ChatMsg,
  type Split,
} from "../lib/api";
import { getUser } from "../lib/auth";

const ASSISTANT_KEY = "__assistant__";

type UIMsg =
  | { role: "user"; text: string; attachmentName?: string }
  | { role: "bot"; text: string; streaming?: boolean };

type Thread = {
  key: string;
  title: string;
  isGroup: boolean;
  otherNames: string[];
  splits: Split[];
  lastAt: string;
};

export default function AmbientChat() {
  const [splits, setSplits] = useState<Split[]>([]);
  const [selected, setSelected] = useState<string | null>(ASSISTANT_KEY);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const [requestOpen, setRequestOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [messages, setMessages] = useState<UIMsg[]>([
    {
      role: "bot",
      text: "Hey — I'm Splitq. Ask me anything about your splits, or tell me what you spent and who with.",
    },
  ]);
  const [sending, setSending] = useState(false);
  const messagesRef = useRef<UIMsg[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const me = getUser();

  const refresh = async () => {
    try {
      const s = await listSplits("all");
      setSplits(s);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refresh();
    chatHistory()
      .then((rows) => {
        if (!rows.length) return;
        setMessages(
          rows.map((r) =>
            r.role === "user"
              ? { role: "user", text: r.content, attachmentName: r.has_image ? "image" : undefined }
              : { role: "bot", text: r.content },
          ),
        );
      })
      .catch(() => {});
  }, []);

  const threads = useMemo<Thread[]>(() => {
    if (!me) return [];
    const map = new Map<string, Thread>();
    for (const s of splits) {
      const participants: { id: string; name: string }[] = [
        { id: s.creator_id, name: s.creator_name },
        ...s.debts
          .filter((d) => d.debtor_user_id)
          .map((d) => ({ id: d.debtor_user_id!, name: d.debtor_name })),
      ];
      const others = participants.filter((p) => p.id !== me.id);
      const uniq = new Map<string, string>();
      for (const o of others) if (!uniq.has(o.id)) uniq.set(o.id, o.name);
      if (uniq.size === 0) continue;
      const ids = Array.from(uniq.keys()).sort();
      const key = ids.join("|");
      const names = ids.map((id) => uniq.get(id)!);
      const title = names.join(", ");
      const isGroup = ids.length > 1;
      const t = map.get(key);
      if (t) {
        t.splits.push(s);
        if (s.created_at > t.lastAt) t.lastAt = s.created_at;
      } else {
        map.set(key, {
          key,
          title,
          isGroup,
          otherNames: names,
          splits: [s],
          lastAt: s.created_at,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.lastAt < b.lastAt ? 1 : -1,
    );
  }, [splits, me]);

  const isAssistant = selected === ASSISTANT_KEY;
  const current = isAssistant
    ? null
    : threads.find((t) => t.key === selected) ?? null;

  const pending = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    if (!me) return { incoming, outgoing };
    for (const s of splits) {
      for (const d of s.debts) {
        if (d.status !== "open") continue;
        if (s.creator_id === me.id) incoming += d.amount;
        else if (d.debtor_user_id === me.id) outgoing += d.amount;
      }
    }
    return { incoming, outgoing };
  }, [splits, me]);

  const settled = useMemo(() => {
    if (!me) return 0;
    let net = 0;
    for (const s of splits) {
      for (const d of s.debts) {
        if (d.status !== "paid") continue;
        const isSend = s.kind === "send";
        if (s.creator_id === me.id) {
          // I created it. Request paid => +; send => I paid out, -.
          net += isSend ? -d.amount : d.amount;
        } else if (d.debtor_user_id === me.id) {
          // Someone else created it, I'm the counter-party.
          // Request: I paid them => -. Send: they sent me money => +.
          net += isSend ? d.amount : -d.amount;
        }
      }
    }
    return net;
  }, [splits, me]);

  async function pay(debtId: string) {
    try {
      await settleDebt(debtId);
      await refresh();
    } catch {
      // ignore
    }
  }

  async function decline(debtId: string) {
    try {
      await declineDebt(debtId);
      await refresh();
    } catch {
      // ignore
    }
  }

  async function sendMessage(text: string, attach?: Attachment) {
    if (!text && !attach) return;
    if (sending) return;
    const userMsg: UIMsg = { role: "user", text, attachmentName: attach?.name };
    const nextMsgs: UIMsg[] = [...messages, userMsg];
    setMessages(nextMsgs);
    setSending(true);
    let image: ChatMsg["image"] | undefined;
    if (attach) {
      try {
        const buf = await attach.file.arrayBuffer();
        let bin = "";
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        image = {
          media_type: attach.file.type || "image/jpeg",
          data: btoa(bin),
        };
      } catch {
        // ignore encode failure
      }
    }
    const history: ChatMsg[] = nextMsgs.map((m, i) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text,
      ...(i === nextMsgs.length - 1 && image ? { image } : {}),
    }));
    try {
      const { reply } = await sendChat(history);
      setMessages((m) => [...m, { role: "bot", text: reply }]);
      refresh();
    } catch (e) {
      setMessages((m) => [
        ...m,
        {
          role: "bot",
          text: e instanceof Error ? `error: ${e.message}` : "something went wrong",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="lumen"
      style={{
        width: "100%",
        minHeight: "100vh",
        position: "relative",
        background: "#000",
        overflow: "hidden",
      }}
    >
      <AmbientBG />

      <header
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          padding: "20px 28px",
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Link href="/" style={{ textDecoration: "none" }}>
          <SplitqLogo size={17} />
        </Link>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Link href="/" className="btn" style={{ textDecoration: "none" }}>
            Home
          </Link>
          <button className="btn" onClick={() => setShowHistory((s) => !s)}>
            <IconHistory s={13} /> Chats
          </button>
          <button
            className="btn"
            style={{ color: "var(--accent-a)" }}
            onClick={() => setRequestOpen(true)}
          >
            <IconSend s={12} /> Request
          </button>
          <button
            className="btn"
            onClick={() => setSendOpen(true)}
          >
            <IconSend s={12} /> Send
          </button>
          <Link href="/settings" className="btn btn-icon" aria-label="Settings">
            <IconSettings s={14} />
          </Link>
        </div>
      </header>

      {showHistory && (
        <aside
          style={{
            position: "absolute",
            top: 76,
            left: 24,
            width: 280,
            maxHeight: "calc(100% - 140px)",
            overflowY: "auto",
            background: "rgba(255,255,255,0.04)",
            backdropFilter: "blur(28px) saturate(140%)",
            WebkitBackdropFilter: "blur(28px) saturate(140%)",
            borderRadius: 24,
            padding: "20px 16px 16px",
            zIndex: 2,
            boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
          }}
        >
          <div className="eyebrow" style={{ marginBottom: 10 }}>
            net settled
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 600,
              color: settled >= 0 ? "var(--accent-a)" : "var(--warn)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {settled >= 0 ? "+" : "−"}€{Math.abs(settled).toFixed(2)}
          </div>
          <div style={{ fontSize: 11, color: "var(--fg-dim)", marginTop: 2 }}>
            from paid transactions only
          </div>

          <div className="eyebrow" style={{ marginTop: 22, marginBottom: 10 }}>
            pending
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  color: "var(--accent-a)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                +€{pending.incoming.toFixed(2)}
              </div>
              <div style={{ fontSize: 11, color: "var(--fg-dim)" }}>
                to receive
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  color: "var(--warn)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                −€{pending.outgoing.toFixed(2)}
              </div>
              <div style={{ fontSize: 11, color: "var(--fg-dim)" }}>
                to pay
              </div>
            </div>
          </div>

          <div className="eyebrow" style={{ marginTop: 22, marginBottom: 8 }}>
            chats
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              onClick={() => setSelected(ASSISTANT_KEY)}
              className="btn"
              style={{
                justifyContent: "flex-start",
                textAlign: "left",
                padding: "10px 12px",
                borderRadius: 14,
                background: isAssistant
                  ? "rgba(255,255,255,0.08)"
                  : "rgba(255,255,255,0.03)",
                flexDirection: "column",
                alignItems: "stretch",
                gap: 2,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: "var(--accent-a)",
                  fontWeight: 500,
                }}
              >
                ✦ Splitq assistant
              </div>
              <div style={{ fontSize: 10, color: "var(--fg-mute)" }}>
                ask me anything
              </div>
            </button>
            {threads.length === 0 && (
              <div
                style={{
                  fontSize: 12,
                  color: "var(--fg-mute)",
                  padding: "8px 2px",
                }}
              >
                No chats yet. Request from a friend to start one.
              </div>
            )}
            {threads.map((t) => {
              const isActive = t.key === current?.key;
              const last = t.splits[0];
              return (
                <button
                  key={t.key}
                  onClick={() => setSelected(t.key)}
                  className="btn"
                  style={{
                    justifyContent: "flex-start",
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 14,
                    background: isActive
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(255,255,255,0.03)",
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: 2,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--fg)",
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {t.isGroup ? "👥 " : ""}
                      {t.title}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        color: "var(--fg-mute)",
                      }}
                    >
                      {t.splits.length}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: "var(--fg-mute)" }}>
                    {last.title} · €{last.total_amount.toFixed(2)}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 100,
          paddingBottom: 32,
          zIndex: 1,
        }}
      >
        <div
          className="ambient-chat"
          style={{
            width: "min(1040px, calc(100% - 80px))",
            flex: 1,
            overflowY: "auto",
            padding: "20px 0",
            marginLeft: showHistory ? 300 : 0,
            transition: "margin 0.25s ease",
            maskImage: "linear-gradient(to bottom, transparent 0, #000 60px)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0, #000 60px)",
          }}
        >
          {!current && !isAssistant && (
            <div
              style={{
                color: "var(--fg-mute)",
                fontSize: 14,
                textAlign: "center",
                padding: "60px 20px",
              }}
            >
              Pick a chat on the left, or click Request to start one.
            </div>
          )}
          {isAssistant && (
            <>
              <div
                style={{
                  textAlign: "center",
                  padding: "10px 0 24px",
                  color: "var(--fg-mute)",
                  fontSize: 12,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                splitq assistant
              </div>
              {messages.map((m, i) => (
                <MessageRow key={i} m={m} />
              ))}
              {sending && (
                <div style={{ display: "flex", gap: 12, marginBottom: 22 }}>
                  <BotAvatar />
                  <div className="msg-bot-bubble">
                    …<span className="caret" />
                  </div>
                </div>
              )}
            </>
          )}
          {current && (
            <>
              <div
                style={{
                  textAlign: "center",
                  padding: "10px 0 24px",
                  color: "var(--fg-mute)",
                  fontSize: 12,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                {current.isGroup
                  ? `group · ${current.otherNames.join(", ")}`
                  : `chat with ${current.title}`}
              </div>
              {[...current.splits]
                .sort((a, b) =>
                  a.created_at < b.created_at ? -1 : 1,
                )
                .map((s) => (
                  <SplitBubble
                    key={s.id}
                    split={s}
                    meId={me?.id || ""}
                    onPay={pay}
                    onDecline={decline}
                  />
                ))}
            </>
          )}
        </div>

        {isAssistant && (
          <div
            style={{
              width: "min(1000px, calc(100% - 100px))",
              marginLeft: showHistory ? 300 : 0,
              transition: "margin 0.25s ease",
              paddingBottom: 8,
            }}
          >
            <Composer
              onSend={sendMessage}
              onVoice={() => setVoiceOpen(true)}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 8,
                marginTop: 14,
                flexWrap: "wrap",
              }}
            >
              {[
                "Who owes me the most?",
                "What did I spend this week?",
              ].map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="btn"
                  style={{
                    fontSize: 12,
                    background: "rgba(255,255,255,0.06)",
                    backdropFilter: "blur(12px)",
                    WebkitBackdropFilter: "blur(12px)",
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {voiceOpen && (
        <VoiceOverlay
          onClose={() => {
            setVoiceOpen(false);
            refresh();
          }}
          onUserUtterance={async (text) => {
            const userMsg: UIMsg = { role: "user", text };
            const nextMsgs = [...messagesRef.current, userMsg];
            messagesRef.current = nextMsgs;
            setMessages(nextMsgs);
            const history: ChatMsg[] = nextMsgs.map((m) => ({
              role: m.role === "user" ? "user" : "assistant",
              content: m.text,
            }));
            try {
              const { reply } = await sendChat(history);
              const after = [...messagesRef.current, { role: "bot", text: reply } as UIMsg];
              messagesRef.current = after;
              setMessages(after);
              refresh();
              return reply;
            } catch (e) {
              const err =
                e instanceof Error ? `error: ${e.message}` : "something went wrong";
              const after = [...messagesRef.current, { role: "bot", text: err } as UIMsg];
              messagesRef.current = after;
              setMessages(after);
              return err;
            }
          }}
        />
      )}
      {requestOpen && (
        <RequestModal
          onClose={() => setRequestOpen(false)}
          onCreated={refresh}
        />
      )}
      {sendOpen && (
        <RequestModal
          kind="send"
          onClose={() => setSendOpen(false)}
          onCreated={refresh}
        />
      )}
    </div>
  );
}

function SplitBubble({
  split,
  meId,
  onPay,
  onDecline,
}: {
  split: Split;
  meId: string;
  onPay: (debtId: string) => void;
  onDecline: (debtId: string) => void;
}) {
  const iCreated = split.creator_id === meId;
  const myDebt = split.debts.find((d) => d.debtor_user_id === meId);
  const align: React.CSSProperties = iCreated
    ? { display: "flex", justifyContent: "flex-end", marginBottom: 18 }
    : { display: "flex", gap: 12, marginBottom: 18 };

  const bubble = (
    <div
      style={{
        background: iCreated
          ? "rgba(246,243,235,0.08)"
          : "rgba(255,255,255,0.05)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 16,
        padding: "14px 16px",
        minWidth: 300,
        maxWidth: 420,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 500 }}>{split.title}</div>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            color: "var(--accent-a)",
          }}
        >
          €{split.total_amount.toFixed(2)}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {split.debts.map((d) => {
          const paid = d.status !== "open";
          const mine = d.debtor_user_id === meId;
          return (
            <div
              key={d.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 12,
              }}
            >
              <span
                style={{
                  color: paid ? "var(--fg-mute)" : "var(--fg)",
                  textDecoration: paid ? "line-through" : "none",
                }}
              >
                {mine ? "you" : d.debtor_name}
                {d.reason ? ` · ${d.reason}` : ""}
              </span>
              <span
                style={{
                  color: "var(--fg-dim)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                €{d.amount.toFixed(2)}
              </span>
            </div>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div
          style={{
            fontSize: 10,
            color: "var(--fg-mute)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          {iCreated
            ? statusLabel(split)
            : myDebt
              ? myStatusLabel(myDebt.status, split.kind)
              : ""}
        </div>
        {!iCreated && myDebt && myDebt.status === "open" && (
          <div style={{ display: "flex", gap: 6 }}>
            <button
              onClick={() => onDecline(myDebt.id)}
              style={{
                padding: "6px 12px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.15)",
                background: "transparent",
                color: "var(--fg-dim)",
                fontFamily: "var(--font-sans)",
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Decline
            </button>
            <button
              onClick={() => onPay(myDebt.id)}
              style={{
                padding: "6px 14px",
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
              Pay €{myDebt.amount.toFixed(2)}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (iCreated) {
    return <div style={align}>{bubble}</div>;
  }
  return (
    <div style={align}>
      <BotAvatar />
      {bubble}
    </div>
  );
}

function statusLabel(s: Split): string {
  if (s.kind === "send") return "sent";
  const open = s.debts.filter((d) => d.status === "open").length;
  const declined = s.debts.filter((d) => d.status === "declined").length;
  const paid = s.debts.filter((d) => d.status === "paid").length;
  const total = s.debts.length;
  if (open === 0 && declined === 0) return "all paid";
  if (open === 0 && paid === 0) return "all declined";
  if (open === total) return "waiting to get paid";
  const parts: string[] = [];
  if (paid) parts.push(`${paid} paid`);
  if (declined) parts.push(`${declined} declined`);
  if (open) parts.push(`${open} open`);
  return parts.join(" · ");
}

function myStatusLabel(st: string, kind: string): string {
  if (kind === "send") return "received";
  if (st === "paid") return "paid";
  if (st === "forgiven") return "forgiven";
  if (st === "snoozed") return "snoozed";
  if (st === "declined") return "declined";
  return "requested from you";
}

function MessageRow({ m }: { m: UIMsg }) {
  if (m.role === "user") {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 22,
        }}
      >
        <div className="msg-user">
          {m.attachmentName && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 6,
                padding: "6px 10px",
                background: "rgba(255,255,255,0.05)",
                borderRadius: 12,
                fontSize: 11,
                color: "var(--fg-dim)",
              }}
            >
              📎 {m.attachmentName}
            </div>
          )}
          {m.text}
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", gap: 12, marginBottom: 22 }}>
      <BotAvatar />
      <div className="msg-bot-bubble markdown">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
        {m.streaming && <span className="caret" />}
      </div>
    </div>
  );
}
