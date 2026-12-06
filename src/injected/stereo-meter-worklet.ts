declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

const REPORT_INTERVAL_SECONDS = 0.1;
const RENDER_QUANTUM_SIZE = 128;
const MOMENTARY_WINDOW_SECONDS = 0.4;
const SHORT_TERM_WINDOW_SECONDS = 3;
const LOUDNESS_OFFSET = -0.691;
const STREAMING_TARGET_LUFS = -14;
const ABSOLUTE_GATE_LUFS = -70;

interface BiquadCoefficients {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

class BiquadFilter {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private readonly coefficients: BiquadCoefficients;

  constructor(coefficients: BiquadCoefficients) {
    this.coefficients = coefficients;
  }

  process(input: number): number {
    const { b0, b1, b2, a1, a2 } = this.coefficients;
    const output = b0 * input + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = input;
    this.y2 = this.y1;
    this.y1 = output;
    return output;
  }
}

function highShelfCoefficients(frequency: number, gainDb: number, quality: number): BiquadCoefficients {
  const gain = 10 ** (gainDb / 40);
  const omega = 2 * Math.PI * Math.min(frequency, sampleRate * 0.45) / sampleRate;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * quality);
  const rootGainAlpha = 2 * Math.sqrt(gain) * alpha;
  const a0 = gain + 1 - (gain - 1) * cosine + rootGainAlpha;
  return {
    b0: gain * (gain + 1 + (gain - 1) * cosine + rootGainAlpha) / a0,
    b1: -2 * gain * (gain - 1 + (gain + 1) * cosine) / a0,
    b2: gain * (gain + 1 + (gain - 1) * cosine - rootGainAlpha) / a0,
    a1: 2 * (gain - 1 - (gain + 1) * cosine) / a0,
    a2: (gain + 1 - (gain - 1) * cosine - rootGainAlpha) / a0,
  };
}

function highPassCoefficients(frequency: number, quality: number): BiquadCoefficients {
  const omega = 2 * Math.PI * Math.min(frequency, sampleRate * 0.45) / sampleRate;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * quality);
  const a0 = 1 + alpha;
  const numerator = 0.5 * (1 + cosine);
  return {
    b0: numerator / a0,
    b1: -(1 + cosine) / a0,
    b2: numerator / a0,
    a1: -2 * cosine / a0,
    a2: (1 - alpha) / a0,
  };
}

function energyToLufs(energy: number): number {
  return energy > 0 ? LOUDNESS_OFFSET + 10 * Math.log10(energy) : -Infinity;
}

function averageEnergy(blocks: number[], count: number): number {
  const recent = blocks.slice(-count);
  if (recent.length === 0) {
    return 0;
  }
  return recent.reduce((total, energy) => total + energy, 0) / recent.length;
}

function integratedLoudness(blocks: number[]): number {
  const absoluteThreshold = 10 ** ((ABSOLUTE_GATE_LUFS - LOUDNESS_OFFSET) / 10);
  const absoluteGated = blocks.filter((energy) => energy >= absoluteThreshold);
  if (absoluteGated.length === 0) {
    return -Infinity;
  }
  const preliminary = averageEnergy(absoluteGated, absoluteGated.length);
  const relativeThreshold = preliminary * 0.1;
  return energyToLufs(averageEnergy(
    absoluteGated.filter((energy) => energy >= relativeThreshold),
    absoluteGated.length,
  ));
}

function percentile(sorted: number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const remainder = position - lower;
  const upper = Math.min(lower + 1, sorted.length - 1);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * remainder;
}

function loudnessRange(shortTermBlocks: number[], integrated: number): number {
  if (!Number.isFinite(integrated) || shortTermBlocks.length < 2) {
    return 0;
  }
  const relativeThreshold = integrated - 20;
  const values = shortTermBlocks
    .map(energyToLufs)
    .filter((value) => Number.isFinite(value) && value >= ABSOLUTE_GATE_LUFS && value >= relativeThreshold)
    .sort((left, right) => left - right);
  if (values.length < 2) {
    return 0;
  }
  return Math.max(0, percentile(values, 0.95) - percentile(values, 0.1));
}

