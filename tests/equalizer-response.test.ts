import { describe, expect, it } from 'vitest';
import { getEqualizerResponse } from '@/utils/equalizer-response';

describe('equalizer response', () => {
  it('is flat when every band is flat', () => {
    for (const frequency of [32, 500, 1000, 16000]) {
      expect(getEqualizerResponse(frequency, Array(10).fill(0), 1)).toBeCloseTo(0, 10);
    }
  });

  it('reflects boosts and cuts at the band center and Q controls their width', () => {
    const gains = Array(10).fill(0);
    gains[5] = 6;
    expect(getEqualizerResponse(1000, gains, 1)).toBeCloseTo(6, 8);
    expect(getEqualizerResponse(500, gains, 1)).toBeGreaterThan(getEqualizerResponse(500, gains, 5));
    gains[5] = -6;
    expect(getEqualizerResponse(1000, gains, 1)).toBeCloseTo(-6, 8);
  });
});
