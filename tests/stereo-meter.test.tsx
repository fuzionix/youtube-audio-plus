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
    render(<InspectorView />);
    fireEvent.click(screen.getByRole('tab', { name: 'Spectral' }));
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: false } }, '*');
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
});
