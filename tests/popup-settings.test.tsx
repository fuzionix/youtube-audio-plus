import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PopupSettings from '@/components/popup/PopupSettings';

const get = vi.fn();
const set = vi.fn();
const initialSettings = { eqValues: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false };

beforeEach(() => {
  get.mockReset().mockResolvedValue({ ytAudioSettings: initialSettings });
  set.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('chrome', {
    storage: {
      sync: { get, set },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
});

describe('popup audio settings', () => {
  it('preserves synchronized night mode through popup edits and resets it', async () => {
    get.mockResolvedValue({ ytAudioSettings: { ...initialSettings, nightModeEnabled: true } });
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: expect.objectContaining({ nightModeEnabled: true }),
    });

    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, nightModeEnabled: false } } }, 'sync'));
    fireEvent.change(bass, { target: { value: '6' } });
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: expect.objectContaining({ nightModeEnabled: false }),
    });

    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, nightModeEnabled: true } } }, 'sync'));
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, nightModeEnabled: true } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('shows saved acoustic settings in a collapsible section and persists changes', async () => {
    let stored = { ...initialSettings, eqValues: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: false, monoAudioEnabled: true, nightModeEnabled: false };
    get.mockImplementation(() => Promise.resolve({ ytAudioSettings: stored }));
    set.mockImplementation((items: { ytAudioSettings: typeof initialSettings }) => {
      stored = items.ytAudioSettings;
      return Promise.resolve();
    });
    const { unmount } = render(<PopupSettings onBack={vi.fn()} />);
    await screen.findByRole('slider', { name: /^Bass\b/ });
    const summary = screen.getByText('Acoustic Processing');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(summary);

    const deEsser = screen.getByRole('switch', { name: 'De-Esser' });
    const limiter = screen.getByRole('switch', { name: 'Peak Limiter' });
    const mono = screen.getByRole('switch', { name: 'Mono audio' });
    expect(deEsser).toBeChecked();
    expect(limiter).not.toBeChecked();
    expect(mono).toBeChecked();
    expect(mono).toHaveAccessibleDescription('Combine left and right channels for mono environments');

    vi.useFakeTimers();
    fireEvent.click(deEsser);
    fireEvent.click(limiter);
    fireEvent.click(mono);
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], qualityFactor: 2, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } });
    unmount();

    vi.useRealTimers();
    render(<PopupSettings onBack={vi.fn()} />);
    await screen.findByRole('slider', { name: /^Bass\b/ });
    fireEvent.click(screen.getByText('Acoustic Processing'));
    expect(screen.getByRole('switch', { name: 'De-Esser' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Peak Limiter' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Mono audio' })).not.toBeChecked();
  });

  it('merges synchronized acoustic changes while preserving pending switch edits, and resets the switches', async () => {
    render(<PopupSettings onBack={vi.fn()} />);
    await screen.findByRole('slider', { name: /^Bass\b/ });
    fireEvent.click(screen.getByText('Acoustic Processing'));
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('switch', { name: 'De-Esser' }));
    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, peakLimiterEnabled: false, monoAudioEnabled: true, nightModeEnabled: false } } }, 'sync'));
    expect(screen.getByRole('switch', { name: 'De-Esser' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Peak Limiter' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Mono audio' })).toBeChecked();
    const eqValues = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, eqValues, qualityFactor: 2, peakLimiterEnabled: false, monoAudioEnabled: true, nightModeEnabled: false } } }, 'sync'));
    expect(screen.getByRole('switch', { name: 'De-Esser' })).toBeChecked();
    expect(screen.getByRole('slider', { name: /^Bass\b/ })).toHaveValue('1');
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      ...initialSettings, eqValues, qualityFactor: 2, deEsserEnabled: true, peakLimiterEnabled: false, monoAudioEnabled: true, nightModeEnabled: false,
    } });

    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    expect(screen.getByRole('switch', { name: 'De-Esser' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Peak Limiter' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Mono audio' })).not.toBeChecked();
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('flushes pending acoustic changes when the settings view closes', async () => {
    const { unmount } = render(<PopupSettings onBack={vi.fn()} />);
    await screen.findByRole('slider', { name: /^Bass\b/ });
    fireEvent.click(screen.getByText('Acoustic Processing'));
    fireEvent.click(screen.getByRole('switch', { name: 'Mono audio' }));
    unmount();
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: { ...initialSettings, monoAudioEnabled: true, nightModeEnabled: false } });
  });

  it('debounces weighted changes and saves a reset', async () => {
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    fireEvent.change(bass, { target: { value: '10' } });
    act(() => vi.advanceTimersByTime(399));
    expect(set).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: { eqValues: [10, 10, 8, 3, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('flushes pending changes when the settings view closes', async () => {
    const { unmount } = render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    unmount();
    expect(set).toHaveBeenCalledWith({
      ytAudioSettings: { eqValues: [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false },
    });
  });

  it('restores saved tone and quality settings when reopened', async () => {
    let stored = initialSettings;
    get.mockImplementation(() => Promise.resolve({ ytAudioSettings: stored }));
    set.mockImplementation((items: { ytAudioSettings: typeof initialSettings }) => {
      stored = items.ytAudioSettings;
      return Promise.resolve();
    });
    const { unmount } = render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    fireEvent.change(bass, { target: { value: '5' } });
    fireEvent.click(screen.getByText('Equalizer'));
    fireEvent.change(screen.getByRole('slider', { name: /^Quality Factor\b/ }), { target: { value: '2.5' } });
    unmount();

    render(<PopupSettings onBack={vi.fn()} />);
    expect(await screen.findByRole('slider', { name: /^Bass\b/ })).toHaveValue('5');
    fireEvent.click(screen.getByText('Equalizer'));
    expect(screen.getByRole('slider', { name: /^Quality Factor\b/ })).toHaveValue('2.5');
  });

  it('reports a save error and retries the current settings', async () => {
    set.mockRejectedValueOnce(new Error('storage unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    fireEvent.change(bass, { target: { value: '5' } });
    fireEvent(window, new Event('pagehide'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save audio settings');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(set).toHaveBeenCalledTimes(2));
    expect(set).toHaveBeenLastCalledWith({
      ytAudioSettings: { eqValues: [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false },
    });
  });

  it('shows a load error instead of editable settings', async () => {
    get.mockRejectedValueOnce(new Error('storage unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<PopupSettings onBack={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load audio settings');
    expect(screen.queryByRole('slider', { name: /^Bass\b/ })).not.toBeInTheDocument();
  });

  it('preserves the de-esser when changing EQ and resets it with the audio settings', async () => {
    get.mockResolvedValue({ ytAudioSettings: { ...initialSettings, deEsserEnabled: true } });
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: true, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false,
    } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('preserves a disabled limiter when editing EQ and enables it on reset', async () => {
    get.mockResolvedValue({ ytAudioSettings: { ...initialSettings, peakLimiterEnabled: false } });
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      eqValues: [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0], qualityFactor: 1, deEsserEnabled: false, peakLimiterEnabled: false, monoAudioEnabled: false, nightModeEnabled: false,
    } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('merges a synchronized limiter change into pending popup edits', async () => {
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => listener({ ytAudioSettings: { newValue: {
      ...initialSettings, eqValues, peakLimiterEnabled: false,
    } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: {
      ...initialSettings, eqValues, peakLimiterEnabled: false,
    } });
  });

  it('keeps a pending limiter reset when a matching-EQ storage update arrives', async () => {
    get.mockResolvedValue({ ytAudioSettings: { ...initialSettings, peakLimiterEnabled: false } });
    render(<PopupSettings onBack={vi.fn()} />);
    await screen.findByRole('slider', { name: /^Bass\b/ });
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => listener({ ytAudioSettings: { newValue: {
      ...initialSettings, peakLimiterEnabled: false,
    } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('preserves synchronized mono audio during EQ edits and resets it', async () => {
    get.mockResolvedValue({ ytAudioSettings: { ...initialSettings, monoAudioEnabled: true, nightModeEnabled: false } });
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: { ...initialSettings, eqValues, monoAudioEnabled: true, nightModeEnabled: false } });

    fireEvent.click(screen.getByRole('button', { name: 'Reset audio settings' }));
    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, monoAudioEnabled: true, nightModeEnabled: false } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: initialSettings });
  });

  it('merges a synchronized mono change into pending EQ edits', async () => {
    render(<PopupSettings onBack={vi.fn()} />);
    const bass = await screen.findByRole('slider', { name: /^Bass\b/ });
    const listener = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];
    vi.useFakeTimers();
    fireEvent.change(bass, { target: { value: '5' } });
    const eqValues = [5, 5, 4, 1.5, 0, 0, 0, 0, 0, 0];
    act(() => listener({ ytAudioSettings: { newValue: { ...initialSettings, eqValues, monoAudioEnabled: true, nightModeEnabled: false } } }, 'sync'));
    act(() => vi.advanceTimersByTime(400));
    expect(set).toHaveBeenLastCalledWith({ ytAudioSettings: { ...initialSettings, eqValues, monoAudioEnabled: true, nightModeEnabled: false } });
  });
});
