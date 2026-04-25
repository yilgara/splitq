"use client";
import { useEffect, useRef, useState, ReactNode } from "react";

type FieldProps = {
  label: string;
  type?: string;
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  right?: ReactNode;
  onEnter?: () => void;
};

export function Field({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoFocus,
  right,
  onEnter,
}: FieldProps) {
  const [focus, setFocus] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, [autoFocus]);
  return (
    <label style={{ display: "block" }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "rgba(255,255,255,0.52)",
          marginBottom: 8,
        }}
      >
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: focus ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.035)",
          border: `1px solid ${focus ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.08)"}`,
          borderRadius: 12,
          padding: "13px 14px",
          transition: "all 0.15s ease",
          boxShadow: focus ? "0 0 0 4px rgba(255,255,255,0.06)" : "none",
        }}
      >
        <input
          ref={ref}
          type={type}
          value={value ?? ""}
          onChange={(e) => onChange && onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && onEnter) onEnter();
          }}
          placeholder={placeholder}
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            outline: "none",
            fontFamily: "var(--font-sans)",
            fontSize: 15,
            color: "var(--fg)",
            letterSpacing: "-0.005em",
          }}
        />
        {right}
      </div>
    </label>
  );
}

type BigButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  variant?: "default" | "bunq";
};

export function BigButton({
  children,
  onClick,
  primary = true,
  disabled,
  variant = "default",
}: BigButtonProps) {
  const isBunq = variant === "bunq";
  const bgPrimary = isBunq
    ? disabled
      ? "rgba(255,255,255,0.35)"
      : "#F6F3EB"
    : disabled
      ? "rgba(0,211,138,0.25)"
      : "linear-gradient(135deg, #00d38a 0%, #7fffb2 100%)";
  const colorPrimary = "#0a0e0c";
  const shadow =
    primary && !disabled && !isBunq ? "0 8px 24px rgba(0,211,138,0.2)" : "none";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: "100%",
        padding: "14px 18px",
        borderRadius: 999,
        border: "none",
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: "var(--font-sans)",
        fontSize: 15,
        fontWeight: 500,
        letterSpacing: "-0.005em",
        transition: "all 0.15s ease",
        background: primary ? bgPrimary : "rgba(255,255,255,0.06)",
        color: primary ? colorPrimary : "var(--fg)",
        boxShadow: shadow,
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        e.currentTarget.style.filter = isBunq ? "none" : "brightness(1.08)";
        if (isBunq) e.currentTarget.style.background = "#EDE7D6";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.filter = "none";
        if (isBunq && !disabled) e.currentTarget.style.background = "#F6F3EB";
      }}
    >
      {children}
    </button>
  );
}

export function SocialRow({ label = "" }: { label?: string }) {
  void label;
  const Btn = ({ children, label }: { children: ReactNode; label: string }) => (
    <button
      style={{
        flex: 1,
        padding: "12px 10px",
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 12,
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        color: "var(--fg)",
        fontFamily: "var(--font-sans)",
        fontSize: 13,
        fontWeight: 500,
        letterSpacing: "-0.005em",
      }}
    >
      {children}
      <span>{label}</span>
    </button>
  );
  return (
    <div style={{ display: "flex", gap: 10 }}>
      <Btn label="Apple">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.53 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
        </svg>
      </Btn>
      <Btn label="Google">
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path fill="#EA4335" d="M12 5.04c2.17 0 3.67.94 4.51 1.72l3.3-3.22C17.73 1.69 15.14.5 12 .5 7.38.5 3.4 3.15 1.46 7.02l3.84 2.98C6.25 7.1 8.87 5.04 12 5.04z" />
          <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.47c-.28 1.5-1.13 2.77-2.4 3.63l3.72 2.88c2.18-2 3.43-4.96 3.43-8.54z" />
          <path fill="#FBBC05" d="M5.3 14.3c-.23-.7-.36-1.44-.36-2.2s.13-1.5.36-2.2L1.46 6.92C.71 8.43.28 10.17.28 12c0 1.83.43 3.57 1.18 5.08l3.84-2.78z" />
          <path fill="#34A853" d="M12 23.5c3.14 0 5.78-1.04 7.7-2.84l-3.72-2.88c-1.03.7-2.36 1.12-3.98 1.12-3.13 0-5.75-2.06-6.7-4.96L1.46 17.08C3.4 20.85 7.38 23.5 12 23.5z" />
        </svg>
      </Btn>
      <Btn label="Passkey">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="9" cy="9" r="4" />
          <path d="M14 11l7 7-2 2-2-2-2 2v-3l-3-3" />
        </svg>
      </Btn>
    </div>
  );
}

export const BUNQ_STRIPE = [
  "#2E8B4E",
  "#3FA94C",
  "#6FC34A",
  "#9FCE3F",
  "#33B8A4",
  "#2F97CE",
  "#2A6FC0",
  "#284E88",
  "#A43434",
  "#E24E3A",
  "#F07F2D",
  "#F4B829",
  "#F2CF2E",
];
