"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import VizSwarm from "./VizSwarm";
import { IconClose, IconMic, IconStop } from "./Icons";
import { createVoiceManager, speak, type VoiceManager, type VoiceTurn } from "../lib/voice";

type Line = { who: "you" | "splitq"; text: string };
type Phase = "listening" | "thinking" | "speaking" | "idle";

export default function VoiceOverlay({
  onClose,
  onUserUtterance,
}: {
  onClose: () => void;
  onUserUtterance: (text: string) => Promise<string>;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [partial, setPartial] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);

  const managerRef = useRef<VoiceManager | null>(null);
  const turnRef = useRef<VoiceTurn | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const beginListening = async () => {
    if (closingRef.current) return;
    setPhase("listening");
    setPartial("");
    try {
      if (!managerRef.current) managerRef.current = createVoiceManager();
      const turn = await managerRef.current.start({
        onPartial: (t) => setPartial(t),
        onFinal: () => setPartial(""),
      });
      turnRef.current = turn;
    } catch (e) {
      console.error("[overlay] beginListening failed", e);
      setError(e instanceof Error ? e.message : "mic failed");
      setPhase("idle");
    }
  };

  useEffect(() => {
    // StrictMode in dev runs cleanup once before the real effect; reset the
    // refs that cleanup mutated so the manager isn't seen as already-destroyed.
    closingRef.current = false;
    managerRef.current = null;
    turnRef.current = null;

    // Unlock audio playback in Safari: a silent in-gesture play() teaches
    // the browser this overlay is allowed to play audio later.
    try {
      const silent = new Audio(
        "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjI5LjEwMAAAAAAAAAAAAAAA//tQwAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCAgICAgICAgICAgICAgICAgICAgICAgICAgID///////////////////////////////8AAAA5TEFNRTMuMTAwAc0AAAAAAAAAABSAJAJAQgAAgAAAAnGMHkkIAAAAAAD/+xDEAAPH3Yz0AAR8AAAA0gAAABAAADSAAAAA//sQxAADwAABpAAAACAAADSAAAAAEhMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV",
      );
      silent.play().catch(() => {});
    } catch {}

    beginListening();
    return () => {
      closingRef.current = true;
      turnRef.current?.stop().catch(() => {});
      managerRef.current?.destroy().catch(() => {});
      try {
        audioRef.current?.pause();
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMic = async () => {
    if (phase !== "listening") return;
    const turn = turnRef.current;
    if (!turn) return;
    turnRef.current = null;
    setPhase("thinking");
    let finalText = "";
    try {
      finalText = (await turn.stop()).trim();
    } catch (e) {
      console.warn("[overlay] stop failed", e);
    }
    console.log("[overlay] got finalText:", JSON.stringify(finalText));
    if (!finalText) {
      setError("Didn't catch that — try again.");
      if (!closingRef.current) await beginListening();
      return;
    }
    setError(null);
    setLines((l) => [...l, { who: "you", text: finalText }]);
    try {
      console.log("[overlay] sending utterance:", finalText);
      const reply = await onUserUtterance(finalText);
      console.log("[overlay] got reply, length:", reply.length);
      setLines((l) => [...l, { who: "splitq", text: reply }]);
      setPhase("speaking");
      const audio = await speak(reply);
      audioRef.current = audio;
      console.log("[overlay] audio playing, duration:", audio.duration);
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = (label: string) => {
          if (done) return;
          done = true;
          console.log("[overlay] playback finished via:", label);
          resolve();
        };
        audio.addEventListener("ended", () => finish("ended"), { once: true });
        audio.addEventListener("error", () => finish("error"), { once: true });
        // Safety: if neither event fires, fall back to (duration + 1s) or 60s.
        const fallbackMs = (Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration * 1000 + 1000
          : 60_000);
        setTimeout(() => finish("timeout"), fallbackMs);
      });
    } catch (e) {
      console.error("[overlay] turn failed", e);
      setError(e instanceof Error ? e.message : "voice failed");
    }
    console.log("[overlay] re-arming listening, closing?", closingRef.current);
    if (!closingRef.current) await beginListening();
    console.log("[overlay] re-armed, phase should be listening");
  };

  const end = async () => {
    closingRef.current = true;
    try { await turnRef.current?.stop(); } catch {}
    try { await managerRef.current?.destroy(); } catch {}
    try { audioRef.current?.pause(); } catch {}
    onClose();
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  const statusLabel =
    phase === "listening"
      ? "Listening"
      : phase === "thinking"
        ? "Splitq is thinking"
        : phase === "speaking"
          ? "Splitq is speaking"
          : "Connecting…";

  const display: Line[] = partial
    ? [...lines, { who: "you", text: partial }]
    : lines;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "radial-gradient(ellipse at center, #0a0a14 0%, #000 80%)",
        display: "flex",
        flexDirection: "column",
        animation: "fadeIn .3s ease",
      }}
    >
      <div
        style={{
          padding: "22px 28px",
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <div
          style={{
            fontSize: 13,
            color: "var(--accent-a)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span className="pulse-dot" /> Voice · {mm}:{ss}
        </div>
        <div style={{ marginLeft: "auto" }}>
          <button onClick={end} className="btn">
            <IconClose s={12} /> End call
          </button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div style={{ position: "relative" }}>
          <VizSwarm
            size={380}
            active={phase === "speaking" || phase === "thinking"}
            count={320}
          />
        </div>
        <div
          style={{
            position: "absolute",
            bottom: -10,
            fontSize: 14,
            color: "var(--fg-dim)",
          }}
        >
          {error ?? statusLabel}
        </div>
      </div>

      <div
        style={{
          padding: "24px 28px 28px",
          display: "flex",
          gap: 28,
          alignItems: "flex-end",
        }}
      >
        <div
          style={{
            flex: 1,
            maxHeight: 190,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 14,
            maskImage: "linear-gradient(to bottom, transparent 0, #000 40px)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0, #000 40px)",
            paddingTop: 30,
          }}
        >
          {display.length === 0 && (
            <div style={{ fontSize: 13, color: "var(--fg-mute)" }}>
              Start talking — tap the mic when you're done.
            </div>
          )}
          {display.map((t, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 12,
                alignItems: "baseline",
              }}
            >
              <div
                style={{
                  flexShrink: 0,
                  width: 64,
                  fontSize: 12,
                  color: t.who === "you" ? "var(--fg-mute)" : "var(--accent-a)",
                }}
              >
                {t.who === "you" ? "You" : "Splitq"}
              </div>
              <div
                className={t.who === "splitq" ? "markdown" : undefined}
                style={{
                  fontSize: 14,
                  lineHeight: 1.6,
                  color: t.who === "you" ? "var(--fg-dim)" : "var(--fg)",
                  maxWidth: 620,
                  opacity: i === display.length - 1 && partial && t.who === "you" ? 0.6 : 1,
                }}
              >
                {t.who === "splitq" ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{t.text}</ReactMarkdown>
                ) : (
                  t.text
                )}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>
          <button
            onClick={handleMic}
            disabled={phase !== "listening"}
            className="btn btn-icon composer-glow"
            style={{
              width: 48,
              height: 48,
              borderRadius: 999,
              background:
                phase === "listening"
                  ? "rgba(140, 220, 180, 0.18)"
                  : "rgba(255,255,255,0.06)",
              border: "none",
              opacity: phase === "listening" ? 1 : 0.5,
              cursor: phase === "listening" ? "pointer" : "default",
            }}
            aria-label="Submit utterance"
          >
            <IconMic s={16} />
          </button>
          <button
            onClick={end}
            className="btn btn-icon"
            style={{
              width: 48,
              height: 48,
              borderRadius: 999,
              background: "#ff3b5c",
              border: "none",
              color: "#fff",
            }}
            aria-label="End call"
          >
            <IconStop s={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
