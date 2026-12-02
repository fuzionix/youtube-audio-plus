import { describe, expect, it } from 'vitest';
import { getDeEsserEnabled, getEqValues, getMonoAudioEnabled, getNightModeEnabled, getPeakLimiterEnabled, getQualityFactor } from '@/utils/audio-settings';

describe('audio settings validation', () => {
  it('only enables night mode for an explicit boolean true', () => {
    expect(getNightModeEnabled({ nightModeEnabled: true })).toBe(true);
    for (const settings of [null, {}, { nightModeEnabled: false }, { nightModeEnabled: 'true' }, { nightModeEnabled: 1 }]) {
      expect(getNightModeEnabled(settings)).toBe(false);
    }
  });

  it('only enables mono audio for an explicit boolean true', () => {
    expect(getMonoAudioEnabled({ monoAudioEnabled: true })).toBe(true);
    for (const settings of [null, {}, { monoAudioEnabled: false }, { monoAudioEnabled: 'true' }, { monoAudioEnabled: 1 }]) {
      expect(getMonoAudioEnabled(settings)).toBe(false);
    }
  });

  it('defaults the peak limiter on unless explicitly disabled', () => {
    expect(getPeakLimiterEnabled({ peakLimiterEnabled: false })).toBe(false);
    for (const settings of [null, {}, { peakLimiterEnabled: true }, { peakLimiterEnabled: 'false' }, { peakLimiterEnabled: 0 }]) {
      expect(getPeakLimiterEnabled(settings)).toBe(true);
    }
  });

  it('only enables the de-esser for an explicit boolean true', () => {
    expect(getDeEsserEnabled({ deEsserEnabled: true })).toBe(true);
    for (const settings of [null, {}, { deEsserEnabled: false }, { deEsserEnabled: 'true' }, { deEsserEnabled: 1 }]) {
      expect(getDeEsserEnabled(settings)).toBe(false);
    }
  });

  it('accepts ten finite EQ values and rejects malformed settings', () => {
    const values = [-12, -6, -3, 0, 1, 2, 3, 6, 9, 12];
    expect(getEqValues({ eqValues: values })).toEqual(values);
    for (const settings of [null, {}, { eqValues: [0] }, { eqValues: [...values.slice(0, 9), NaN] }, { eqValues: [...values.slice(0, 9), '1'] }]) {
      expect(getEqValues(settings)).toEqual(Array(10).fill(0));
    }
  });

  it('accepts quality-factor boundaries and defaults invalid values', () => {
    expect(getQualityFactor({ qualityFactor: 0.1 })).toBe(0.1);
    expect(getQualityFactor({ qualityFactor: 5 })).toBe(5);
    for (const qualityFactor of [undefined, null, 0, 5.1, Infinity, NaN, '1']) {
      expect(getQualityFactor({ qualityFactor })).toBe(1);
    }
  });
});
