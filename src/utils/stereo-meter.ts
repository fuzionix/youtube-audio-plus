export interface MeterChannel {
  rms: number;
  peak: number;
  clipped: boolean;
}

export interface LoudnessLevels {
  momentary: number;
  shortTerm: number;
  integrated: number;
  targetDelta: number;
  range: number;
}

export interface StereoMeterLevels {
  left: MeterChannel;
  right: MeterChannel;
  loudness?: LoudnessLevels;
}

export const METER_MIN_DB = -60;
export const METER_MAX_DB = 3;

/** Returns the dBFS value of a linear amplitude, clamped to the displayed range. */
export function meterDb(amplitude: number): number {
  const db = amplitude > 0 ? 20 * Math.log10(amplitude) : METER_MIN_DB;
  return Math.max(METER_MIN_DB, Math.min(METER_MAX_DB, db));
}

/** Converts a linear audio amplitude to a position on the meter's dBFS scale. */
export function meterPosition(amplitude: number): number {
  return (meterDb(amplitude) - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB) * 100;
}
