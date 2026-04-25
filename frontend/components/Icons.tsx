type IconProps = { s?: number };

const base = (s = 16) => ({
  width: s,
  height: s,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const IconReceipt = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M5 3v18l2-1.5L9 21l2-1.5L13 21l2-1.5L17 21l2-1.5V3l-2 1.5L15 3l-2 1.5L11 3 9 4.5 7 3 5 4.5z" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </svg>
);

export const IconSend = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M3 11l18-8-8 18-2-8z" />
  </svg>
);

export const IconSpark = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
  </svg>
);

export const IconMic = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <rect x="9" y="3" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0014 0M12 18v3" />
  </svg>
);

export const IconPlus = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconHistory = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M3 12a9 9 0 109-9 9 9 0 00-7 3.3L3 8M3 3v5h5M12 7v5l3 2" />
  </svg>
);

export const IconSettings = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </svg>
);

export const IconPaperclip = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M21 12.5l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l8.5-8.5a3.6 3.6 0 115 5L10.7 17.5a1.7 1.7 0 11-2.4-2.4l7.8-7.7" />
  </svg>
);

export const IconClose = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconStop = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSearch = ({ s = 16 }: IconProps) => (
  <svg {...base(s)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
);

export const SplitqLogo = ({ size = 22 }: { size?: number }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      position: "relative",
      color: "var(--fg)",
      paddingRight: size * 4,
    }}
  >
    <span
      style={{
        fontSize: size,
        fontWeight: 700,
        letterSpacing: "-0.04em",
        lineHeight: 1,
        position: "relative",
        zIndex: 1,
      }}
    >
      splitq
    </span>
    <span
      aria-hidden
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: "50%",
        height: Math.max(1.5, size * 0.08),
        background: "currentColor",
        transform: "translateY(-50%)",
      }}
    />
  </div>
);

export const BotAvatar = () => (
  <div
    style={{
      width: 28,
      height: 28,
      borderRadius: 999,
      background: "var(--accent-grad)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      color: "#0a0a0f",
    }}
  >
    <IconSpark s={14} />
  </div>
);
