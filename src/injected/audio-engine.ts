import { DEFAULT_QUALITY_FACTOR } from '../utils/audio-settings';
import { createDeEsser } from './de-esser';
import { createNightMode } from './night-mode';
import { createPeakLimiter } from './peak-limiter';
import type { StereoMeterLevels } from '../utils/stereo-meter';
import { SPECTRUM_FFT_SIZE, spectrumLevels } from '../utils/spectrum';

const SPECTRUM_INTERVAL_MS = 50;

interface MediaSourceState {
  node: MediaElementAudioSourceNode;
  connected: boolean;
  detachAfter?: number;
}

export class AudioEngine {
  private context: AudioContext;
  private sources: WeakMap<HTMLMediaElement, MediaSourceState>;
  private filters: BiquadFilterNode[];
  private preamp: GainNode;
  private deEsser: ReturnType<typeof createDeEsser>;
  private nightMode: ReturnType<typeof createNightMode>;
  private peakLimiter: ReturnType<typeof createPeakLimiter>;
  private output: GainNode;
  private attachedVideos: Map<HTMLMediaElement, MediaSourceState>;
  private boundResumeContext: () => void;
  private boundHandleVisibilityChange: () => void;
  private boundHandleMediaEvent: (event: Event) => void;
  private cleanupTimer: number | undefined;
  private enabled = false;
  private meterNode: AudioWorkletNode | undefined;
  private meterModule: Promise<void> | undefined;
  private meterGeneration = 0;
  private meterClipped = { left: false, right: false };
  private spectrumSplitter: ChannelSplitterNode | undefined;
  private spectrumTimer: number | undefined;

  private readonly frequencies = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  private readonly detachGraceMs = 1000;

  constructor() {
    console.log('[YouTube Audio Plus] Audio Engine Initialized');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.context = new AudioContextClass();
    this.sources = new WeakMap();
    this.filters = [];
    this.attachedVideos = new Map();

    // 1. Create Preamp (Gain)
    this.preamp = this.context.createGain();

    // 2. Create EQ Bands (Peaking Filters)
    this.filters = this.frequencies.map((freq) => {
      const filter = this.context.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = DEFAULT_QUALITY_FACTOR;
      filter.gain.value = 0;
      return filter;
    });

    // 3. Create acoustic processing stages
    this.deEsser = createDeEsser(this.context);
    this.nightMode = createNightMode(this.context);
    this.peakLimiter = createPeakLimiter(this.context);
    this.output = this.context.createGain();
    this.output.channelCount = 1;
    this.output.channelInterpretation = 'speakers';

    // 4. Connect the Chain
    this.preamp.connect(this.filters[0]);

    for (let i = 0; i < this.filters.length - 1; i++) {
      this.filters[i].connect(this.filters[i + 1]);
    }

    this.filters[this.filters.length - 1].connect(this.deEsser.input);
    this.deEsser.output.connect(this.nightMode.input);
    this.nightMode.output.connect(this.peakLimiter.input);
    this.peakLimiter.output.connect(this.output);
    this.output.connect(this.context.destination);

    // 5. Defensive resume handling for suspended contexts
    this.boundResumeContext = this.resumeContext.bind(this);
    this.boundHandleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.boundHandleMediaEvent = this.handleMediaEvent.bind(this);
    this.setupContextResilience();
  }

  private setupContextResilience() {
    // Tab becomes visible again
    document.addEventListener('visibilitychange', this.boundHandleVisibilityChange);

    window.addEventListener('focus', this.boundResumeContext);
    window.addEventListener('pointerdown', this.boundResumeContext);
    window.addEventListener('keydown', this.boundResumeContext);

    // React to native AudioContext state changes (e.g. OS-level interruptions)
    this.context.addEventListener('statechange', () => {
      console.log('[YouTube Audio Plus] AudioContext state changed:', this.context.state);
      if (this.context.state === 'suspended') {
        this.resumeContext();
      }
    });
  }

