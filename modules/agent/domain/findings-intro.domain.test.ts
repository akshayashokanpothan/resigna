import { describe, expect, it } from 'vitest';
import { introProblem } from './findings-intro.domain';

const basis = {
  study: 'Checkout interviews, round 2',
  statements: [
    'Shoppers leave when delivery fees appear only on the last step.',
    '4 of 7 people do not trust the card form.',
  ],
};
const check = (text: string) => introProblem(text, basis);

describe('introProblem', () => {
  it('accepts a summary that stays within the findings', () => {
    expect(
      check(
        'Shoppers leave when delivery fees appear only on the last step. Four of 7 people don’t trust the card form.',
      ),
    ).toBeNull();
  });
  it('refuses numbers that no finding has, in digits or words', () => {
    expect(check('Shoppers leave at the last step, and 9 of them said so in the interviews.')).toBe(
      'it gave a number no finding has',
    );
    expect(check('Shoppers leave at the last step, and half of them never came back later.')).toBe(
      'it gave a number no finding has',
    );
  });
  it('refuses claims about everyone', () => {
    expect(check('Most shoppers leave at the last step because delivery fees appear there.')).toBe(
      'it said more than the findings',
    );
    expect(check('No one trusts the card form, and shoppers leave at the last step of it.')).toBe(
      'it said more than the findings',
    );
  });
  it('refuses quotations, but not apostrophes', () => {
    expect(
      check('Shoppers leave at the last step: “I just closed the tab”, one of them said.'),
    ).toBe('it quoted someone');
    expect(
      check('Shoppers’ trust drops at the last step, and they don’t like the card form.'),
    ).toBeNull();
  });
  it('refuses lists, contact details and text of the wrong length', () => {
    expect(check('- Shoppers leave at the last step\n- People do not trust the card form')).toBe(
      'it was not plain text',
    );
    expect(check('Shoppers leave at the last step. Ask priya@example.com for the details.')).toBe(
      'it held personal details',
    );
    expect(check('Shoppers leave.')).toBe('it was too short');
    expect(check('Shoppers leave at the last step. '.repeat(40))).toBe('it was too long');
  });
});
