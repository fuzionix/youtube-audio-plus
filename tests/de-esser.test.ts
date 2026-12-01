import { describe, expect, it, vi } from 'vitest';
import { createDeEsser, DE_ESSER_PRESET } from '@/injected/de-esser';

class FakeNode {
  connect = vi.fn((destination: FakeNode) => destination);
}

class FakeGain extends FakeNode {
  gain = { value: 1, setTargetAtTime: vi.fn() };
}

class FakeFilter extends FakeNode {
  type = '';
  frequency = { value: 0 };
  Q = { value: 0 };
}

class FakeCompressor extends FakeNode {
  threshold = { value: 0 };
  knee = { value: 0 };
  ratio = { value: 0 };
  attack = { value: 0 };
  release = { value: 0 };
}

class FakeDelay extends FakeNode {
  delayTime = { value: 0 };
}

describe('de-esser graph', () => {
  it('aligns the dry and correction paths, compensates makeup, and smooths bypass changes', () => {
    const gains: FakeGain[] = [];
    const delays: FakeDelay[] = [];
    const filter = new FakeFilter();
    const compressor = new FakeCompressor();
    const context = {
      sampleRate: 48000,
      currentTime: 3,
      createGain: () => {
        const gain = new FakeGain();
        gains.push(gain);
        return gain;
      },
      createDelay: () => {
        const delay = new FakeDelay();
        delays.push(delay);
        return delay;
      },
      createBiquadFilter: () => filter,
      createDynamicsCompressor: () => compressor,
    };
    const effect = createDeEsser(context as unknown as BaseAudioContext);
    const [input, output, makeup, invert, correction] = gains;
    const [dryDelay, bandDelay] = delays;
    expect(dryDelay.delayTime.value).toBe(0.006);
    expect(bandDelay.delayTime.value).toBe(0.006);
    expect(input.connect).toHaveBeenCalledWith(dryDelay);
    expect(dryDelay.connect).toHaveBeenCalledWith(output);
    expect(input.connect).toHaveBeenCalledWith(filter);
    expect(filter.type).toBe('bandpass');
    expect(filter.frequency.value).toBe(DE_ESSER_PRESET.frequency);
    expect(filter.Q.value).toBe(DE_ESSER_PRESET.qualityFactor);
    expect(filter.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.connect).toHaveBeenCalledWith(makeup);
    expect(makeup.gain.value).toBeCloseTo(Math.pow(10, -5.4 / 20));
    expect(filter.connect).toHaveBeenCalledWith(bandDelay);
    expect(bandDelay.connect).toHaveBeenCalledWith(invert);
    expect(invert.gain.value).toBe(-1);
    expect(invert.connect).toHaveBeenCalledWith(correction);
    expect(makeup.connect).toHaveBeenCalledWith(correction);
    expect(correction.connect).toHaveBeenCalledWith(output);
    expect(correction.gain.value).toBe(0);
    expect(compressor.ratio.value).toBe(DE_ESSER_PRESET.ratio);
    expect(compressor.threshold.value).toBe(DE_ESSER_PRESET.threshold);

    effect.setEnabled(true);
    effect.setEnabled(true);
    effect.setEnabled(false);
    expect(correction.gain.setTargetAtTime.mock.calls).toEqual([[1, 3, 0.01], [0, 3, 0.01]]);
  });
});