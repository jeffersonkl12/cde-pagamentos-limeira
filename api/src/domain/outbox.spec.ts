import { isExhausted, retryDelaySeconds } from './outbox';

describe('retryDelaySeconds', () => {
  it('doubles from 30 seconds up to one hour', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(retryDelaySeconds)).toEqual([
      30, 60, 120, 240, 480, 960, 1920, 3600,
    ]);
    expect(retryDelaySeconds(20)).toBe(3600);
    expect(retryDelaySeconds(500)).toBe(3600);
  });

  it('never goes below the first delay', () => {
    expect(retryDelaySeconds(0)).toBe(30);
    expect(retryDelaySeconds(-3)).toBe(30);
  });
});

describe('isExhausted', () => {
  it('gives each message twenty attempts', () => {
    expect(isExhausted(19)).toBe(false);
    expect(isExhausted(20)).toBe(true);
  });
});
