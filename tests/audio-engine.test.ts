import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '@/injected/audio-engine';
import { NIGHT_MODE_PRESET } from '@/injected/night-mode';

class FakeNode {
  connect = vi.fn((destination: FakeNode) => destination);
  disconnect = vi.fn();
}

class FakeGain extends FakeNode {
  gain = { value: 1, setTargetAtTime: vi.fn() };
  channelCount = 2;
  channelCountMode = 'max';
  channelInterpretation = 'speakers';
}

class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  smoothingTimeConstant = 0;
  get frequencyBinCount() { return this.fftSize / 2; }
  getFloatFrequencyData = vi.fn((bins: Float32Array) => bins.fill(-Infinity));
}

class FakeAudioContext {
  static latest: FakeAudioContext;
  sampleRate = 48000;
  currentTime = 3;
  state = 'running';
  destination = new FakeNode();
  gains: FakeGain[] = [];
  source = new FakeNode();
  audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
  splitters: FakeNode[] = [];
  analysers: FakeAnalyser[] = [];
  createMediaElementSource = vi.fn(() => this.source);
  addEventListener = vi.fn();
  createGain = () => {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  };
  createBiquadFilter = () => Object.assign(new FakeNode(), {
    type: '', frequency: { value: 0 }, Q: { value: 0 }, gain: { value: 0 },
  });
  createDynamicsCompressor = () => Object.assign(new FakeNode(), {
    threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
  });
  createDelay = () => Object.assign(new FakeNode(), { delayTime: { value: 0 } });
  createChannelSplitter = () => {
    const splitter = new FakeNode();
    this.splitters.push(splitter);
    return splitter;
  };
  createAnalyser = () => {
    const analyser = new FakeAnalyser();
    this.analysers.push(analyser);
    return analyser;
  };

  constructor() {
    FakeAudioContext.latest = this;
  }
}

class FakeWorklet extends FakeNode {
  static latest: FakeWorklet;
  port = { onmessage: null as ((event: MessageEvent) => void) | null, postMessage: vi.fn(), close: vi.fn() };
  onprocessorerror: (() => void) | null = null;
  constructor() {
    super();
    FakeWorklet.latest = this;
  }
}

