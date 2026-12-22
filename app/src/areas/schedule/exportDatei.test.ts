import * as Sharing from 'expo-sharing';

import { teileStundenplan } from './exportDatei';

jest.mock('expo-file-system', () => require('../semester-ticket/testing/fakeFileSystem'));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));

const { __dateien, __stoerung } = jest.requireMock<typeof import('../semester-ticket/testing/fakeFileSystem')>(
  'expo-file-system',
);

const ZIEL = 'file:///cache/stundenplan.ics';

beforeEach(() => {
  jest.clearAllMocks();
  __dateien.clear();
  __stoerung.schreiben = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('iCal-Export', () => {
  it('schreibt in den Cache und öffnet das Teilen-Blatt als Kalenderdatei', async () => {
    await teileStundenplan('BEGIN:VCALENDAR', 'Titel');
    expect(__dateien.get(ZIEL)).toBe('BEGIN:VCALENDAR');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(ZIEL, {
      mimeType: 'text/calendar',
      UTI: 'com.apple.ical.ics',
      dialogTitle: 'Titel',
    });
  });

  it('ersetzt die alte Exportdatei und lässt andere Dateien stehen', async () => {
    __dateien.set(ZIEL, 'alt');
    __dateien.set('file:///cache/fremd.ics', 'fremd');
    await teileStundenplan('neu', 'Titel');
    expect(__dateien.get(ZIEL)).toBe('neu');
    expect(__dateien.get('file:///cache/fremd.ics')).toBe('fremd');
  });

  it.each([
    ['das Schreiben', () => (__stoerung.schreiben = true)],
    ['das Teilen', () => jest.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('x'))],
    ['ein fehlendes Teilen-Blatt', () => jest.mocked(Sharing.isAvailableAsync).mockResolvedValueOnce(false)],
  ])('meldet und protokolliert, wenn %s scheitert', async (_fall, stoere) => {
    stoere();
    await expect(teileStundenplan('x', 'Titel')).rejects.toBeTruthy();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('[schedule.export]'));
  });
});
