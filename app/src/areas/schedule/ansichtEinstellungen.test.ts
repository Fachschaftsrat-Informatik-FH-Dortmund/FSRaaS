import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import {
  __resetAnsichtEinstellungenForTest,
  __resetAnsichtsstandForTest,
  anfangsAnsicht,
  readAnsichtEinstellungen,
  useAnsichtEinstellungen,
  useAnsichtsstand,
} from './ansichtEinstellungen';

beforeEach(async () => {
  await AsyncStorage.clear();
  __resetAnsichtEinstellungenForTest();
  __resetAnsichtsstandForTest();
});

describe('SCHED-F-530 proportionale Zeitachse gegen kompakte Liste abschaltbar', () => {
  it('beginnt mit aktiver Zeitachse und lässt sich abschalten und wieder einschalten', async () => {
    const { result } = renderHook(() => useAnsichtEinstellungen());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.einstellungen.zeitachse).toBe(true);

    act(() => result.current.toggleZeitachse());
    await waitFor(() => expect(result.current.einstellungen.zeitachse).toBe(false));
    expect(await readAnsichtEinstellungen()).toMatchObject({ zeitachse: false });

    act(() => result.current.toggleZeitachse());
    await waitFor(() => expect(result.current.einstellungen.zeitachse).toBe(true));
  });
});

describe('SCHED-F-150 Sprung zum aktuellen Wochentag beim Öffnen', () => {
  it('beginnt aktiv und lässt sich abschalten, persistiert das', async () => {
    const { result } = renderHook(() => useAnsichtEinstellungen());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.einstellungen.sprungZuHeute).toBe(true);

    act(() => result.current.toggleSprungZuHeute());
    await waitFor(() => expect(result.current.einstellungen.sprungZuHeute).toBe(false));
    expect(await readAnsichtEinstellungen()).toMatchObject({ sprungZuHeute: false });
  });
});

describe('Farbwahl je Termin: Farbautomatik im Ansichts-Blatt abschaltbar', () => {
  it('beginnt aktiv und lässt sich abschalten und wieder einschalten, persistiert das', async () => {
    const { result } = renderHook(() => useAnsichtEinstellungen());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.einstellungen.farbautomatik).toBe(true);

    act(() => result.current.toggleFarbautomatik());
    await waitFor(() => expect(result.current.einstellungen.farbautomatik).toBe(false));
    expect(await readAnsichtEinstellungen()).toMatchObject({ farbautomatik: false });

    act(() => result.current.toggleFarbautomatik());
    await waitFor(() => expect(result.current.einstellungen.farbautomatik).toBe(true));
  });
});

describe('Einblendung nur für die laufende Sitzung', () => {
  it('verwirft gespeicherte Altwerte der Einblendungsschalter beim Laden', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleViewSettings',
      JSON.stringify({ zeitachse: false, alternativenEinblenden: true, alleEinblenden: true }),
    );

    const gelesen = await readAnsichtEinstellungen();
    expect(gelesen.zeitachse).toBe(false);
    expect(gelesen).not.toHaveProperty('alternativenEinblenden');
    expect(gelesen).not.toHaveProperty('alleEinblenden');
  });
});

describe('Schalter zum Ausblenden gruppenfremder Termine und zum Abschalten aller Filter entfallen', () => {
  it('verwirft gespeicherte Altwerte beider Schalter beim Laden', async () => {
    await AsyncStorage.setItem(
      'scheduleViewSettings',
      JSON.stringify({ zeitachse: true, sprungZuHeute: true, gruppenfremdeAusblenden: true, alleAnzeigen: true }),
    );

    const gelesen = await readAnsichtEinstellungen();
    expect(gelesen).toEqual({
      zeitachse: true,
      sprungZuHeute: true,
      farbautomatik: true,
      hervorhebungEigeneGruppe: true,
      hervorhebungKonflikte: false,
      hervorhebungEingeplant: false,
    });
    expect(gelesen).not.toHaveProperty('gruppenfremdeAusblenden');
    expect(gelesen).not.toHaveProperty('alleAnzeigen');
  });
});

describe('Sprung zum aktuellen Wochentag', () => {
  const heute = { wochenanfang: '2026-09-07', wochentag: 'Wed' } as const;
  const zuvor = { wochenanfang: '2026-08-31', wochentag: 'Fri' } as const;

  it('zeigt bei aktivierter Einstellung den aktuellen Wochentag', () => {
    expect(anfangsAnsicht(true, zuvor, heute)).toEqual(heute);
  });

  it('kehrt bei abgeschalteter Einstellung zur zuletzt betrachteten Woche und deren Wochentag zurück', () => {
    expect(anfangsAnsicht(false, zuvor, heute)).toEqual(zuvor);
  });

  it('zeigt bei abgeschalteter Einstellung ohne vorherigen Stand die laufende Woche und den aktuellen Wochentag', () => {
    expect(anfangsAnsicht(false, null, heute)).toEqual(heute);
  });

  it('merkt sich den betrachteten Stand über den Speicher hinweg', async () => {
    const { result } = renderHook(() => useAnsichtsstand());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.zuletztBetrachtet).toBeNull();

    act(() => result.current.merkeStand(zuvor));
    await waitFor(() => expect(result.current.zuletztBetrachtet).toEqual(zuvor));

    __resetAnsichtsstandForTest();
    const neu = renderHook(() => useAnsichtsstand());
    await waitFor(() => expect(neu.result.current.loaded).toBe(true));
    expect(neu.result.current.zuletztBetrachtet).toEqual(zuvor);
  });
});

// Ladewettlauf: eine Änderung vor dem Ladeende darf weder vom Laden
// überschrieben werden noch die übrigen gespeicherten Werte verwerfen.
describe('Ansichts- und Verwaltungsblatt in der Kopfzeile: Umschalten vor dem Ladeende', () => {
  it('behält die frühe Umschaltung und übernimmt die übrigen Werte aus dem Speicher', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleViewSettings',
      JSON.stringify({ farbautomatik: false, hervorhebungKonflikte: true }),
    );
    const { result } = renderHook(() => useAnsichtEinstellungen());

    expect(result.current.loaded).toBe(false);
    act(() => result.current.toggleZeitachse());

    await waitFor(() => expect(result.current.loaded).toBe(true));
    const erwartet = { zeitachse: false, farbautomatik: false, hervorhebungKonflikte: true };
    expect(result.current.einstellungen).toMatchObject(erwartet);
    await waitFor(async () => expect(await readAnsichtEinstellungen()).toMatchObject(erwartet));
  });
});

describe('Sprung zum aktuellen Wochentag: Blättern vor dem Ladeende', () => {
  it('behält den zuletzt betrachteten Stand, den das Laden sonst überschriebe', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleLastViewed',
      JSON.stringify({ wochenanfang: '2026-08-31', wochentag: 'Fri' }),
    );
    const neu = { wochenanfang: '2026-09-07', wochentag: 'Wed' } as const;
    const { result } = renderHook(() => useAnsichtsstand());

    expect(result.current.loaded).toBe(false);
    act(() => result.current.merkeStand(neu));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(result.current.zuletztBetrachtet).toEqual(neu);
  });
});
