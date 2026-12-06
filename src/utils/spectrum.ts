export const SPECTRUM_MIN_FREQUENCY = 20;
export const SPECTRUM_MAX_FREQUENCY = 20000;
export const SPECTRUM_MIN_DB = -80;
export const SPECTRUM_MAX_DB = 0;
export const SPECTRUM_POINT_COUNT = 241;
export const SPECTRUM_FFT_SIZE = 4096;

// AnalyserNode uses a Blackman window and a normalized FFT. 
// Correct its coherent gain and the half-amplitude of a real sine's positive-frequency bin.
const SINE_WINDOW_CORRECTION_DB = 20 * Math.log10(2 / 0.42);

/** Returns the frequency at a normalized position on the logarithmic axis. */
export function spectrumFrequency(position: number): number {
  return SPECTRUM_MIN_FREQUENCY * (SPECTRUM_MAX_FREQUENCY / SPECTRUM_MIN_FREQUENCY) ** position;
}

/** Returns the normalized position of a frequency on the logarithmic axis. */
export function spectrumPosition(frequency: number): number {
  return Math.log(frequency / SPECTRUM_MIN_FREQUENCY) /
    Math.log(SPECTRUM_MAX_FREQUENCY / SPECTRUM_MIN_FREQUENCY);
}

/**
 * Resamples two FFTs to logarithmic positions, retaining peaks between points.
 * The stronger channel is shown so out-of-phase stereo cannot cancel out.
 */
export function spectrumLevels(left: Float32Array, right: Float32Array, sampleRate: number): number[] {
  const binWidth = sampleRate / SPECTRUM_FFT_SIZE;
  const maxBin = Math.min(left.length, right.length) - 1;
  const readBin = (index: number) => {
    const value = Math.max(left[index], right[index]) + SINE_WINDOW_CORRECTION_DB;
    return Math.max(SPECTRUM_MIN_DB, Math.min(SPECTRUM_MAX_DB, value));
  };

  return Array.from({ length: SPECTRUM_POINT_COUNT }, (_, index) => {
    const position = index / (SPECTRUM_POINT_COUNT - 1);
    const bin = spectrumFrequency(position) / binWidth;
    if (bin > maxBin) {
      return SPECTRUM_MIN_DB;
    }

    const lowerBin = Math.floor(bin);
    const upperBin = Math.min(maxBin, lowerBin + 1);
    let level = readBin(lowerBin) + (readBin(upperBin) - readBin(lowerBin)) * (bin - lowerBin);
    const halfStep = 0.5 / (SPECTRUM_POINT_COUNT - 1);
    const firstBin = Math.max(0, Math.ceil(spectrumFrequency(Math.max(0, position - halfStep)) / binWidth));
    const lastBin = Math.min(maxBin, Math.floor(spectrumFrequency(Math.min(1, position + halfStep)) / binWidth));
    for (let candidate = firstBin; candidate <= lastBin; candidate++) {
      level = Math.max(level, readBin(candidate));
    }
    return level;
  });
}
