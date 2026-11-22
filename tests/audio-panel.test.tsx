import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AudioPanel from '@/components/AudioPanel';

const set = vi.fn();

beforeEach(() => {
  set.mockReset();
  vi.stubGlobal('chrome', {
    runtime: {},
    storage: {
      sync: {
        get: (_keys: string[], callback: (value: object) => void) => callback({
          ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2 },
        }),
        set,
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
});

describe('in-player audio panel', () => {
  it('posts changes immediately and persists only the latest settings after the debounce', () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    vi.useFakeTimers();
    render(<AudioPanel />);
    const bass = screen.getByRole('slider', { name: 'Bass' });
    fireEvent.change(bass, { target: { value: '5' } });
    fireEvent.change(bass, { target: { value: '10' } });
    const settings = { eqValues: [10, 10, 8, 3, 0, 0, 0, 0, 0, 0], qualityFactor: 2 };
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_UPDATE', payload: settings }, '*');
    act(() => vi.advanceTimersByTime(399));
    expect(set).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith({ ytAudioSettings: settings }, expect.any(Function));
  });

  it('flushes a reset when the panel unmounts', () => {
    vi.useFakeTimers();
    const { unmount } = render(<AudioPanel />);
    fireEvent.change(screen.getByRole('slider', { name: 'Bass' }), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    unmount();
    expect(set).toHaveBeenCalledWith({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 1 },
    }, expect.any(Function));
  });
});
