import { apiRequest } from './client';
import type { StepCorrectionRequest, StepCorrectionResult, StepTimeline } from '../types/production';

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
