import { berlinTag } from './bewertungen';

describe('Sperre einer zweiten Bewertung am selben Tag', () => {
  it.each([
    ['2026-12-21T22:59:00Z', '2026-12-21'], // Winterzeit, 23:59 in Berlin
    ['2026-12-21T23:00:00Z', '2026-12-22'],
    ['2026-07-01T21:59:00Z', '2026-07-01'], // Sommerzeit
    ['2026-07-01T22:00:00Z', '2026-07-02'],
    ['2026-12-31T23:30:00Z', '2027-01-01'],
  ])('zählt %s zum Berliner Kalendertag %s', (zeitpunkt, tag) => {
    expect(berlinTag(zeitpunkt)).toBe(tag);
  });
});
