import type { BatchSummary } from '../../types/production';

/** What the server answers for a batch's state (Fable's note,
 * batch-state-one-answer; backend #444), for test fixtures: each sets
 * ``batch_state``, ``state_words`` and the list ``filters`` the server would
 * send for a batch in that state. Fixture setup only (Fable, word B). */

type ServerState = Pick<BatchSummary, 'batch_state' | 'state_words' | 'filters' | 'needs_attention'>;

export const serverOpen = (used: number, capacity: number): ServerState => ({ batch_state: 'open', state_words: `Open: ${used} of ${capacity}.`, filters: ['working', 'open', 'all'] });
export const serverEmpty = (): ServerState => ({ batch_state: 'empty', state_words: 'Empty: it will take the next matching line.', filters: ['working', 'open', 'all'] });
export const serverHeld = (words = 'Held: held by a person.'): ServerState => ({ batch_state: 'held', state_words: words, filters: ['working', 'open', 'held', 'all'], needs_attention: true });
export const serverPushedOut = (docketNumber?: string | null): ServerState => ({ batch_state: 'pushed_out', state_words: docketNumber ? `In DocketManager as #${docketNumber}.` : 'Pushed out.', filters: ['working', 'recorded_or_pushed', 'all'] });
export const serverRecorded = (day = '7 Dec'): ServerState => ({ batch_state: 'recorded_not_sent', state_words: `Recorded ${day}, not sent.`, filters: ['working', 'recorded_or_pushed', 'all'] });
export const serverOnTheFloor = (step = 'Press'): ServerState => ({ batch_state: 'on_the_floor', state_words: `On the floor at ${step}.`, filters: ['working', 'on_the_floor', 'all'] });
export const serverDone = (day = '20 Nov'): ServerState => ({ batch_state: 'done', state_words: `Done ${day}.`, filters: ['done', 'all'] });
export const serverMarkedDone = (day = '20 Nov'): ServerState => ({ batch_state: 'done', state_words: `Marked done ${day}.`, filters: ['done', 'all'] });
export const serverOpenAfterFailedPush = (used: number, capacity: number): ServerState => ({ batch_state: 'open', state_words: `Open: ${used} of ${capacity}. The last push failed; push it out again.`, filters: ['working', 'open', 'all'], needs_attention: true });
export const serverCancelled = (day = '7 Dec'): ServerState => ({ batch_state: 'cancelled', state_words: `Cancelled ${day}.`, filters: ['cancelled', 'all'], needs_attention: true });
export const serverEveryOrderCancelled = (): ServerState => ({ batch_state: 'every_order_cancelled', state_words: 'Every order on it was cancelled.', filters: ['cancelled', 'all'], needs_attention: true });
