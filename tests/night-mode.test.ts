import { describe, expect, it, vi } from 'vitest';
import { createNightMode, NIGHT_MODE_PRESET } from '@/injected/night-mode';

class FakeNode {
  connect = vi.fn((destination: FakeNode) => destination);
}

class FakeGain extends FakeNode {
  gain = { value: 1, setTargetAtTime: vi.fn() };
}

describe('night mode', () => {
  it('compresses the full signal and crossfades an aligned bypass, off by default', () => {
    const gains: FakeGain[] = [];
    const compressor = Object.assign(new FakeNode(), {
      threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
    });
    const delay = Object.assign(new FakeNode(), { delayTime: { value: 0 } });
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
    const nightMode = createNightMode(context as unknown as BaseAudioContext);
    const [input, output, wet, dry] = gains;
    expect(compressor.threshold.value).toBeLessThan(-12);
    expect(compressor.ratio.value).toBeGreaterThan(1);
    expect(compressor.knee.value).toBe(NIGHT_MODE_PRESET.knee);
    expect(input.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.connect).toHaveBeenCalledWith(wet);
    expect(wet.connect).toHaveBeenCalledWith(output);
    expect(input.connect).toHaveBeenCalledWith(delay);
    expect(delay.delayTime.value).toBe(264 / 44100);
    expect(delay.connect).toHaveBeenCalledWith(dry);
    expect(dry.connect).toHaveBeenCalledWith(output);
    expect(wet.gain.value).toBe(0);
    expect(dry.gain.value).toBe(1);

    nightMode.setEnabled(false);
    nightMode.setEnabled(true);
    nightMode.setEnabled(true);
    nightMode.setEnabled(false);
    const outputGain = Math.pow(10, NIGHT_MODE_PRESET.outputGainDb / 20);
    expect(wet.gain.setTargetAtTime.mock.calls).toEqual([[outputGain, 3, 0.01], [0, 3, 0.01]]);
    expect(dry.gain.setTargetAtTime.mock.calls).toEqual([[0, 3, 0.01], [1, 3, 0.01]]);
  });
});
