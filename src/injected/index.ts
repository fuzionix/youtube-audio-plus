import { AudioEngine } from './audio-engine';
import { getDeEsserEnabled, getMonoAudioEnabled, getNightModeEnabled, getPeakLimiterEnabled, getQualityFactor } from '../utils/audio-settings';

console.log('[YouTube Audio Plus] Injected script loaded');

const engine = new AudioEngine();
let extensionEnabled = false;

// 1. Listen for messages from the React UI (Content Script)
window.addEventListener('message', (event) => {
  // Security check: ensure message is from the same window
  if (event.source !== window) {
    return;
  }

  if (event.data?.type === 'YT_AUDIO_ENABLED' && typeof event.data.payload?.enabled === 'boolean') {
    extensionEnabled = event.data.payload.enabled;
    engine.setEnabled(extensionEnabled);
    if (extensionEnabled) {
      attachToVideos();
    }
  }

  if (event.data?.type === 'YT_AUDIO_UPDATE') {
    const { eqValues } = event.data.payload ?? {};

    if (Array.isArray(eqValues)) {
      eqValues.forEach((gain: number, index: number) => {
        engine.setFilterGain(index, gain);
      });
    }
    engine.setQualityFactor(getQualityFactor(event.data.payload));
    engine.setDeEsserEnabled(getDeEsserEnabled(event.data.payload));
    engine.setNightModeEnabled(getNightModeEnabled(event.data.payload));
    engine.setPeakLimiterEnabled(getPeakLimiterEnabled(event.data.payload));
    engine.setMonoAudioEnabled(getMonoAudioEnabled(event.data.payload));
  }

  if (event.data?.type === 'YT_AUDIO_METER_CONFIG') {
    if (event.data.payload?.enabled === true && typeof event.data.payload.moduleUrl === 'string') {
      void engine.startMeter(event.data.payload.moduleUrl);
    } else if (event.data.payload?.enabled === false) {
      engine.stopMeter();
    }
  }

  if (event.data?.type === 'YT_AUDIO_SPECTRUM_CONFIG') {
    if (event.data.payload?.enabled === true) {
      engine.startSpectrum();
    } else if (event.data.payload?.enabled === false) {
      engine.stopSpectrum();
    }
  }
});

// 2. Observer to attach to existing and new videos
const attachToVideos = () => {
  if (!extensionEnabled) {
    return;
  }
  const videos = document.querySelectorAll('video');
  videos.forEach((v) => engine.attach(v));
};

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (!extensionEnabled || !(node instanceof Element) || !node.isConnected) {
        continue;
      }
      if (node instanceof HTMLVideoElement) {
        engine.attach(node);
      }
      node.querySelectorAll('video').forEach((video) => engine.attach(video));
    }
  }
  if (mutations.some((mutation) => mutation.removedNodes.length > 0)) {
    engine.releaseDetachedVideos();
  }
});

observer.observe(document.body, { childList: true, subtree: true });

// Initial attach
attachToVideos();

// 3. Notify Content Script that we are ready to receive settings
window.postMessage({ type: 'YT_AUDIO_PLUS_READY' }, '*');