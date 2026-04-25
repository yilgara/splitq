import { API_BASE, getToken } from "./auth";

export async function speak(text: string): Promise<HTMLAudioElement> {
  const token = getToken();
  const res = await fetch(`${API_BASE}/api/voice/speak`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`tts failed (${res.status})`);
  const data = (await res.json()) as { audio_base64: string };
  const bin = atob(data.audio_base64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const blob = new Blob([buf], { type: "audio/mpeg" });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.addEventListener("ended", () => URL.revokeObjectURL(url));
  await audio.play();
  return audio;
}

export type VoiceTurn = {
  /** Stop the current turn and return the final transcript. */
  stop: () => Promise<string>;
};

export type VoiceManager = {
  /** Open mic + audio context once. */
  init: () => Promise<void>;
  /** Start a new transcription turn (opens a fresh WS to AWS). */
  start: (opts: { onPartial?: (t: string) => void; onFinal?: (t: string) => void }) => Promise<VoiceTurn>;
  /** Tear everything down (closes mic, context, any open WS). */
  destroy: () => Promise<void>;
};

export function createVoiceManager(): VoiceManager {
  let ctx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let node: AudioWorkletNode | null = null;
  let activeWs: WebSocket | null = null;
  let destroyed = false;

  const init = async () => {
    if (ctx) return;
    console.log("[voice-mgr] init");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const Ctx: typeof AudioContext =
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext || window.AudioContext;
    ctx = new Ctx();
    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch {}
    }
    await ctx.audioWorklet.addModule("/pcm-worklet.js");
    const src = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, "pcm-downsampler", {
      processorOptions: { targetRate: 16000 },
    });
    node.port.onmessage = (e) => {
      const buf = e.data as ArrayBuffer;
      if (activeWs && activeWs.readyState === WebSocket.OPEN) {
        activeWs.send(buf);
      }
    };
    src.connect(node);
    const sink = ctx.createGain();
    sink.gain.value = 0;
    node.connect(sink).connect(ctx.destination);
    console.log("[voice-mgr] mic+ctx ready, sampleRate", ctx.sampleRate);
  };

  const start: VoiceManager["start"] = async (opts) => {
    if (destroyed) throw new Error("voice manager destroyed");
    if (!ctx) await init();

    const token = getToken();
    const wsUrl =
      API_BASE.replace(/^http/, "ws") +
      `/api/voice/transcribe?token=${encodeURIComponent(token || "")}`;
    console.log("[voice-mgr] opening ws");
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("ws failed")), { once: true });
    });

    let finalText = "";
    let resolveDone: ((t: string) => void) | null = null;
    const donePromise = new Promise<string>((r) => { resolveDone = r; });

    ws.addEventListener("message", (ev) => {
      try {
        const m = JSON.parse(ev.data);
        if (m.type === "partial") opts.onPartial?.(m.text);
        else if (m.type === "final") {
          finalText = (finalText + " " + m.text).trim();
          opts.onFinal?.(m.text);
        } else if (m.type === "done") {
          resolveDone?.(m.text || finalText);
        }
      } catch {}
    });
    ws.addEventListener("close", () => resolveDone?.(finalText));

    activeWs = ws;
    console.log("[voice-mgr] turn live");

    let stopped = false;
    const stop = async (): Promise<string> => {
      if (stopped) return finalText;
      stopped = true;
      if (ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: "stop" })); } catch {}
      }
      const text = await Promise.race([
        donePromise,
        new Promise<string>((r) => setTimeout(() => r(finalText), 1500)),
      ]);
      try { ws.close(); } catch {}
      if (activeWs === ws) activeWs = null;
      console.log("[voice-mgr] turn done:", JSON.stringify(text));
      return text;
    };

    return { stop };
  };

  const destroy = async () => {
    if (destroyed) return;
    destroyed = true;
    console.log("[voice-mgr] destroy");
    try { activeWs?.close(); } catch {}
    activeWs = null;
    try { node?.disconnect(); } catch {}
    node = null;
    try { stream?.getTracks().forEach((t) => t.stop()); } catch {}
    stream = null;
    try { await ctx?.close(); } catch {}
    ctx = null;
  };

  return { init, start, destroy };
}
