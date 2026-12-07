import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import InspectorView from '@/components/views/InspectorView';
import SpectralTab from '@/components/views/inspector/SpectralTab';
import {
  SPECTRUM_FFT_SIZE,
  SPECTRUM_POINT_COUNT,
  spectrumFrequency,
  spectrumLevels,
  spectrumPosition,
} from '@/utils/spectrum';

const sendSpectrum = (payload: unknown, source: Window | null = window) => {
  window.dispatchEvent(new MessageEvent('message', {
    source,
    data: { type: 'YT_AUDIO_SPECTRUM_LEVELS', payload },
  }));
};

describe('real-time spectrum', () => {
  it('uses a logarithmic 20 Hz to 20 kHz axis', () => {
    expect(spectrumPosition(20)).toBeCloseTo(0);
    expect(spectrumPosition(200)).toBeCloseTo(1 / 3);
    expect(spectrumPosition(2000)).toBeCloseTo(2 / 3);
    expect(spectrumPosition(20000)).toBeCloseTo(1);
    expect(spectrumFrequency(1)).toBeCloseTo(20000);
  });

  it('retains the stronger channel, calibrates sine levels, and clamps silence', () => {
    const left = new Float32Array(SPECTRUM_FFT_SIZE / 2).fill(-Infinity);
    const right = new Float32Array(SPECTRUM_FFT_SIZE / 2).fill(-Infinity);
    const sampleRate = 48000;
    const toneBin = Math.round(1000 * SPECTRUM_FFT_SIZE / sampleRate);
    right[toneBin] = 20 * Math.log10(0.42 / 2);
    const levels = spectrumLevels(left, right, sampleRate);
    const toneIndex = Math.round(spectrumPosition(1000) * (SPECTRUM_POINT_COUNT - 1));
    expect(levels[toneIndex]).toBeCloseTo(0, 3);
    expect(levels[0]).toBe(-80);
    expect(levels.at(-1)).toBe(-80);
    expect(levels).toHaveLength(SPECTRUM_POINT_COUNT);
  });

  it('leaves frequencies above Nyquist at the floor', () => {
    const bins = new Float32Array(SPECTRUM_FFT_SIZE / 2).fill(-30);
    const levels = spectrumLevels(bins, bins, 32000);
    expect(levels.at(-1)).toBe(-80);
    expect(levels[Math.round(spectrumPosition(1000) * (SPECTRUM_POINT_COUNT - 1))]).toBeGreaterThan(-30);
  });

  it('draws incoming values as a smooth curve with a gradient area and ignores malformed messages', () => {
    vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<SpectralTab />);
    expect(screen.getByRole('img', { name: /20 Hz to 20 kHz and -80 to 0 dBFS/ })).toBeInTheDocument();
    const line = screen.getByTestId('spectrum-line');
    const area = screen.getByTestId('spectrum-area');
    const silentPath = line.getAttribute('d');
    act(() => sendSpectrum(Array(SPECTRUM_POINT_COUNT).fill(-40)));
    expect(line.getAttribute('d')).not.toBe(silentPath);
    expect(line.getAttribute('d')).toMatch(/^M.*C/);
    expect(area.getAttribute('d')).toContain(line.getAttribute('d'));
    expect(area).toHaveAttribute('fill', expect.stringMatching(/^url\(#spectrum-fill-/));
    const validPath = line.getAttribute('d');
    act(() => sendSpectrum([1, 2]));
    act(() => sendSpectrum(Array(SPECTRUM_POINT_COUNT).fill(NaN)));
    act(() => sendSpectrum(Array(SPECTRUM_POINT_COUNT).fill(-20), null));
    expect(line.getAttribute('d')).toBe(validPath);
  });

  it('requests data only while visible and on the spectral tab', () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const { unmount } = render(<InspectorView settings={{
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false,
      nightModeEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    }} />);
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: true } }, '*');
    const silentPath = screen.getByTestId('spectrum-line').getAttribute('d');
    act(() => sendSpectrum(Array(SPECTRUM_POINT_COUNT).fill(-40)));
    expect(screen.getByTestId('spectrum-line').getAttribute('d')).not.toBe(silentPath);
    visibility.mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: false } }, '*');
    expect(screen.getByTestId('spectrum-line').getAttribute('d')).toBe(silentPath);
    act(() => sendSpectrum(Array(SPECTRUM_POINT_COUNT).fill(-20)));
    expect(screen.getByTestId('spectrum-line').getAttribute('d')).toBe(silentPath);
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: true } }, '*');
    fireEvent.click(screen.getByRole('tab', { name: 'Meters' }));
    expect(postMessage).toHaveBeenCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: false } }, '*');
    fireEvent.click(screen.getByRole('tab', { name: 'Spectral' }));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: true } }, '*');
    unmount();
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: false } }, '*');
  });

  it('reports analyzer failures', () => {
    vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<SpectralTab />);
    act(() => window.dispatchEvent(new MessageEvent('message', {
      source: window, data: { type: 'YT_AUDIO_SPECTRUM_ERROR' },
    })));
    expect(screen.getByRole('alert')).toHaveTextContent('Real-time analyzer unavailable');
  });
});