  private handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      this.resumeContext();
    }
  }

  private resumeContext() {
    if (this.context.state === 'suspended') {
      this.context.resume().catch((error) => {
        console.warn('[YouTube Audio Plus] Failed to resume AudioContext:', error);
      });
    }
  }

  public attach(video: HTMLMediaElement) {
    let source = this.sources.get(video);
    console.log('[YouTube Audio Plus] Attaching video:', video);
    if (source?.connected) {
      source.detachAfter = undefined;
      return;
    }

    try {
      if (!source) {
        source = {
          node: this.context.createMediaElementSource(video),
          connected: false,
        };
        // A media element can only have one source node, even after disconnect().
        this.sources.set(video, source);
        for (const type of ['play', 'pause', 'ended', 'volumechange', 'enterpictureinpicture', 'leavepictureinpicture']) {
          video.addEventListener(type, this.boundHandleMediaEvent);
        }
      }

      source.node.connect(this.enabled ? this.preamp : this.context.destination);
      source.connected = true;
      source.detachAfter = undefined;
      this.attachedVideos.set(video, source);

      this.resumeContext();
    } catch (error) {
      console.warn('[YouTube Audio Plus] Failed to attach to video:', error);
    }
  }

  private handleMediaEvent(event: Event) {
    const video = event.currentTarget;
    if (!(video instanceof HTMLMediaElement)) {
      return;
    }

    if (event.type === 'play' || event.type === 'enterpictureinpicture' ||
      (event.type === 'volumechange' && this.isAudible(video))) {
      this.attach(video);
    }
    this.resumeContext();
    this.releaseDetachedVideos();
  }

  private isAudible(video: HTMLMediaElement) {
    return !video.paused && !video.ended && !video.muted && video.volume > 0;
  }

  public releaseDetachedVideos() {
    if (this.cleanupTimer !== undefined) {
      window.clearTimeout(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }

    const now = performance.now();
    let nextCleanup = Infinity;
    for (const [video, source] of this.attachedVideos) {
      // DOM moves, detached playback and PiP must not interrupt the audio path.
      if (video.isConnected || this.isAudible(video) || document.pictureInPictureElement === video) {
        source.detachAfter = undefined;
        continue;
      }

      source.detachAfter ??= now + this.detachGraceMs;
      if (source.detachAfter <= now) {
        try {
          source.node.disconnect();
          source.connected = false;
          source.detachAfter = undefined;
          this.attachedVideos.delete(video);
          continue;
        } catch (error) {
          console.warn('[YouTube Audio Plus] Failed to disconnect video source:', error);
          source.detachAfter = now + this.detachGraceMs;
        }
      }
      nextCleanup = Math.min(nextCleanup, source.detachAfter);
    }

    if (nextCleanup !== Infinity) {
      this.cleanupTimer = window.setTimeout(() => this.releaseDetachedVideos(), nextCleanup - now);
    }
  }

  public setFilterGain(index: number, value: number) {
    if (this.filters[index]) {
      this.filters[index].gain.value = value;
    }
  }

  public setQualityFactor(value: number) {
    for (const filter of this.filters) {
      filter.Q.value = value;
    }
  }

  public setDeEsserEnabled(enabled: boolean) {
    this.deEsser.setEnabled(enabled);
  }

  public setPeakLimiterEnabled(enabled: boolean) {
    this.peakLimiter.setEnabled(enabled);
  }

  public setNightModeEnabled(enabled: boolean) {
    this.nightMode.setEnabled(enabled);
  }

  public setMonoAudioEnabled(enabled: boolean) {
    // Speakers downmix stereo to (L + R) / 2; the destination upmixes mono to both speakers.
    this.output.channelCountMode = enabled ? 'explicit' : 'max';
  }

  public setEnabled(enabled: boolean) {
    if (this.enabled === enabled) {
      return;
    }
    this.enabled = enabled;
    if (!enabled) {
      this.stopMeter();
      this.stopSpectrum();
    }

    // Keep each media source alive: recreating it would break playback.
    for (const source of this.attachedVideos.values()) {
      source.node.disconnect();
      source.node.connect(enabled ? this.preamp : this.context.destination);
    }
    this.resumeContext();
  }

  public setPreampGain(value: number) {
    this.preamp.gain.value = value;
  }

  /** Taps each processed output channel without adding it to playback. */
  public startSpectrum() {
    if (!this.enabled || this.spectrumSplitter) {
      return;
    }

    let splitter: ChannelSplitterNode | undefined;
    let connected = false;
    try {
      splitter = this.context.createChannelSplitter(2);
      const left = this.context.createAnalyser();
      const right = this.context.createAnalyser();
      for (const analyser of [left, right]) {
        analyser.fftSize = SPECTRUM_FFT_SIZE;
        analyser.smoothingTimeConstant = 0.3;
      }
      splitter.connect(left, 0);
      splitter.connect(right, 1);
      this.output.connect(splitter);
      connected = true;
      const leftBins = new Float32Array(left.frequencyBinCount);
      const rightBins = new Float32Array(right.frequencyBinCount);
      this.spectrumSplitter = splitter;
      this.spectrumTimer = window.setInterval(() => {
        if (this.context.state === 'running') {
          left.getFloatFrequencyData(leftBins);
          right.getFloatFrequencyData(rightBins);
        } else {
          leftBins.fill(-Infinity);
          rightBins.fill(-Infinity);
        }
        window.postMessage({
          type: 'YT_AUDIO_SPECTRUM_LEVELS',
          payload: spectrumLevels(leftBins, rightBins, this.context.sampleRate),
        }, '*');
      }, SPECTRUM_INTERVAL_MS);
    } catch (error) {
      if (splitter) {
        if (connected) {
          this.output.disconnect(splitter);
        }
        splitter.disconnect();
      }
      this.spectrumSplitter = undefined;
      console.error('[YouTube Audio Plus] Failed to start spectrum analyzer:', error);
      window.postMessage({ type: 'YT_AUDIO_SPECTRUM_ERROR' }, '*');
    }
  }

  public stopSpectrum() {
    if (this.spectrumTimer !== undefined) {
      window.clearInterval(this.spectrumTimer);
      this.spectrumTimer = undefined;
    }
    if (this.spectrumSplitter) {
      this.output.disconnect(this.spectrumSplitter);
      this.spectrumSplitter.disconnect();
      this.spectrumSplitter = undefined;
    }
  }

  /** Taps the processed output without altering the playback signal. */
  public async startMeter(moduleUrl: string) {
    if (!this.enabled || this.meterNode) {
      return;
    }
    const generation = ++this.meterGeneration;
    let node: AudioWorkletNode | undefined;
    let connected = false;
    try {
      if (!this.meterModule) {
        const loading = this.context.audioWorklet.addModule(moduleUrl);
        this.meterModule = loading;
        void loading.catch(() => {
          if (this.meterModule === loading) {
            this.meterModule = undefined;
          }
        });
      }
      await this.meterModule;
      if (generation !== this.meterGeneration || !this.enabled) {
        return;
      }

      node = new AudioWorkletNode(this.context, 'yt-audio-stereo-meter', {
        channelCount: 2,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
        outputChannelCount: [2],
      });
      node.port.onmessage = (event: MessageEvent<{
        left: { rms: number; peak: number };
        right: { rms: number; peak: number };
        loudness: StereoMeterLevels['loudness'];
      }>) => {
        const { left, right, loudness } = event.data;
        this.meterClipped.left ||= left.peak >= 1;
        this.meterClipped.right ||= right.peak >= 1;
        const levels: StereoMeterLevels = {
          left: { ...left, clipped: this.meterClipped.left },
          right: { ...right, clipped: this.meterClipped.right },
          loudness,
        };
        window.postMessage({ type: 'YT_AUDIO_METER_LEVELS', payload: levels }, '*');
      };
      node.onprocessorerror = () => {
        console.error('[YouTube Audio Plus] Stereo meter processor failed');
        this.stopMeter();
        window.postMessage({ type: 'YT_AUDIO_METER_ERROR' }, '*');
      };
      this.output.connect(node);
      connected = true;
      // The worklet outputs silence; connecting it keeps its analysis branch running.
      node.connect(this.context.destination);
      this.meterNode = node;
    } catch (error) {
      if (node) {
        if (connected) {
          this.output.disconnect(node);
        }
        node.disconnect();
        node.port.close();
      }
      if (generation === this.meterGeneration) {
        console.error('[YouTube Audio Plus] Failed to start stereo meter:', error);
        window.postMessage({ type: 'YT_AUDIO_METER_ERROR' }, '*');
      }
    }
  }

  public stopMeter() {
    this.meterGeneration++;
    if (this.meterNode) {
      this.output.disconnect(this.meterNode);
      this.meterNode.disconnect();
      this.meterNode.port.onmessage = null;
      this.meterNode.port.postMessage({ type: 'stop' });
      this.meterNode.port.close();
      this.meterNode = undefined;
    }
  }
}