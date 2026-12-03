import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as Brightness from 'expo-brightness';

import { writeJson, clearAll } from '@/storage/kv';
import { HelligkeitSteuerung, useTicketHelligkeit } from './helligkeit';
import { __resetTicketHelligkeitForTest } from './helligkeitEinstellung';

jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn(async () => 0.3),
  setBrightnessAsync: jest.fn(async () => {}),
  restoreSystemBrightnessAsync: jest.fn(async () => {}),
}));

// `useFocusEffect` verhält sich hier wie `useEffect`: Fokus = Einhängen,
// Verlassen der Ansicht = Abbau.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (effekt: () => void | (() => void)) => useEffect(effekt, [effekt]) };
});

const brightness = Brightness as jest.Mocked<typeof Brightness>;
let appStateHoerer: ((s: AppStateStatus) => void) | null = null;

beforeEach(async () => {
  jest.clearAllMocks();
  await clearAll();
  __resetTicketHelligkeitForTest();
  appStateHoerer = null;
  // Im Jest-Ersatz von React Native ist `currentState` keine einfache Eigenschaft.
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_typ, hoerer) => {
    appStateHoerer = hoerer as (s: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function warten() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('Erhöhte Bildschirmhelligkeit bei der Anzeige', () => {
  describe('Steuerung je Plattform', () => {
    it('Android: erhöht nur die Fensterhelligkeit und gibt sie danach an das System zurück', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const s = new HelligkeitSteuerung();
      await s.erhoehen();
      expect(brightness.setBrightnessAsync).toHaveBeenCalledWith(1);
      expect(brightness.getBrightnessAsync).not.toHaveBeenCalled();

      await s.zuruecksetzen();
      expect(brightness.restoreSystemBrightnessAsync).toHaveBeenCalledTimes(1);
    });

    it('iOS: merkt sich den vorherigen Wert und schreibt ihn zurück', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      const s = new HelligkeitSteuerung();
      await s.erhoehen();
      await s.zuruecksetzen();
      expect(brightness.setBrightnessAsync.mock.calls).toEqual([[1], [0.3]]);
    });

    it('setzt nicht zurück, was nie erhöht wurde, und erhöht nicht doppelt', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      const s = new HelligkeitSteuerung();
      await s.zuruecksetzen();
      expect(brightness.setBrightnessAsync).not.toHaveBeenCalled();
      await s.erhoehen();
      await s.erhoehen();
      expect(brightness.setBrightnessAsync).toHaveBeenCalledTimes(1);
    });

    it('lässt ein schnelles Verlassen nicht von einem verspäteten Erhöhen überholen', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      const s = new HelligkeitSteuerung();
      void s.erhoehen();
      await s.zuruecksetzen();
      expect(brightness.setBrightnessAsync.mock.calls).toEqual([[1], [0.3]]);
    });
  });

  describe('Helligkeit beim Verlassen zurückgesetzt', () => {
    it('erhöht beim Öffnen und setzt beim Verlassen der Ansicht zurück', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      const { unmount } = renderHook(() => useTicketHelligkeit(true));
      await warten();
      expect(brightness.setBrightnessAsync).toHaveBeenLastCalledWith(1);

      unmount();
      await warten();
      expect(brightness.setBrightnessAsync).toHaveBeenLastCalledWith(0.3);
    });
  });

  describe('App wechselt in den Hintergrund', () => {
    it('setzt zurück, sobald die App nicht mehr aktiv ist, und erhöht bei der Rückkehr erneut', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      renderHook(() => useTicketHelligkeit(true));
      await warten();
      expect(brightness.setBrightnessAsync).toHaveBeenCalledTimes(1);

      await act(async () => appStateHoerer?.('inactive'));
      await warten();
      expect(brightness.restoreSystemBrightnessAsync).toHaveBeenCalledTimes(1);

      await act(async () => appStateHoerer?.('active'));
      await warten();
      expect(brightness.setBrightnessAsync).toHaveBeenCalledTimes(2);
    });
  });

  describe('Einstellung deaktiviert', () => {
    it('lässt die Helligkeit unverändert, wenn die Einstellung aus ist', async () => {
      await writeJson('ticketBrightness', false);
      renderHook(() => useTicketHelligkeit(true));
      await warten();
      await warten();
      expect(brightness.setBrightnessAsync).not.toHaveBeenCalled();
    });

    it('lässt die Helligkeit unverändert, solange kein Ticket angezeigt wird', async () => {
      renderHook(() => useTicketHelligkeit(false));
      await warten();
      expect(brightness.setBrightnessAsync).not.toHaveBeenCalled();
    });
  });
});
