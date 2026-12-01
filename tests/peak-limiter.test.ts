import { describe, expect, it, vi } from 'vitest';
import { createPeakLimiter, PEAK_LIMITER_PRESET } from '@/injected/peak-limiter';

class FakeNode {
  connect = vi.fn((destination: FakeNode) => destination);
}

class FakeGain extends FakeNode {
  gain = { value: 1, setTargetAtTime: vi.fn() };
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

describe('peak limiter graph', () => {
  it('uses a hard knee and aligned, smoothly switchable bypass', () => {
    const gains: FakeGain[] = [];
    const compressor = new FakeCompressor();
    const delay = new FakeDelay();
    const context = {
      currentTime: 3,
      sampleRate: 44100,
      createGain: () => {
        const gain = new FakeGain();
        gains.push(gain);
        return gain;
      },
      createDynamicsCompressor: () => compressor,
      createDelay: () => delay,
    };
    const limiter = createPeakLimiter(context as unknown as BaseAudioContext);
    const [input, output, makeup, wet, dry] = gains;
    expect(compressor.threshold.value).toBe(PEAK_LIMITER_PRESET.threshold);
    expect(compressor.knee.value).toBe(0);
    expect(compressor.ratio.value).toBe(20);
    expect(compressor.attack.value).toBe(0);
    expect(compressor.release.value).toBe(PEAK_LIMITER_PRESET.release);
    expect(makeup.gain.value).toBeCloseTo(Math.pow(10, -0.6 * 0.5 * (1 - 1 / 20) / 20));
    expect(input.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.connect).toHaveBeenCalledWith(makeup);
    expect(makeup.connect).toHaveBeenCalledWith(wet);
    expect(wet.connect).toHaveBeenCalledWith(output);
    expect(input.connect).toHaveBeenCalledWith(delay);
    expect(delay.delayTime.value).toBe(264 / 44100);
    expect(delay.connect).toHaveBeenCalledWith(dry);
    expect(dry.connect).toHaveBeenCalledWith(output);
    expect(wet.gain.value).toBe(1);
    expect(dry.gain.value).toBe(0);

    limiter.setEnabled(true);
    limiter.setEnabled(false);
    limiter.setEnabled(false);
    limiter.setEnabled(true);
    expect(wet.gain.setTargetAtTime.mock.calls).toEqual([[0, 3, 0.01], [1, 3, 0.01]]);
    expect(dry.gain.setTargetAtTime.mock.calls).toEqual([[1, 3, 0.01], [0, 3, 0.01]]);
  });
});