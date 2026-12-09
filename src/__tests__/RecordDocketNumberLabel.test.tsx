import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RecordDocketNumber, { RECORD_PORTAL_JOB_LABEL } from '../components/production/RecordDocketNumber';
import type { components } from '../types/generated/api';

/** Clayton (8 Dec 2026): "the quoted label equals the button's label".
 * Backend #406's refusal quotes the portal-job button by its label; the
 * backend carries that label in its OpenAPI document as the enum
 * DocketNumberButtonLabel, which types:api generates into api.ts. The two
 * assignments below fail the type check (tsc) unless the button's constant
 * and the generated value are the same string, both ways. */

type ServerLabel = components['schemas']['DocketNumberButtonLabel'];
const fromServer: ServerLabel = RECORD_PORTAL_JOB_LABEL;
const toButton: typeof RECORD_PORTAL_JOB_LABEL = fromServer;

vi.mock('../api/docketNumber', () => ({ recordDocketNumber: vi.fn(), withdrawDocketNumber: vi.fn() }));

describe("the portal-job button's label", () => {
  it('is the label the backend document carries, and the button shows it', () => {
    expect(toButton).toBe(RECORD_PORTAL_JOB_LABEL);
    render(<RecordDocketNumber target="portal_job" id="ship-1" />);
    fireEvent.click(screen.getByRole('button', { name: fromServer }));
    expect(screen.getByText(/It gets its own batch when you record its number; nothing is sent\./)).toBeInTheDocument();
  });
});
