// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StalinPriceSetter } from '../../components/property/StalinPriceSetter';

function priceInput() {
  return screen.getByLabelText('Set Price (₽):');
}

function decreeButton() {
  return screen.getByRole('button', { name: 'DECREE THE PRICE' });
}

describe('StalinPriceSetter', () => {
  it('shows the base value and a default range of half to double, starting at the base value', () => {
    render(<StalinPriceSetter baseValue={201} onPriceSet={vi.fn()} />);

    expect(screen.getByText('₽201')).toBeInTheDocument();
    expect(screen.getByText('₽100 - ₽402')).toBeInTheDocument();
    expect(priceInput()).toHaveValue(201);
    expect(decreeButton()).toBeEnabled();
  });

  it('honours custom multipliers', () => {
    render(<StalinPriceSetter baseValue={100} minMultiplier={0.8} maxMultiplier={1.5} onPriceSet={vi.fn()} />);

    expect(screen.getByText('₽80 - ₽150')).toBeInTheDocument();
  });

  it('decrees the base value when confirmed unchanged', () => {
    const onPriceSet = vi.fn();
    render(<StalinPriceSetter baseValue={200} onPriceSet={onPriceSet} />);

    fireEvent.click(decreeButton());

    expect(onPriceSet).toHaveBeenCalledWith(200);
  });

  it('decrees an edited price within the range, including the boundaries', () => {
    const onPriceSet = vi.fn();
    render(<StalinPriceSetter baseValue={200} onPriceSet={onPriceSet} />);

    fireEvent.change(priceInput(), { target: { value: '100' } });
    fireEvent.click(decreeButton());
    fireEvent.change(priceInput(), { target: { value: '400' } });
    fireEvent.click(decreeButton());

    expect(onPriceSet.mock.calls).toEqual([[100], [400]]);
  });

  it('flags a blank price as invalid and blocks the decree', () => {
    const onPriceSet = vi.fn();
    render(<StalinPriceSetter baseValue={200} onPriceSet={onPriceSet} />);

    fireEvent.change(priceInput(), { target: { value: '' } });

    expect(screen.getByText('Invalid price')).toBeInTheDocument();
    expect(decreeButton()).toBeDisabled();
    fireEvent.click(decreeButton());
    expect(onPriceSet).not.toHaveBeenCalled();
  });

  it.each([
    ['below the minimum', '99'],
    ['above the maximum', '401'],
  ])('rejects a price %s with the valid range in the message', (_label, value) => {
    render(<StalinPriceSetter baseValue={200} onPriceSet={vi.fn()} />);

    fireEvent.change(priceInput(), { target: { value } });

    expect(screen.getByText('Price must be between ₽100 and ₽400')).toBeInTheDocument();
    expect(decreeButton()).toBeDisabled();
  });

  it('clears the error once the price is brought back into range', () => {
    render(<StalinPriceSetter baseValue={200} onPriceSet={vi.fn()} />);

    fireEvent.change(priceInput(), { target: { value: '9999' } });
    fireEvent.change(priceInput(), { target: { value: '250' } });

    expect(screen.queryByText(/Price must be between/)).not.toBeInTheDocument();
    expect(decreeButton()).toBeEnabled();
  });

  it('locks the input and the decree when disabled', () => {
    const onPriceSet = vi.fn();
    render(<StalinPriceSetter baseValue={200} onPriceSet={onPriceSet} disabled />);

    expect(priceInput()).toBeDisabled();
    expect(decreeButton()).toBeDisabled();
    fireEvent.click(decreeButton());
    expect(onPriceSet).not.toHaveBeenCalled();
  });
});
