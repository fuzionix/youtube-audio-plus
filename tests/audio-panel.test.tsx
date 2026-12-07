import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AudioPanel from '@/components/AudioPanel';
import { LocaleContext } from '@/utils/i18n';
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
  it('inspects the signal chain and reflects synchronized audio settings', () => {
    render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Open audio inspector' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Topology' }));

    const chain = screen.getByRole('list');
    expect(within(chain).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Source', 'Preamp', 'Equalizer', 'De-Esser', 'Night mode', 'Peak Limiter', 'Output',
    ]);
    const source = within(chain).getByRole('button', { name: 'Source' });
    const equalizer = within(chain).getByRole('button', { name: 'Equalizer' });
    expect(source).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Audio from the YouTube video element.');

    fireEvent.click(equalizer);
    expect(source).toHaveAttribute('aria-pressed', 'false');
    expect(equalizer).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Quality Factor: 2');
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('32 Hz0 dB');

    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    act(() => listener({ ytAudioSettings: { newValue: {
      eqValues: [3, ...Array(9).fill(0)], qualityFactor: 3, deEsserEnabled: true,
      nightModeEnabled: true, peakLimiterEnabled: false, monoAudioEnabled: true,
    } } }, 'sync'));
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Quality Factor: 3');
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('32 Hz3 dB');

    fireEvent.click(within(chain).getByRole('button', { name: 'De-Esser' }));
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Enabled');
    fireEvent.click(within(chain).getByRole('button', { name: 'Night mode' }));
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Enabled');
    fireEvent.click(within(chain).getByRole('button', { name: 'Peak Limiter' }));
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Bypassed');
    fireEvent.click(within(chain).getByRole('button', { name: 'Output' }));
    expect(screen.getByRole('region', { name: 'Node inspector' })).toHaveTextContent('Mono output');
  });

  it('localizes the topology and selected node details', () => {
    render(<LocaleContext.Provider value="zh-Hant"><AudioPanel /></LocaleContext.Provider>);
    fireEvent.click(screen.getByRole('button', { name: '開啟音訊檢視器' }));
    fireEvent.click(screen.getByRole('tab', { name: '拓撲' }));
    expect(screen.getByRole('region', { name: '訊號鏈' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('list')).getByRole('button', { name: '輸出' }));
    expect(screen.getByRole('region', { name: '節點檢視' })).toHaveTextContent('原始聲道');
  });

  it('opens the inspector on demand and keeps the mini HUD while switching tabs', () => {
    render(<AudioPanel />);

    expect(screen.queryByRole('tablist', { name: 'Inspector' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open audio inspector' }));

    expect(screen.getByRole('region', { name: 'Audio overview' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Spectral' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toHaveLength(4);

    fireEvent.click(screen.getByRole('tab', { name: 'Meters' }));
    expect(screen.getByRole('tab', { name: 'Meters' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Spectral' }));
    expect(screen.getByRole('tab', { name: 'Spectral' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'Audio overview' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'yt-audio-inspector-spectral-tab');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('tablist', { name: 'Inspector' })).not.toBeInTheDocument();
  });

  it('toggles night mode immediately, persists it, and resets it off', async () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const { unmount } = render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const toggle = await screen.findByRole('switch', { name: 'Night mode' });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription('Reduce the gap between quiet dialogue and loud effects');
    vi.useFakeTimers();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: 'YT_AUDIO_UPDATE',
      payload: expect.objectContaining({ nightModeEnabled: true }),
    }, '*');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: expect.objectContaining({ nightModeEnabled: true }),
    }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(toggle).not.toBeChecked();
    unmount();
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: expect.objectContaining({ nightModeEnabled: false }),
    }, expect.any(Function));
  });

  it('restores night mode and merges synchronized changes into pending EQ edits', async () => {
    chrome.storage.sync.get = ((_keys: string[], callback: (value: object) => void) => callback({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2, nightModeEnabled: true },
    })) as typeof chrome.storage.sync.get;
    render(<AudioPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Acoustic Processing' }));
    const toggle = await screen.findByRole('switch', { name: 'Night mode' });
    expect(toggle).toBeChecked();
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    act(() => listener({ ytAudioSettings: { newValue: {
      eqValues: Array(10).fill(0), qualityFactor: 2, nightModeEnabled: false,
    } } }, 'sync'));
    expect(toggle).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole('slider', { name: 'Bass' }), { target: { value: '5' } });
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => listener({ ytAudioSettings: { newValue: {
      eqValues, qualityFactor: 2, nightModeEnabled: true,
    } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: expect.objectContaining({ eqValues, nightModeEnabled: true }),
    }, expect.any(Function));
  });

  it('posts changes immediately and persists only the latest settings after the debounce', () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    vi.useFakeTimers();
    render(<AudioPanel />);
    const bass = screen.getByRole('slider', { name: 'Bass' });
    fireEvent.change(bass, { target: { value: '5' } });
    fireEvent.change(bass, { target: { value: '10' } });
    const settings = { eqValues: [10, 10, 8, 3, 0, 0, 0, 0, 0, 0], qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false };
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
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false },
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
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } }, '*');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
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
      eqValues, qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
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
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: false, monoAudioEnabled: false, nightModeEnabled: false,
    } }, '*');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: false, monoAudioEnabled: false, nightModeEnabled: false,
    } }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(limiter).toHaveAttribute('aria-checked', 'true');
    unmount();
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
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
      eqValues, qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } } }, 'sync'));
    expect(limiter).toHaveAttribute('aria-checked', 'true');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues, qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } }, expect.any(Function));
  });

  it('restores, toggles, persists, synchronizes, and resets mono audio', async () => {
    const postMessage = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    chrome.storage.sync.get = ((_keys: string[], callback: (value: object) => void) => callback({
      ytAudioSettings: { eqValues: Array(10).fill(0), qualityFactor: 2, monoAudioEnabled: true, nightModeEnabled: false },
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
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } }, '*');
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    act(() => listener({ ytAudioSettings: { newValue: {
      eqValues: Array(10).fill(0), qualityFactor: 2, monoAudioEnabled: true, nightModeEnabled: false,
    } } }, 'sync'));
    expect(mono).toHaveAttribute('aria-checked', 'true');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: true, nightModeEnabled: false,
    } }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(mono).toHaveAttribute('aria-checked', 'false');
    unmount();
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: Array(10).fill(0), qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } }, expect.any(Function));
  });
});
