import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';

const get = vi.fn();
const set = vi.fn();

beforeEach(() => {
  get.mockReset().mockResolvedValue({});
  set.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('chrome', {
    storage: {
      sync: { get, set },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
});

describe('popup enable switch', () => {
  it('loads the preference and persists a toggle', async () => {
    const user = userEvent.setup();
    render(<App />);
    const toggle = await screen.findByRole('switch', { name: 'Audio Enhancement' });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    await user.click(toggle);
    expect(set).toHaveBeenCalledWith({ ytAudioEnabled: false });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Extension is off')).toBeInTheDocument();
  });

  it('reports a failed write without changing the displayed preference', async () => {
    set.mockRejectedValueOnce(new Error('storage unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);
    const toggle = await screen.findByRole('switch', { name: 'Audio Enhancement' });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    await user.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your preference');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('retries a failed preference read', async () => {
    get.mockRejectedValueOnce(new Error('storage unavailable')).mockResolvedValueOnce({ ytAudioEnabled: false });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your preference');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText('Extension is off')).toBeInTheDocument());
    expect(get).toHaveBeenCalledTimes(2);
  });
});
