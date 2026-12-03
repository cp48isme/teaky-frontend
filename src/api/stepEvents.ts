import { apiRequest } from './client';
import type { StepCorrectionRequest, StepCorrectionResult, StepTimeline, StepUndoBackRequest, StepUndoBackResult } from '../types/production';

/** A batch's recorded steps, oldest first, each with its corrections (ruling 3 Dec 2026). */
export async function getStepEvents(unitId: string): Promise<StepTimeline> {
  return apiRequest<StepTimeline>(`/release-units/${encodeURIComponent(unitId)}/step-events`);
}

/** Correct one recorded step: void it, or give the corrected time, person or words, with a reason. A refusal (409) says why in the server's words. */
export async function correctStepEvent(unitId: string, eventId: string, body: StepCorrectionRequest): Promise<StepCorrectionResult> {
  return apiRequest<StepCorrectionResult>(`/release-units/${encodeURIComponent(unitId)}/step-events/${encodeURIComponent(eventId)}/corrections`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** "Undo back to this step" (ruling 3 Dec evening): void this step and every
 * later step that still stands, newest first, in one action. All or none: a
 * refusal (409) names the step it stopped at and why, and nothing changed. */
export async function undoBackToStepEvent(unitId: string, eventId: string, body: StepUndoBackRequest): Promise<StepUndoBackResult> {
  return apiRequest<StepUndoBackResult>(`/release-units/${encodeURIComponent(unitId)}/step-events/${encodeURIComponent(eventId)}/undo-back`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
