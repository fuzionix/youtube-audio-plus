import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AudioPanel from '@/components/AudioPanel';
import type { ReactNode } from 'react';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
}));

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
    const settings = { eqValues: [10, 10, 8, 3, 0, 0, 0, 0, 0, 0], qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false };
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
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false },
    }, expect.any(Function));
  });

  it('toggles the de-esser immediately, persists it, and resets it', async () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const toggle = await screen.findByRole('switch', { name: 'De-Esser' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    vi.useFakeTimers();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_UPDATE', payload: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, '*');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  it('restores and synchronizes the toggle from storage', async () => {
    const addListener = vi.mocked(chrome.storage.onChanged.addListener);
    // Override the callback-style storage mock with an enabled saved setting.
    chrome.storage.sync.get = ((_keys: string[], callback: (value: object) => void) => callback({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: true },
    })) as typeof chrome.storage.sync.get;
    render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const toggle = await screen.findByRole('switch', { name: 'De-Esser' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    const listener = addListener.mock.calls[0][0];
    act(() => listener({ ytAudioSettings: { newValue: { eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false } } }, 'sync'));
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  it('merges a synchronized de-esser change into pending EQ settings', () => {
    vi.useFakeTimers();
    const addListener = vi.mocked(chrome.storage.onChanged.addListener);
    render(<AudioPanel />);
    fireEvent.change(screen.getByRole('slider', { name: 'Bass' }), { target: { value: '5' } });
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => addListener.mock.calls[0][0]({ ytAudioSettings: { newValue: {
      eqValues, qualityFactor: 2, deEsserEnabled: true,
    } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues, qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, expect.any(Function));
  });

  it('defaults the limiter on, applies and persists changes immediately, and resets it on', async () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const { unmount } = render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const limiter = await screen.findByRole('switch', { name: 'Peak Limiter' });
    expect(limiter).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Mono audio' })).toHaveAttribute('aria-checked', 'false');
    vi.useFakeTimers();
    fireEvent.click(limiter);
    expect(limiter).toHaveAttribute('aria-checked', 'false');
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_UPDATE', payload: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: false, monoAudioEnabled: false,
    } }, '*');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: false, monoAudioEnabled: false,
    } }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(limiter).toHaveAttribute('aria-checked', 'true');
    unmount();
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, expect.any(Function));
  });

  it('restores and merges a synchronized limiter change into pending EQ settings', () => {
    const addListener = vi.mocked(chrome.storage.onChanged.addListener);
    chrome.storage.sync.get = ((_keys: string[], callback: (value: object) => void) => callback({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2, peakLimiterEnabled: false },
    })) as typeof chrome.storage.sync.get;
    render(<AudioPanel />);
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole('slider', { name: 'Bass' }), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const limiter = screen.getByRole('switch', { name: 'Peak Limiter' });
    expect(limiter).toHaveAttribute('aria-checked', 'false');
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => addListener.mock.calls[0][0]({ ytAudioSettings: { newValue: {
      eqValues, qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    } } }, 'sync'));
    expect(limiter).toHaveAttribute('aria-checked', 'true');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues, qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, expect.any(Function));
  });

  it('restores, toggles, persists, synchronizes, and resets mono audio', async () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    chrome.storage.sync.get = ((_keys: string[], callback: (value: object) => void) => callback({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2, monoAudioEnabled: true },
    })) as typeof chrome.storage.sync.get;
    const { unmount } = render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const mono = await screen.findByRole('switch', { name: 'Mono audio' });
    expect(mono).toHaveAttribute('aria-checked', 'true');
    expect(mono).toHaveAccessibleDescription('Combine left and right channels for mono environments');
    vi.useFakeTimers();
    fireEvent.click(mono);
    expect(mono).toHaveAttribute('aria-checked', 'false');
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'YT_AUDIO_UPDATE', payload: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, '*');
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    act(() => listener({ ytAudioSettings: { newValue: {
      eqValues: Array(10).fill(0), qualityFactor: 2, monoAudioEnabled: true,
    } } }, 'sync'));
    expect(mono).toHaveAttribute('aria-checked', 'true');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: true,
    } }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(mono).toHaveAttribute('aria-checked', 'false');
    unmount();
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false,
    } }, expect.any(Function));
  });
});
