import { formatDistance, formatRelativeAge } from '../tribe-slot-format';

const MINUTE_MS = 60 * 1000;
const NOW = Date.parse('2026-12-08T12:00:00Z');

describe('formatRelativeAge', () => {
  it('says now for under a minute', () => {
    expect(formatRelativeAge(NOW - 30 * 1000, NOW, 'en')).toBe('now');
  });

  it('truncates to the largest unit reached', () => {
    expect(formatRelativeAge(NOW - 59 * MINUTE_MS, NOW, 'en')).toBe(
      '59 minutes ago',
    );
    expect(formatRelativeAge(NOW - 150 * MINUTE_MS, NOW, 'en')).toBe(
      '2 hours ago',
    );
    expect(formatRelativeAge(NOW - 3 * 24 * 60 * MINUTE_MS, NOW, 'en')).toBe(
      '3 days ago',
    );
  });

  it('never says a time in the future', () => {
    expect(formatRelativeAge(NOW + 5 * MINUTE_MS, NOW, 'en')).toBe('now');
  });
});

describe('formatDistance', () => {
  it('rounds under a kilometre to ten metres, never below ten', () => {
    expect(formatDistance(347, 'en')).toBe('350 m');
    expect(formatDistance(2, 'en')).toBe('10 m');
  });

  it('keeps one decimal under ten kilometres and none from there on', () => {
    expect(formatDistance(1240, 'en')).toBe('1.2 km');
    expect(formatDistance(12_400, 'en')).toBe('12 km');
  });
});
