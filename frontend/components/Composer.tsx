"use client";
import { useRef, useState } from "react";
import { IconMic, IconPaperclip, IconSend, IconClose } from "./Icons";

export type Attachment = { name: string; url: string; file: File };

export default function Composer({
  onSend,
  onVoice,
}: {
  onSend: (text: string, attach?: Attachment) => void;
  onVoice: () => void;
}) {
  const [text, setText] = useState("");
  const [attach, setAttach] = useState<Attachment | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    if (!text.trim() && !attach) return;
    onSend(text.trim(), attach ?? undefined);
    setText("");
    setAttach(null);
  };

  const pick = (f: File | null) => {
    if (!f) return;
    setAttach({ name: f.name, url: URL.createObjectURL(f), file: f });
  };

  return (
    <div
      className="composer-glow"
      style={{
        background: "rgba(14,14,20,0.72)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        border: "1px solid transparent",
        borderRadius: 20,
        padding: 12,
        boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
      }}
    >
      {attach && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "6px 10px",
            marginBottom: 8,
            background: "rgba(255,255,255,0.04)",
            borderRadius: 12,
            fontSize: 12,
            color: "var(--fg-dim)",
          }}
        >
          <IconPaperclip s={12} />
          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {attach.name}
          </span>
          <button
            className="btn btn-icon"
            style={{ width: 22, height: 22 }}
            onClick={() => setAttach(null)}
          >
            <IconClose s={11} />
          </button>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
        <button
          className="btn btn-icon"
          onClick={() => fileRef.current?.click()}
        >
          <IconPaperclip s={14} />
        </button>
        <input
          className="input"
          placeholder="Ask splitq, or drop a receipt…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        <button className="btn btn-icon" onClick={onVoice}>
          <IconMic s={14} />
        </button>
        <button
          className="btn btn-primary btn-icon"
          onClick={submit}
          style={{ width: 36, height: 36 }}
        >
          <IconSend s={14} />
        </button>
      </div>
    </div>
  );
}
