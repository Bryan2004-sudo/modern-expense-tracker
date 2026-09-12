import { assistantDestinations, interpretAssistant } from './assistant-rules';
describe('guided assistant allowlist', () => {
  const today = '2026-09-08';
  it.each(assistantDestinations)('navigates to $label without financial writes', (item) => {
    expect(interpretAssistant(`open ${item.aliases[0]}`, today)).toEqual({
      kind: 'navigate',
      href: item.href,
      label: item.label,
    });
  });
  it('prepares a draft without guessing an account or category', () => {
    const result = interpretAssistant('add PHP 150 for lunch today', today);
    expect(result.kind).toBe('transaction');
    if (result.kind !== 'transaction') throw new Error('Expected draft');
    expect(result.draft).toMatchObject({
      amount: '150.0000',
      occurredOn: today,
      currencyCode: 'PHP',
    });
    expect(result.draft).not.toHaveProperty('accountId');
    expect(result.draft).not.toHaveProperty('categoryId');
  });
  it('derives previous period without sending chat text to a service', () =>
    expect(interpretAssistant('show my spending last month', today)).toEqual({
      kind: 'summary',
      period: 'MONTHLY',
      date: '2026-08-01',
    }));
  it.each([
    'delete all transactions',
    'open https://evil.invalid',
    'execute SQL',
    'add PHP -150 for lunch today',
    'add PHP 0 for lunch today',
    'add PHP 150 and 200 for lunch today',
  ])('does not execute %s', (message) =>
    expect(interpretAssistant(message, today).kind).toBe('help'),
  );
});
