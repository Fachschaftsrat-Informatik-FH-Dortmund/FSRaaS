import { AppError } from '@/errors/AppError';
import { auswahlbestandZustand, quelleNichtErreichbar, studiengaengeZustand } from './quellenZustand';

const LISTE = [{ name: 'Praktische Informatik', sname: 'INPBPI', grades: ['2'], po: '2019' }];

function abfrage(over: Partial<Parameters<typeof studiengaengeZustand>[0]> = {}) {
  return {
    data: undefined,
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    error: null,
    dataUpdatedAt: 0,
    refetch: jest.fn(),
    ...over,
  };
}

const fehlgeschlagen = () => abfrage({ isError: true, error: new Error('404') });

function termine(over: Partial<Parameters<typeof auswahlbestandZustand>[1]> = {}) {
  return {
    termine: [],
    alleGeladen: true,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
    ...over,
  };
}

describe('Rückfallliste bei Studiengangsabruf', () => {
  it('bleibt im Ladezustand, solange die Rückfallliste noch aussteht', () => {
    const zustand = studiengaengeZustand(fehlgeschlagen(), abfrage({ isPending: true }));
    expect(zustand.isPending).toBe(true);
    expect(zustand.isError).toBe(false);
  });

  it('zeigt eine gespeicherte Rückfallliste nicht, solange die Primärquelle noch lädt', () => {
    const zustand = studiengaengeZustand(abfrage({ isPending: true }), abfrage({ data: LISTE }));
    expect(zustand.data).toBeUndefined();
    expect(zustand.isPending).toBe(true);
  });

  it('lässt eine leere Antwort der Primärquelle einen Leerzustand bleiben', () => {
    const zustand = studiengaengeZustand(abfrage({ data: [] }), abfrage({ isPending: true }));
    expect(zustand.data).toEqual([]);
    expect(zustand.isError).toBe(false);
  });

  it('meldet den Ausfall wiederholbar, auch wenn der Client ihn als nicht wiederholbar einstuft', () => {
    const fehler = quelleNichtErreichbar(
      new AppError({ kind: 'unauthorized', message: 'error.fbws', status: 401, retryable: false }),
    );
    expect(fehler.retryable).toBe(true);
    expect(fehler.message).toBe('error.fbws');
  });

  it('behält bei fehlendem Netz die Offline-Meldung', () => {
    expect(quelleNichtErreichbar(new TypeError('Network request failed')).kind).toBe('offline');
  });
});

describe('Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots', () => {
  const ausgefallen = studiengaengeZustand(fehlgeschlagen(), abfrage({ data: [] }));

  it('übernimmt den Fehler der Endpunktliste, obwohl die leere Terminabfrage als geladen gilt', () => {
    const bestand = auswahlbestandZustand(ausgefallen, termine(), 1);
    expect(bestand.data).toBeUndefined();
    expect(bestand.isError).toBe(true);
  });

  it('bleibt ohne gewählte Endpunkte ein leerer Bestand', () => {
    const bestand = auswahlbestandZustand(ausgefallen, termine(), 0);
    expect(bestand.data).toEqual([]);
    expect(bestand.isError).toBe(false);
  });

  it('meldet fehlgeschlagene Terminabrufe als nicht erreichbare Quelle', () => {
    const geladen = studiengaengeZustand(abfrage({ data: LISTE }), abfrage({ isPending: true }));
    const bestand = auswahlbestandZustand(
      geladen,
      termine({ alleGeladen: false, isError: true, error: new Error('401') }),
      1,
    );
    expect(bestand.data).toBeUndefined();
    expect((bestand.error as AppError).message).toBe('error.fbws');
  });
});
