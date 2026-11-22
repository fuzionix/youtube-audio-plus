import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PopupSlider from '@/components/popup/PopupSlider';

it('formats the accessible value and reports numeric changes', () => {
  const onChange = vi.fn();
  const { rerender } = render(<PopupSlider label="Bass" value={2.5} onChange={onChange} />);
  const slider = screen.getByRole('slider', { name: /^Bass\b/ });
  expect(slider).toHaveAttribute('aria-valuetext', '+2.5 dB');
  fireEvent.change(slider, { target: { value: '-3.2' } });
  expect(onChange).toHaveBeenCalledWith(-3.2);

  rerender(<PopupSlider label="Quality Factor" value={1.5} min={0.1} max={5} bipolar={false} valueUnit="" onChange={onChange} />);
  expect(screen.getByRole('slider', { name: /^Quality Factor\b/ })).toHaveAttribute('aria-valuetext', '1.5');
});
