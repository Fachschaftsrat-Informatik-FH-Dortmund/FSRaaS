/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laden die Testersatzmodule */
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { QueryClient } from '@tanstack/react-query';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';

import { __eintraege, deleteItemAsync } from '@/areas/semester-ticket/testing/fakeSecureStore';
import { __dateien } from '@/areas/semester-ticket/testing/fakeFileSystem';
import { saveSession } from '@/auth/tokenStore';
import { queryPersister } from '@/state/queryClient';
import { writeJson } from '@/storage/kv';
import { __hebeSchreibsperreAufFuerTest } from '@/storage/loeschsperre';
import { SECURE_SCHLUESSEL } from '@/storage/secureSchluessel';
import { quelldateienUnter } from '@/testing/quelldateien';
import { loescheLokaleDaten } from './lokaleDatenLoeschen';

jest.mock('expo-file-system', () => require('@/areas/semester-ticket/testing/fakeFileSystem'));
jest.mock('expo-secure-store', () => require('@/areas/semester-ticket/testing/fakeSecureStore'));

async function befuellen() {
  __dateien.set('file:///dokumente/ticket.bin', 'x');
  __dateien.set('file:///cache/ticket-render-1.png', 'x');
  // Export des Stundenplans (`schedule/exportDatei.ts`) — bleibt nach dem Teilen liegen.
  __dateien.set('file:///cache/stundenplan.ics', 'x');
  for (const name of Object.values(SECURE_SCHLUESSEL)) __eintraege.set(name, 'geheim');
  await AsyncStorage.setItem('fb4:planStore', '[]');
  // Sicherung nicht lesbarer Stundenplan-Einträge (`schedule/planSicherung.ts`).
  await AsyncStorage.setItem('fb4:scheduleEntriesSicherung', '[]');
  await AsyncStorage.setItem('fb4:query-cache', '{}');
  await AsyncStorage.setItem('fb4:eigeneBewertungen', '{"kontoId":"a"}');
  await AsyncStorage.setItem('fb4:favoriteDishNotification', '"aus"');
}

beforeEach(async () => {
  __hebeSchreibsperreAufFuerTest();
  __dateien.clear();
  __eintraege.clear();
  await AsyncStorage.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('Nutzeraktion „Alle lokalen Daten löschen“', () => {
  it('entfernt Ticket, Zwischendateien, jeden SecureStore-Eintrag, App-Daten und Caches', async () => {
    await befuellen();
    const client = new QueryClient();
    client.setQueryData(['news'], [1]);
    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(true);

    await expect(loescheLokaleDaten(client)).resolves.toEqual([]);

    expect([...__dateien.keys()]).toEqual([]);
    expect([...__eintraege.keys()]).toEqual([]);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(notifee.cancelAllNotifications).toHaveBeenCalled();
    expect(BackgroundFetch.unregisterTaskAsync).toHaveBeenCalled();
  });

  it('nimmt danach keine Schreibvorgänge mehr an', async () => {
    await loescheLokaleDaten(new QueryClient());

    await writeJson('planStore', ['alt']);
    await saveSession({ accessToken: 'a', expiresAt: 0 });
    await queryPersister.persistClient({ timestamp: 1, buster: '', clientState: { queries: [], mutations: [] } });

    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect([...__eintraege.keys()]).toEqual([]);
  });

  it('meldet einen gescheiterten Teil und löscht die übrigen trotzdem', async () => {
    await befuellen();
    (deleteItemAsync as jest.Mock).mockRejectedValueOnce(new Error('keystore'));

    await expect(loescheLokaleDaten(new QueryClient())).resolves.toEqual(['ticket']);

    expect(__eintraege.has(SECURE_SCHLUESSEL.sitzung)).toBe(false);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});

// Wächter: Ein neuer Speicherort muss beim Löschen mitbedacht werden.
describe('Nutzeraktion „Alle lokalen Daten löschen“ — keine unbemerkten Speicherorte', () => {
  const src = join(__dirname, '..', '..');
  const quellen = quelldateienUnter(src, /\.tsx?$/)
    .filter((pfad) => !/\.test\.|[\\/]testing[\\/]/.test(pfad))
    .map((pfad) => ({ pfad: relative(src, pfad).replace(/\\/g, '/'), text: readFileSync(pfad, 'utf8') }));
  const mitImport = (paket: string) =>
    quellen.filter((q) => q.text.includes(`from '${paket}'`)).map((q) => q.pfad).sort();

  it('schreibt in den SecureStore nur unter Namen aus SECURE_SCHLUESSEL', () => {
    const namen = quellen.flatMap((q) =>
      [...q.text.matchAll(/setItemAsync\(\s*([^,]+),/g)].map((m) => m[1]!.trim()));
    expect(namen.length).toBeGreaterThan(0);
    for (const name of namen) {
      expect(name).toMatch(/^SECURE_SCHLUESSEL\.\w+$/);
      expect(Object.keys(SECURE_SCHLUESSEL)).toContain(name.split('.')[1]);
    }
  });

  it('nutzt SecureStore und AsyncStorage nur an den Stellen, die die Schreibsperre kennen', () => {
    expect(mitImport('expo-secure-store')).toEqual([
      'areas/semester-ticket/ticketAblage.ts', 'auth/tokenStore.ts',
    ]);
    expect(mitImport('@react-native-async-storage/async-storage')).toEqual([
      'state/queryClient.ts', 'storage/kv.ts',
    ]);
  });
});