class StereoMeterProcessor extends AudioWorkletProcessor {
  private running = true;
  private sampleCount = 0;
  private sumSquares = [0, 0];
  private peaks = [0, 0];
  private momentarySum = 0;
  private shortTermSum = 0;
  private momentaryHead = 0;
  private shortTermHead = 0;
  private momentaryCount = 0;
  private shortTermCount = 0;
  private readonly momentaryRing = new Float64Array(Math.round(sampleRate * MOMENTARY_WINDOW_SECONDS));
  private readonly shortTermRing = new Float64Array(Math.round(sampleRate * SHORT_TERM_WINDOW_SECONDS));
  private readonly integratedBlocks: number[] = [];
  private readonly shortTermBlocks: number[] = [];
  // ITU-R BS.1770 K-weighting: a head-related high shelf followed by the RLB high-pass filter.
  private readonly filters = [0, 1].map(() => [
    new BiquadFilter(highShelfCoefficients(1681.974450955533, 3.99984385397, 0.7071752369554196)),
    new BiquadFilter(highPassCoefficients(38.13547087602444, 0.5003270373238773)),
  ]);

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data.type === 'stop') {
        this.running = false;
      }
    };
  }

  private addWeightedEnergy(energy: number) {
    const replacedMomentary = this.momentaryRing[this.momentaryHead];
    this.momentarySum += energy - replacedMomentary;
    this.momentaryRing[this.momentaryHead] = energy;
    this.momentaryHead = (this.momentaryHead + 1) % this.momentaryRing.length;
    this.momentaryCount = Math.min(this.momentaryCount + 1, this.momentaryRing.length);

    const replacedShortTerm = this.shortTermRing[this.shortTermHead];
    this.shortTermSum += energy - replacedShortTerm;
    this.shortTermRing[this.shortTermHead] = energy;
    this.shortTermHead = (this.shortTermHead + 1) % this.shortTermRing.length;
    this.shortTermCount = Math.min(this.shortTermCount + 1, this.shortTermRing.length);
  }

  process(inputs: Float32Array[][]): boolean {
    if (!this.running) {
      return false;
    }
    const channels = inputs[0] ?? [];
    const frameCount = channels[0]?.length ?? RENDER_QUANTUM_SIZE;

    for (let frame = 0; frame < frameCount; frame++) {
      let weightedEnergy = 0;
      for (let channel = 0; channel < 2; channel++) {
        const sample = channels[channel]?.[frame];
        if (sample === undefined) {
          continue;
        }
        this.sumSquares[channel] += sample * sample;
        this.peaks[channel] = Math.max(this.peaks[channel], Math.abs(sample));
        const weighted = this.filters[channel][1].process(this.filters[channel][0].process(sample));
        weightedEnergy += weighted * weighted;
      }
      this.addWeightedEnergy(weightedEnergy);
    }

    this.sampleCount += frameCount;
    if (this.sampleCount >= sampleRate * REPORT_INTERVAL_SECONDS) {
      const momentaryEnergy = this.momentarySum / this.momentaryCount;
      const shortTermEnergy = this.shortTermSum / this.shortTermCount;
      const momentaryReady = this.momentaryCount === this.momentaryRing.length;
      const shortTermReady = this.shortTermCount === this.shortTermRing.length;
      if (momentaryReady) {
        this.integratedBlocks.push(momentaryEnergy);
      }
      if (shortTermReady) {
        this.shortTermBlocks.push(shortTermEnergy);
      }
      const momentary = momentaryReady ? energyToLufs(momentaryEnergy) : -Infinity;
      const shortTerm = shortTermReady ? energyToLufs(shortTermEnergy) : -Infinity;
      const integrated = integratedLoudness(this.integratedBlocks);
      this.port.postMessage({
        left: { rms: Math.sqrt(this.sumSquares[0] / this.sampleCount), peak: this.peaks[0] },
        right: { rms: Math.sqrt(this.sumSquares[1] / this.sampleCount), peak: this.peaks[1] },
        loudness: {
          momentary,
          shortTerm,
          integrated,
          targetDelta: Number.isFinite(integrated) ? integrated - STREAMING_TARGET_LUFS : -Infinity,
          range: loudnessRange(this.shortTermBlocks, integrated),
        },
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
