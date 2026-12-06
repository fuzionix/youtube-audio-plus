import { describe, expect, it, vi } from 'vitest';

describe('stereo meter worklet', () => {
  it('accumulates RMS and every transient independently over the reporting interval', async () => {
    const postMessage = vi.fn();
    class FakeProcessor {
      port = { postMessage, onmessage: null as ((event: MessageEvent) => void) | null };
    }
    let Processor: (new () => { process: (inputs: Float32Array[][]) => boolean; port: FakeProcessor['port'] }) | undefined;
    vi.stubGlobal('AudioWorkletProcessor', FakeProcessor);
    vi.stubGlobal('sampleRate', 2560);
    vi.stubGlobal('registerProcessor', (_name: string, processor: typeof Processor) => {
      Processor = processor;
    });
    vi.resetModules();
    await import('@/injected/stereo-meter-worklet');
    if (!Processor) {
      throw new Error('Stereo meter processor was not registered');
    }
    const processor = new Processor();
    const left = new Float32Array(128).fill(0.5);
    const right = new Float32Array(128).fill(-0.25);
    left[7] = 1.2;
    processor.process([[left, right]]);
    expect(postMessage).not.toHaveBeenCalled();
    processor.process([[new Float32Array(128), new Float32Array(128)]]);

    const report = postMessage.mock.calls[0][0];
    expect(report.left.peak).toBeCloseTo(1.2);
    expect(report.left.rms).toBeCloseTo(Math.sqrt((127 * 0.25 + 1.2 ** 2) / 256));
    expect(report.right.peak).toBeCloseTo(0.25);
    expect(report.right.rms).toBeCloseTo(Math.sqrt(128 * 0.25 ** 2 / 256));
    processor.process([[]]);
    processor.process([[]]);
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      left: { peak: 0, rms: 0 },
      right: { peak: 0, rms: 0 },
    }));
    processor.port.onmessage?.({ data: { type: 'stop' } } as MessageEvent);
    expect(processor.process([[]])).toBe(false);
  });

  it('reports momentary, short-term, integrated loudness, delta, and range', async () => {
    const postMessage = vi.fn();
    class FakeProcessor {
      port = { postMessage, onmessage: null as ((event: MessageEvent) => void) | null };
    }
    let Processor: (new () => { process: (inputs: Float32Array[][]) => boolean }) | undefined;
    vi.stubGlobal('AudioWorkletProcessor', FakeProcessor);
    vi.stubGlobal('sampleRate', 1280);
    vi.stubGlobal('registerProcessor', (_name: string, processor: typeof Processor) => {
      Processor = processor;
    });
    vi.resetModules();
    await import('@/injected/stereo-meter-worklet');
    if (!Processor) {
      throw new Error('Stereo meter processor was not registered');
    }

    const processor = new Processor();
    const signal = new Float32Array(128).fill(0.1);
    for (let frame = 0; frame < 40; frame++) {
      processor.process([[signal, signal]]);
    }

    const { loudness } = postMessage.mock.calls.at(-1)?.[0] ?? {};
    expect(loudness.momentary).toBeTypeOf('number');
    expect(loudness.shortTerm).toBeTypeOf('number');
    expect(loudness.integrated).toBeTypeOf('number');
    expect(loudness.targetDelta).toBe(loudness.integrated + 14);
    expect(loudness.range).toBeGreaterThanOrEqual(0);
  });
});