describe('audio engine limiter integration', () => {
  it('switches the limiter without disconnecting or recreating a media source', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    const video = document.createElement('video');
    engine.attach(video);
    expect(context.source.connect).toHaveBeenLastCalledWith(context.destination);
    engine.setEnabled(true);
    expect(context.source.connect).toHaveBeenLastCalledWith(context.gains[0]);
    const disconnects = context.source.disconnect.mock.calls.length;

    engine.setPeakLimiterEnabled(false);
    engine.setPeakLimiterEnabled(true);
    expect(context.gains[13].gain.setTargetAtTime.mock.calls).toEqual([[0, 3, 0.01], [1, 3, 0.01]]);
    expect(context.gains[14].gain.setTargetAtTime.mock.calls).toEqual([[1, 3, 0.01], [0, 3, 0.01]]);
    expect(context.source.disconnect).toHaveBeenCalledTimes(disconnects);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1);

    engine.setEnabled(false);
    expect(context.source.connect).toHaveBeenLastCalledWith(context.destination);
    engine.setEnabled(true);
    engine.attach(video);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1);
  });

  it('places night mode between the de-esser and limiter and switches without reconnecting the source', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    const video = document.createElement('video');
    engine.setEnabled(true);
    engine.attach(video);
    const disconnects = context.source.disconnect.mock.calls.length;
    expect(context.gains[2].connect).toHaveBeenCalledWith(context.gains[6]);
    expect(context.gains[7].connect).toHaveBeenCalledWith(context.gains[10]);
    engine.setNightModeEnabled(true);
    engine.setNightModeEnabled(false);
    const nightModeOutputGain = Math.pow(10, NIGHT_MODE_PRESET.outputGainDb / 20);
    expect(context.gains[8].gain.setTargetAtTime.mock.calls).toEqual([[nightModeOutputGain, 3, 0.01], [0, 3, 0.01]]);
    expect(context.gains[9].gain.setTargetAtTime.mock.calls).toEqual([[0, 3, 0.01], [1, 3, 0.01]]);
    expect(context.source.disconnect).toHaveBeenCalledTimes(disconnects);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1);
  });

  it('switches mono downmixing without reconnecting the media source', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    const video = document.createElement('video');
    engine.setEnabled(true);
    engine.attach(video);
    const output = context.gains[context.gains.length - 1];
    expect(output.connect).toHaveBeenCalledWith(context.destination);
    expect(output.channelCount).toBe(1);
    expect(output.channelInterpretation).toBe('speakers');
    expect(output.channelCountMode).toBe('max');

    engine.setMonoAudioEnabled(true);
    expect(output.channelCountMode).toBe('explicit');
    engine.setEnabled(false);
    expect(context.source.connect).toHaveBeenLastCalledWith(context.destination);
    engine.setEnabled(true);
    expect(context.source.connect).toHaveBeenLastCalledWith(context.gains[0]);
    expect(output.channelCountMode).toBe('explicit');
    const disconnects = context.source.disconnect.mock.calls.length;
    engine.setMonoAudioEnabled(false);
    expect(output.channelCountMode).toBe('max');
    expect(context.source.disconnect).toHaveBeenCalledTimes(disconnects);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1);
  });

  it('taps and disconnects the meter without disturbing playback, and latches clipping until reset', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AudioWorkletNode', FakeWorklet);
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    engine.setEnabled(true);
    const video = document.createElement('video');
    engine.attach(video);
    const disconnects = context.source.disconnect.mock.calls.length;
    await engine.startMeter('meter.js');
    const meter = FakeWorklet.latest;
    const output = context.gains[context.gains.length - 1];
    expect(output.connect).toHaveBeenCalledWith(meter);
    expect(meter.connect).toHaveBeenCalledWith(context.destination);
    expect(context.audioWorklet.addModule).toHaveBeenCalledWith('meter.js');
    const send = (peak: number) => meter.port.onmessage?.({
      data: { left: { rms: 0, peak }, right: { rms: 0, peak: 0 } },
    } as MessageEvent);
    send(0.999);
    expect(postMessage).toHaveBeenLastCalledWith({
      type: 'YT_AUDIO_METER_LEVELS',
      payload: expect.objectContaining({ left: { rms: 0, peak: 0.999, clipped: false } }),
    }, '*');
    send(1);
    send(0);
    expect(postMessage).toHaveBeenLastCalledWith({
      type: 'YT_AUDIO_METER_LEVELS',
      payload: expect.objectContaining({ left: { rms: 0, peak: 0, clipped: true } }),
    }, '*');
    engine.stopMeter();
    expect(output.disconnect).toHaveBeenCalledWith(meter);
    expect(meter.disconnect).toHaveBeenCalled();
    expect(meter.port.postMessage).toHaveBeenCalledWith({ type: 'stop' });
    expect(meter.port.close).toHaveBeenCalled();
    expect(context.source.disconnect).toHaveBeenCalledTimes(disconnects);

    await engine.startMeter('meter.js');
    const restartedMeter = FakeWorklet.latest;
    const sendAfterRestart = () => restartedMeter.port.onmessage?.({
      data: { left: { rms: 0, peak: 0 }, right: { rms: 0, peak: 0 } },
    } as MessageEvent);
    sendAfterRestart();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: 'YT_AUDIO_METER_LEVELS',
      payload: expect.objectContaining({ left: { rms: 0, peak: 0, clipped: true } }),
    }, '*');
    engine.stopMeter();
    expect(context.audioWorklet.addModule).toHaveBeenCalledTimes(1);
  });

  it('does not connect a meter if it is stopped while the worklet loads', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AudioWorkletNode', FakeWorklet);
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    let finishLoading: () => void = () => {};
    context.audioWorklet.addModule.mockReturnValue(new Promise<void>((resolve) => { finishLoading = resolve; }));
    engine.setEnabled(true);
    const start = engine.startMeter('meter.js');
    engine.stopMeter();
    finishLoading();
    await start;
    expect(context.gains[context.gains.length - 1].connect).toHaveBeenCalledTimes(1);
  });

  it('disconnects and reports a processor failure', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AudioWorkletNode', FakeWorklet);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const engine = new AudioEngine();
    engine.setEnabled(true);
    await engine.startMeter('meter.js');
    const meter = FakeWorklet.latest;
    meter.onprocessorerror?.();
    expect(meter.disconnect).toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith({ type: 'YT_AUDIO_METER_ERROR' }, '*');
  });

  it('samples both processed channels and disconnects the analyzer without affecting playback', () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const engine = new AudioEngine();
    const context = FakeAudioContext.latest;
    engine.setEnabled(true);
    engine.attach(document.createElement('video'));
    const output = context.gains[context.gains.length - 1];
    const sourceDisconnects = context.source.disconnect.mock.calls.length;
    engine.startSpectrum();
    engine.startSpectrum();
    const splitter = context.splitters[0];
    expect(context.splitters).toHaveLength(1);
    expect(output.connect).toHaveBeenCalledWith(splitter);
    expect(splitter.connect).toHaveBeenCalledWith(context.analysers[0], 0);
    expect(splitter.connect).toHaveBeenCalledWith(context.analysers[1], 1);
    expect(context.analysers[0].fftSize).toBe(8192);
    vi.advanceTimersByTime(50);
    expect(postMessage).toHaveBeenCalledWith({
      type: 'YT_AUDIO_SPECTRUM_LEVELS', payload: Array(241).fill(-80),
    }, '*');
    engine.stopSpectrum();
    expect(output.disconnect).toHaveBeenCalledWith(splitter);
    expect(splitter.disconnect).toHaveBeenCalled();
    expect(context.source.disconnect).toHaveBeenCalledTimes(sourceDisconnects);
    postMessage.mockClear();
    vi.advanceTimersByTime(100);
    expect(postMessage).not.toHaveBeenCalled();
    engine.startSpectrum();
    engine.setEnabled(false);
    expect(context.splitters[1].disconnect).toHaveBeenCalled();
  });

  it('reports spectrum initialization failures', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const engine = new AudioEngine();
    engine.setEnabled(true);
    vi.spyOn(FakeAudioContext.latest, 'createAnalyser').mockImplementation(() => { throw new Error('unavailable'); });
    engine.startSpectrum();
    expect(postMessage).toHaveBeenCalledWith({ type: 'YT_AUDIO_SPECTRUM_ERROR' }, '*');
  });
});