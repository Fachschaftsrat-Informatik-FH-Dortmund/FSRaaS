import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import {
  __resetEinrichtungForTest,
  GRUPPENKENNUNG_MUSTER,
  readEinrichtung,
  useEinrichtung,
} from './einrichtung';

beforeEach(async () => {
  await AsyncStorage.clear();
  __resetEinrichtungForTest();
});

describe('Auswahl der Endpunkte des Lehrangebots', () => {
  it('wählt einen Endpunkt und persistiert das', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.endpunktUmschalten('INPBPI'));
    await waitFor(() => expect(result.current.einrichtung.endpunkte).toEqual(['INPBPI']));

    expect(await readEinrichtung()).toMatchObject({ endpunkte: ['INPBPI'] });
  });

  it('Mehrere Endpunkte gewählt: nimmt weitere Endpunkte gleichrangig hinzu', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.endpunktUmschalten('INPBPI'));
    act(() => result.current.endpunktUmschalten('Blockwoche1'));
    act(() => result.current.endpunktUmschalten('TUPB'));
    await waitFor(() => expect(result.current.einrichtung.endpunkte).toEqual(['INPBPI', 'Blockwoche1', 'TUPB']));
  });

  it('Endpunkt wieder abgewählt: entfernt genau diesen Endpunkt aus der Auswahl', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.endpunktUmschalten('INPBPI'));
    act(() => result.current.endpunktUmschalten('TUPB'));
    await waitFor(() => expect(result.current.einrichtung.endpunkte).toEqual(['INPBPI', 'TUPB']));

    act(() => result.current.endpunktUmschalten('INPBPI'));
    await waitFor(() => expect(result.current.einrichtung.endpunkte).toEqual(['TUPB']));
  });

  it('teilt den Stand über alle Hook-Instanzen', async () => {
    const a = renderHook(() => useEinrichtung());
    const b = renderHook(() => useEinrichtung());
    await waitFor(() => expect(b.result.current.loaded).toBe(true));

    act(() => a.result.current.endpunktUmschalten('INPBPI'));
    await waitFor(() => expect(b.result.current.einrichtung.endpunkte).toEqual(['INPBPI']));
  });
});

describe('Migration des gerätelokalen Stands', () => {
  it('überführt einen gespeicherten Stand alter Gestalt (sname/grade/zusatzFachsemester) verlustfrei in endpunkte', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleSetup',
      JSON.stringify({
        sname: 'INPBPI',
        grade: '2',
        zusatzFachsemester: ['4'],
        gruppenkennung: 'C8',
      }),
    );

    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.einrichtung.endpunkte).toEqual(['INPBPI']);
    expect(result.current.einrichtung.gruppenkennung).toBe('C8');
  });

  it('liest einen bereits in neuer Gestalt gespeicherten Stand unverändert', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleSetup',
      JSON.stringify({ endpunkte: ['INPBPI', 'Blockwoche1'], gruppenkennung: 'C8' }),
    );

    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.einrichtung.endpunkte).toEqual(['INPBPI', 'Blockwoche1']);
  });
});

describe('SCHED-F-040 Eingabe einer Gruppenkennung nach dem Muster ^[A-Z][0-9]*$', () => {
  it('speichert eine gültige Gruppenkennung großgeschrieben', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setGruppenkennung('c8'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('C8'));
    expect(GRUPPENKENNUNG_MUSTER.test(result.current.einrichtung.gruppenkennung!)).toBe(true);
  });

});

describe('Gruppenkennung verpflichtend vor dem Planungsmodus', () => {
  it('ersetzt eine gesetzte Kennung durch eine andere', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setGruppenkennung('C8'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('C8'));
    act(() => result.current.setGruppenkennung('D3'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('D3'));
  });

  it('lässt eine gesetzte Kennung bei leerer Eingabe unverändert stehen', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setGruppenkennung('C8'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('C8'));
    act(() => result.current.setGruppenkennung(''));
    act(() => result.current.setGruppenkennung('   '));
    expect(result.current.einrichtung.gruppenkennung).toBe('C8');
  });

  it('entfernt die Kennung allein über das Zurücksetzen des Stundenplans', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setGruppenkennung('C8'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('C8'));
    act(() => result.current.clear());
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBeNull());
  });
});

describe('Eingabe der Gruppenkennung von Hand', () => {
  it('weist eine Gruppenkennung aus nur einem Buchstaben zurück', () => {
    expect(GRUPPENKENNUNG_MUSTER.test('C')).toBe(false);
    expect(GRUPPENKENNUNG_MUSTER.test('H')).toBe(false);
  });

  it('nimmt eine Gruppenkennung mit Zahl an', () => {
    expect(GRUPPENKENNUNG_MUSTER.test('O7')).toBe(true);
    expect(GRUPPENKENNUNG_MUSTER.test('C8')).toBe(true);
  });

  it('lehnt eine Kennung ohne führenden Buchstaben weiterhin ab', () => {
    expect(GRUPPENKENNUNG_MUSTER.test('8')).toBe(false);
    expect(GRUPPENKENNUNG_MUSTER.test('')).toBe(false);
  });

  it('speichert eine vollständige Gruppenkennung über den Hook', async () => {
    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setGruppenkennung('c8'));
    await waitFor(() => expect(result.current.einrichtung.gruppenkennung).toBe('C8'));
  });

  it('liest einen Stand mit früherem Vorschlag und behält die bestätigte Kennung', async () => {
    await AsyncStorage.setItem(
      'fb4:scheduleSetup',
      JSON.stringify({ endpunkte: ['INPBPI'], gruppenkennung: 'C8', gruppenkennungVorschlag: 'O7' }),
    );

    const { result } = renderHook(() => useEinrichtung());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.einrichtung).toEqual({ endpunkte: ['INPBPI'], gruppenkennung: 'C8' });
  });
});
