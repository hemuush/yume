import { comparedWith } from './versus';

afterEach(() => jest.useRealTimers());

it('names the days a running month is set against, and a single day once', () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 22, 12) });
  expect(comparedWith({ granularity: 'month', offset: 0 }, true)).toBe('1 Nov to 22 Nov');
  jest.setSystemTime(new Date(2027, 0, 1, 12));
  expect(comparedWith({ granularity: 'month', offset: 0 }, true)).toBe('1 Dec');
  expect(comparedWith({ granularity: 'month', offset: -1 }, false)).toBe('the month before');
});
