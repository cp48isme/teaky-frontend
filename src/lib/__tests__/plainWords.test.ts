import { describe, expect, it } from 'vitest';
import { PLAIN_WORD_RULES, channelWords, forbiddenWordsIn, specSourceWords } from '../plainWords';

/** Rev 49 dispatch (30 Nov 2026), item 2: plain words, by rule. */

describe('forbiddenWordsIn', () => {
  it('finds each forbidden word, case-insensitively and word-bounded', () => {
    const text = 'Scan Code TK-1 · Entity SSUS · 24 slots: 3 blank · Evidence agrees? yes · hotel_portal';
    const found = forbiddenWordsIn(text).map((f) => f.rule.forbidden);
    expect(found).toEqual(['entity', 'scan code', 'slots', 'blank', 'evidence agrees?', 'hotel_portal']);
  });

  it('never trips on a rule\'s own replacement, nor inside another word', () => {
    expect(forbiddenWordsIn('Ticket code TK-1 · Bills to SSUS · 24 positions: 3 empty · Used by a batch 3 lines · hotel portal')).toEqual([]);
    expect(forbiddenWordsIn('positions, repositioned, slotted, entities, blanket')).toEqual([{ rule: PLAIN_WORD_RULES[1], found: 'entities' }]);
  });

  it('the Products header "Used" is a label form: capitalised trips, lowercase prose does not', () => {
    expect(forbiddenWordsIn('Used 3 lines').map((f) => f.rule.forbidden)).toEqual(['Used']);
    expect(forbiddenWordsIn('the stock it used last time')).toEqual([]);
  });

  it('the station line is three forbidden phrases, replaced by the ruled sentence', () => {
    expect(forbiddenWordsIn('Station view · no station yet · scanner or phone').map((f) => f.rule.forbidden)).toEqual(['station view', 'no station yet', 'scanner or phone']);
    expect(forbiddenWordsIn('This screen is for the device at a station. Choose the station and your initials once; then scan each batch ticket when it arrives and when it leaves.')).toEqual([]);
  });

  it('every rule has a replacement that does not itself contain a forbidden word', () => {
    for (const rule of PLAIN_WORD_RULES) {
      expect(forbiddenWordsIn(rule.replacement).filter((f) => f.rule !== rule)).toEqual([]);
    }
  });
});

describe('channelWords and specSourceWords', () => {
  it('turn codes into words', () => {
    expect(['taylor', 'inspire', 'pagedna', 'email', 'hotel_portal', 'press_run', 'stocked_goods', ''].map(channelWords)).toEqual(['Taylor', 'Inspire', 'PageDNA', 'Email', 'hotel portal', 'press run', 'stocked goods', 'every channel']);
    expect(channelWords('some_new_channel')).toBe('some new channel');
    expect(['person', 'import', 'history', 'docket'].map(specSourceWords)).toEqual(['a person', 'the product table', 'the batches that ran', 'a Docket item']);
  });
});
