/* Microphone capture for voice.js: the mic at the device's rate in, 16 kHz frames of 80 ms out. */
class HollowVoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.at = 0;
    this.last = 0;
    this.frame = new Float32Array(1280);
    this.filled = 0;
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    // Linear resampling that carries across blocks: `at` is the next output position, -1 being the last block's end.
    let at = this.at;
    while (at < input.length - 1) {
      const i = Math.floor(at), a = i < 0 ? this.last : input[i];
      this.frame[this.filled++] = a + (input[i + 1] - a) * (at - i);
      if (this.filled === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(1280);
        this.filled = 0;
      }
      at += this.step;
    }
    this.at = at - input.length;
    this.last = input[input.length - 1];
    return true;
  }
}
registerProcessor('hollow-voice', HollowVoiceCapture);
