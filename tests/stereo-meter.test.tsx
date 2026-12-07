import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MetersTab from '@/components/views/inspector/MetersTab';
import InspectorView from '@/components/views/InspectorView';
import { meterDb, meterPosition } from '@/utils/stereo-meter';

const sendLevels = (leftPeak: number, rightPeak = 0, leftClipped = false) => {
  window.dispatchEvent(new MessageEvent('message', {
    source: window,
    data: {
      type: 'YT_AUDIO_METER_LEVELS',
      payload: {
        left: { rms: 0.1, peak: leftPeak, clipped: leftClipped },
        right: { rms: 0, peak: rightPeak, clipped: false },
      },
    },
  }));
};

describe('stereo meter', () => {
  it('maps linear amplitudes to the -60 to +3 dBFS display', () => {
    expect(meterDb(0)).toBe(-60);
    expect(meterPosition(0.001)).toBeCloseTo(0);
    expect(meterPosition(1)).toBeCloseTo(60 / 63 * 100);
    expect(meterPosition(10 ** (3 / 20))).toBeCloseTo(100);
    expect(meterPosition(10)).toBe(100);
  });

  it('stops sampling while hidden and on unmount', () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('visible');
    const { unmount } = render(<MetersTab />);
    visibility.mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: false } }, '*');
    act(() => sendLevels(1, 0, true));
    expect(screen.getByRole('img', { name: 'L no clipping detected' })).toBeInTheDocument();
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: true } }, '*');
    unmount();
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: false } }, '*');
  });

  it('stops sampling on another inspector tab and resumes when returning', () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<InspectorView settings={{
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false,
      nightModeEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    }} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Meters' }));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: true } }, '*');
    fireEvent.click(screen.getByRole('tab', { name: 'Spectral' }));
    expect(postMessage).toHaveBeenCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: false } }, '*');
    fireEvent.click(screen.getByRole('tab', { name: 'Meters' }));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: true } }, '*');
  });

  it('reports an audio worklet initialization failure', () => {
    vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<MetersTab />);
    act(() => window.dispatchEvent(new MessageEvent('message', {
      source: window, data: { type: 'YT_AUDIO_METER_ERROR' },
    })));
    expect(screen.getByRole('alert')).toHaveTextContent('Stereo meter unavailable');
  });

  it('shows LUFS readings in a two-column text grid', () => {
    vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<MetersTab />);
    act(() => window.dispatchEvent(new MessageEvent('message', {
      source: window,
      data: {
        type: 'YT_AUDIO_METER_LEVELS',
        payload: {
          left: { rms: 0.1, peak: 0.2, clipped: false },
          right: { rms: 0.1, peak: 0.2, clipped: false },
          loudness: {
            momentary: -12.3,
            shortTerm: -13.1,
            integrated: -14.7,
            targetDelta: -0.7,
            range: 5.6,
          },
        },
      },
    })));

    expect(screen.getByRole('region', { name: 'LUFS loudness meter' })).toBeInTheDocument();
    expect(screen.getByTestId('loudness-grid')).toHaveClass('grid-cols-3');
    expect(screen.getByText('Momentary (M)')).toBeInTheDocument();
    expect(screen.getByText('-12.3')).toBeInTheDocument();
    expect(screen.getByText('-0.7')).toBeInTheDocument();
    expect(screen.getByText('5.6')).toBeInTheDocument();
  });
});
