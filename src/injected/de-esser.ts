export const DE_ESSER_PRESET = {
  frequency: 6000,
  qualityFactor: 1,
  threshold: -18,
  knee: 0,
  ratio: 2,
  attack: 0.003,
  release: 0.12,
} as const;

// Web Audio's compressor uses a 6 ms look-ahead. 
// Align the dry and removed band with it so the parallel signals do not comb-filter one another.
const COMPRESSOR_LOOKAHEAD_SECONDS = 0.006;
const BYPASS_SMOOTHING_SECONDS = 0.01;

export function createDeEsser(context: BaseAudioContext) {
  const input = context.createGain();
  const output = context.createGain();
  const dryDelay = context.createDelay();
  dryDelay.delayTime.value = COMPRESSOR_LOOKAHEAD_SECONDS;
  input.connect(dryDelay).connect(output);

  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = Math.min(DE_ESSER_PRESET.frequency, context.sampleRate / 2);
  band.Q.value = DE_ESSER_PRESET.qualityFactor;
  input.connect(band);

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = DE_ESSER_PRESET.threshold;
  compressor.knee.value = DE_ESSER_PRESET.knee;
  compressor.ratio.value = DE_ESSER_PRESET.ratio;
  compressor.attack.value = DE_ESSER_PRESET.attack;
  compressor.release.value = DE_ESSER_PRESET.release;

  // The hard-knee compressor automatically adds makeup gain. 
  // Cancel it so quiet sibilants remain unchanged instead of being boosted.
  const makeup = context.createGain();
  const makeupDb = 0.6 * -DE_ESSER_PRESET.threshold * (1 - 1 / DE_ESSER_PRESET.ratio);
  makeup.gain.value = Math.pow(10, -makeupDb / 20);

  const bandDelay = context.createDelay();
  bandDelay.delayTime.value = COMPRESSOR_LOOKAHEAD_SECONDS;
  const invert = context.createGain();
  invert.gain.value = -1;

  // Output = delayed original + (compressed band - delayed original band).
  // Both correction branches share one smoothed bypass gain.
  const correction = context.createGain();
  correction.gain.value = 0;
  band.connect(compressor).connect(makeup).connect(correction);
  band.connect(bandDelay).connect(invert).connect(correction);
  correction.connect(output);

  let enabled = false;
  return {
    input,
    output,
    setEnabled(next: boolean) {
      if (enabled === next) {
        return;
      }
      enabled = next;
      correction.gain.setTargetAtTime(next ? 1 : 0, context.currentTime, BYPASS_SMOOTHING_SECONDS);
    },
  };
}