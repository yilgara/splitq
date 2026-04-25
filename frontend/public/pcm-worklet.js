// AudioWorklet: downsample mic to 16kHz, emit ~100ms 16-bit LE PCM chunks.
class PcmDownsampler extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    this.targetRate = (opts && opts.processorOptions && opts.processorOptions.targetRate) || 16000;
    this.inputRate = sampleRate;
    this.ratio = this.inputRate / this.targetRate;
    this.buf = [];
    this.outBuf = [];
    // Emit roughly every 100ms of 16kHz audio = 1600 samples.
    this.flushAt = Math.floor(this.targetRate * 0.1);
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    for (let i = 0; i < ch.length; i++) this.buf.push(ch[i]);

    let i = 0;
    while (i + this.ratio < this.buf.length) {
      const start = i;
      const end = i + this.ratio;
      let sum = 0;
      let count = 0;
      for (let j = Math.floor(start); j < Math.floor(end); j++) {
        sum += this.buf[j];
        count++;
      }
      this.outBuf.push(count ? sum / count : 0);
      i += this.ratio;
    }
    this.buf = this.buf.slice(Math.floor(i));

    if (this.outBuf.length < this.flushAt) return true;

    const pcm = new Int16Array(this.outBuf.length);
    for (let k = 0; k < this.outBuf.length; k++) {
      const s = Math.max(-1, Math.min(1, this.outBuf[k]));
      pcm[k] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    this.outBuf = [];
    this.port.postMessage(pcm.buffer, [pcm.buffer]);
    return true;
  }
}

registerProcessor("pcm-downsampler", PcmDownsampler);
