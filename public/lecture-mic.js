// Hands on what the microphone hears, an eighth of a second at a time.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(Math.round(sampleRate / 8)); this.n = 0; }
  process(inputs) {
    const ch = inputs[0];
    if (!ch || !ch[0]) return true;
    for (let i = 0; i < ch[0].length; i++) {
      let v = 0; for (const c of ch) v += c[i];
      this.buf[this.n++] = v / ch.length;
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("lecture-mic", Mic);
