import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PathStrip, { waitingText } from '../PathStrip';
import type { Path } from '../../../types/path';

/** C1 (step-in report, 28 Nov 2026): the one path with the current step lit
 * and what it waits on beneath; cancelled stands alone; nothing without a
 * path. */

const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
const dayAgo = new Date(Date.now() - 86400 * 1000).toISOString();

const pushed: Path = {
  step: 'pushed_out',
  since: hourAgo,
  waiting_on: [
    { what: 'next 1 Press', since: null, on_whom: 'the floor' },
    { what: 'hold awaiting_proof', since: dayAgo, on_whom: 'the buyer' },
  ],
};

describe('PathStrip', () => {
  it('lights the current step, names it with its since, and says what it waits on', () => {
    render(<PathStrip path={pushed} />);
    const strip = screen.getByTestId('path-strip');
    expect(strip).toHaveAttribute('data-step', 'pushed_out');
    const lit = strip.querySelectorAll('[data-lit="true"]');
    expect(lit.length).toBe(1);
    expect(lit[0]).toHaveAttribute('data-path-step', 'pushed_out');
    expect(strip.querySelectorAll('[data-path-step]').length).toBe(6);
    expect(screen.getByTestId('path-strip-current')).toHaveTextContent('Pushed out · 1 h ago');
    expect(screen.getByTestId('path-strip-waiting')).toHaveTextContent('waits on step 1 Press (not started) · on the floor; held: Proof not approved yet · 1 d · on the buyer');
    expect(strip).toHaveAccessibleName('Path: Pushed out, since 1 h ago; waits on step 1 Press (not started) · on the floor; held: Proof not approved yet · 1 d · on the buyer');
  });

  it('shows a cancelled thing as cancelled alone and renders nothing without a path', () => {
    const { rerender } = render(<PathStrip path={{ step: 'cancelled', since: dayAgo, waiting_on: [] }} />);
    expect(screen.getByTestId('path-strip')).toHaveAttribute('data-step', 'cancelled');
    expect(screen.getByTestId('path-strip')).toHaveTextContent('Cancelled');
    expect(screen.getByTestId('path-strip').querySelectorAll('[data-path-step]').length).toBe(0);
    rerender(<PathStrip path={null} />);
    expect(screen.queryByTestId('path-strip')).toBeNull();
  });

  it('the compact form keeps the dots and the step name on one line', () => {
    render(<PathStrip path={{ step: 'in_production', since: hourAgo, waiting_on: [{ what: 'at 2 Cut', since: hourAgo, on_whom: 'the floor' }] }} compact testId="row-path" />);
    const strip = screen.getByTestId('row-path');
    expect(strip.querySelector('[data-lit="true"]')).toHaveAttribute('data-path-step', 'in_production');
    expect(screen.getByTestId('row-path-current')).toHaveTextContent('In production');
    expect(screen.getByTestId('row-path-waiting')).toHaveTextContent('waits on step 2 Cut (arrived, not done yet) · 1 h · on the floor'); // W4 (declared)
  });

  it('waitingText is empty when nothing is waited on', () => {
    expect(waitingText({ step: 'shipped', since: dayAgo, waiting_on: [] })).toBe('');
  });
});
