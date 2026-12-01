export const PEAK_LIMITER_PRESET = {
  threshold: -0.5,
  knee: 0,
  ratio: 20,
  attack: 0,
  release: 0.25,
} as const;

// Chromium's DynamicsCompressorNode delays its output by 6 ms.
// Keep both branches aligned during bypass transitions to avoid comb filtering.
const COMPRESSOR_LOOKAHEAD_SECONDS = 0.006;
const BYPASS_SMOOTHING_SECONDS = 0.01;

export function createPeakLimiter(context: BaseAudioContext) {
  const input = context.createGain();
  const output = context.createGain();
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = PEAK_LIMITER_PRESET.threshold;
  compressor.knee.value = PEAK_LIMITER_PRESET.knee;
  compressor.ratio.value = PEAK_LIMITER_PRESET.ratio;
  compressor.attack.value = PEAK_LIMITER_PRESET.attack;
  compressor.release.value = PEAK_LIMITER_PRESET.release;

  // Chromium applies automatic makeup gain even below the threshold.
  // Undo it for this hard-knee preset so quiet audio remains at its original level.
  const makeup = context.createGain();
  const makeupDb = 0.6 * -PEAK_LIMITER_PRESET.threshold * (1 - 1 / PEAK_LIMITER_PRESET.ratio);
  makeup.gain.value = Math.pow(10, -makeupDb / 20);

  const wet = context.createGain();
  const dry = context.createGain();
  dry.gain.value = 0;
  const delay = context.createDelay();
  // The compressor truncates its lookahead to whole samples.
  // Using a fractional delay would color the bypass and misalign the crossfade.
  delay.delayTime.value = Math.floor(COMPRESSOR_LOOKAHEAD_SECONDS * context.sampleRate) / context.sampleRate;
  input.connect(compressor).connect(makeup).connect(wet).connect(output);
  input.connect(delay).connect(dry).connect(output);

  let enabled = true;
  return {
    input,
    output,
    setEnabled(next: boolean) {
      if (enabled === next) {
        return;
      }
      enabled = next;
      wet.gain.setTargetAtTime(next ? 1 : 0, context.currentTime, BYPASS_SMOOTHING_SECONDS);
      dry.gain.setTargetAtTime(next ? 0 : 1, context.currentTime, BYPASS_SMOOTHING_SECONDS);
    },
  };
}