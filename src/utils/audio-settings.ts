export const AUDIO_SETTINGS_KEY = 'ytAudioSettings';
export const EQ_FREQUENCIES = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
export const BASS_WEIGHTS = [1, 1, 0.8, 0.3, 0, 0, 0, 0, 0, 0];
export const TREBLE_WEIGHTS = [0, 0, 0, 0, 0, 0, 0.3, 0.8, 1, 1];
export const DEFAULT_QUALITY_FACTOR = 1.0;
export const MIN_QUALITY_FACTOR = 0.1;
export const MAX_QUALITY_FACTOR = 5;

export interface AudioSettings {
  eqValues: number[];
  qualityFactor: number;
  deEsserEnabled: boolean;
  peakLimiterEnabled: boolean;
  monoAudioEnabled: boolean;
  nightModeEnabled: boolean;
}

export function getNightModeEnabled(settings: unknown): boolean {
  return !!(settings && typeof settings === 'object' && 'nightModeEnabled' in settings &&
    settings.nightModeEnabled === true);
}

export function getMonoAudioEnabled(settings: unknown): boolean {
  return !!(settings && typeof settings === 'object' && 'monoAudioEnabled' in settings &&
    settings.monoAudioEnabled === true);
}

export function getDeEsserEnabled(settings: unknown): boolean {
  return !!(settings && typeof settings === 'object' && 'deEsserEnabled' in settings &&
    settings.deEsserEnabled === true);
}

// Old or malformed settings retain the existing default-on limiter behavior.
export function getPeakLimiterEnabled(settings: unknown): boolean {
  return !(settings && typeof settings === 'object' && 'peakLimiterEnabled' in settings &&
    settings.peakLimiterEnabled === false);
}

export function getQualityFactor(settings: unknown): number {
  if (settings && typeof settings === 'object' && 'qualityFactor' in settings &&
    typeof settings.qualityFactor === 'number' && Number.isFinite(settings.qualityFactor) &&
    settings.qualityFactor >= MIN_QUALITY_FACTOR && settings.qualityFactor <= MAX_QUALITY_FACTOR) {
    return settings.qualityFactor;
  }
  return DEFAULT_QUALITY_FACTOR;
}

export function getEqValues(settings: unknown): number[] {
  if (settings && typeof settings === 'object' && 'eqValues' in settings &&
    Array.isArray(settings.eqValues) && settings.eqValues.length === EQ_FREQUENCIES.length &&
    settings.eqValues.every((value: unknown) => typeof value === 'number' && Number.isFinite(value))) {
    return settings.eqValues;
  }
  return EQ_FREQUENCIES.map(() => 0);
}