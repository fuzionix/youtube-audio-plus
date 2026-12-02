export const NIGHT_MODE_PRESET = {
  threshold: -24,
  knee: 12,
  ratio: 4,
  attack: 0.01,
  release: 0.25,
} as const;

const COMPRESSOR_LOOKAHEAD_SECONDS = 0.006;
const BYPASS_SMOOTHING_SECONDS = 0.01;

/** Compresses the full signal and crossfades to a time-aligned bypass. */
export function createNightMode(context: BaseAudioContext) {
  const input = context.createGain();
  const output = context.createGain();
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = NIGHT_MODE_PRESET.threshold;
  compressor.knee.value = NIGHT_MODE_PRESET.knee;
  compressor.ratio.value = NIGHT_MODE_PRESET.ratio;
  compressor.attack.value = NIGHT_MODE_PRESET.attack;
  compressor.release.value = NIGHT_MODE_PRESET.release;

  // Keep the compressor's automatic makeup gain so quieter material becomes more audible.
  const wet = context.createGain();
  wet.gain.value = 0;
  const dry = context.createGain();
  const delay = context.createDelay();
  // Match Chromium's whole-sample compressor lookahead to avoid comb filtering.
  delay.delayTime.value = Math.floor(COMPRESSOR_LOOKAHEAD_SECONDS * context.sampleRate) / context.sampleRate;
  input.connect(compressor).connect(wet).connect(output);
  input.connect(delay).connect(dry).connect(output);

  let enabled = false;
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
