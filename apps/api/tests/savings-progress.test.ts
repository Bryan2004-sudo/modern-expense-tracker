import { moneyUnits, positiveMoney, savingsProgress } from '../src/shared/utils/fixed-money';
describe('exact savings progress', () => {
  it('sums decimal contributions exactly', () =>
    expect(savingsProgress('1', ['0.1', '0.2'])).toMatchObject({
      currentAmount: '0.3000',
      progressPercentage: 30,
    }));
  it('supports zero, reached, and exceeded targets', () => {
    expect(savingsProgress('1000', []).isCompleted).toBe(false);
    expect(savingsProgress('1000', ['1000']).isCompleted).toBe(true);
    expect(savingsProgress('1000', ['1100'])).toMatchObject({
      remainingAmount: '0.0000',
      progressPercentage: 110,
      isCompleted: true,
    });
  });
  it('retains the smallest supported fraction', () => expect(moneyUnits('0.0001')).toBe(1n));
  it.each(['0', '-1', '0.00001', 'NaN', 'Infinity'])('rejects invalid positive input %s', (value) =>
    expect(() => positiveMoney(value)).toThrow(RangeError),
  );
});
