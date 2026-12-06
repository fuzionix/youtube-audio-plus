declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

const REPORT_INTERVAL_SECONDS = 0.1;
const RENDER_QUANTUM_SIZE = 128;

class StereoMeterProcessor extends AudioWorkletProcessor {
  private running = true;
  private sampleCount = 0;
  private sumSquares = [0, 0];
  private peaks = [0, 0];

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data.type === 'stop') {
        this.running = false;
      }
    };
  }

  process(inputs: Float32Array[][]): boolean {
    if (!this.running) {
      return false;
    }
    const channels = inputs[0] ?? [];
    const frameCount = channels[0]?.length ?? RENDER_QUANTUM_SIZE;

    for (let channel = 0; channel < 2; channel++) {
      const samples = channels[channel];
      if (!samples) {
        continue;
      }
      let sum = this.sumSquares[channel];
      let peak = this.peaks[channel];
      for (let i = 0; i < frameCount; i++) {
        const sample = samples[i];
        sum += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      this.sumSquares[channel] = sum;
      this.peaks[channel] = peak;
    }

    this.sampleCount += frameCount;
    if (this.sampleCount >= sampleRate * REPORT_INTERVAL_SECONDS) {
      this.port.postMessage({
        left: { rms: Math.sqrt(this.sumSquares[0] / this.sampleCount), peak: this.peaks[0] },
        right: { rms: Math.sqrt(this.sumSquares[1] / this.sampleCount), peak: this.peaks[1] },
      });
      this.sampleCount = 0;
      this.sumSquares = [0, 0];
      this.peaks = [0, 0];
    }
    return true;
  }
}

registerProcessor('yt-audio-stereo-meter', StereoMeterProcessor);
export {};
