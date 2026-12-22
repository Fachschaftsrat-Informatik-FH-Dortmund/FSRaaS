import { AppError } from '@/errors/AppError';
import { api } from './client';
import { geschuetzteApi, meldeTokengeberAn } from './geschuetzt';

let abmelden: (() => void) | undefined;
let abrufe: jest.SpyInstance;

beforeEach(() => {
  abrufe = jest.spyOn(global, 'fetch').mockImplementation(
    async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
});
afterEach(() => {
  abmelden?.();
  abmelden = undefined;
  jest.restoreAllMocks();
});

const autorisierung = () => (abrufe.mock.calls[0]![0] as Request).headers.get('authorization');

describe('Zugriff auf Stundenplan- und Raumdaten nur für Berechtigte', () => {
  it('sendet mit dem geschützten Client das Token der Sitzung', async () => {
    abmelden = meldeTokengeberAn(async () => 'geheim');
    await geschuetzteApi.GET('/raeume');
    expect(autorisierung()).toBe('Bearer geheim');
  });

  it('sendet mit dem öffentlichen Client nie ein Token', async () => {
    abmelden = meldeTokengeberAn(async () => 'geheim');
    await api.GET('/stammdaten');
    expect(autorisierung()).toBeNull();
  });

  it.each([
    ['ohne angemeldete Quelle', undefined],
    ['ohne Sitzung', async () => null],
  ])('sendet %s keine Anfrage und meldet einen nicht wiederholbaren Fehler', async (_name, geber) => {
    if (geber) abmelden = meldeTokengeberAn(geber);
    await expect(geschuetzteApi.GET('/raeume')).rejects.toMatchObject({ kind: 'auth', retryable: false });
    expect(abrufe).not.toHaveBeenCalled();
  });

  it('reicht ein vorübergehend gescheitertes Erneuern unverändert weiter', async () => {
    const fehler = new AppError({ kind: 'offline', message: 'error.offline', retryable: true });
    abmelden = meldeTokengeberAn(async () => {
      throw fehler;
    });
    await expect(geschuetzteApi.GET('/raeume')).rejects.toBe(fehler);
    expect(abrufe).not.toHaveBeenCalled();
  });
});
