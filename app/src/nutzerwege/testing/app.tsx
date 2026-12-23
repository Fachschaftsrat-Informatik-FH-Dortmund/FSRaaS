import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';

// Hilfen für Tests, die die ganze App über den echten Router bedienen. Nur das
// Netz ist ersetzt: `antworten` ordnet Pfaden unter `/v1` ihre Antwort zu.

/** Antwort eines Servers, der gerade nicht arbeitet. */
export const GESTOERT = Symbol('gestoert');

/** Schlüssel ist der Pfad unter `/v1`, für Schreibzugriffe mit vorangestellter Methode („POST /…"). */
export type Antworten = Record<string, unknown>;

export async function starteApp(antworten: Antworten, pfad = '/') {
  Platform.OS = 'android'; // die Tab-Leiste von iOS zeichnet das System, nicht React
  onlineManager.setOnline(true);
  const unbekannt: string[] = [];
  const geschrieben: { weg: string; daten: unknown }[] = [];
  globalThis.fetch = jest.fn(async (eingabe: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof eingabe === 'string' ? eingabe : 'url' in eingabe ? eingabe.url : String(eingabe));
    const anfrage = typeof eingabe === 'object' && 'method' in eingabe ? eingabe : undefined;
    const methode = (anfrage?.method ?? init?.method ?? 'GET').toUpperCase();
    const ziel = decodeURIComponent(url.pathname).replace(/^\/v1/, '');
    const weg = methode === 'GET' ? ziel : `${methode} ${ziel}`;
    if (methode !== 'GET') {
      const text = anfrage ? await anfrage.clone().text() : String(init?.body ?? '');
      geschrieben.push({ weg, daten: text ? JSON.parse(text) : null });
    }
    const treffer = Object.keys(antworten).find((p) => new RegExp(`^${p}$`).test(weg));
    if (!treffer) unbekannt.push(weg);
    if (treffer && antworten[treffer] === GESTOERT) {
      return new Response(JSON.stringify({ code: 'nicht_verfuegbar' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(treffer ? antworten[treffer] : { code: 'nicht_gefunden' }), {
      status: treffer ? 200 : 404,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  renderRouter('./app', { initialUrl: pfad });
  await act(async () => {});
  return { unbekannt, geschrieben };
}

export const tippe = async (name: string | RegExp, rolle: 'button' | 'tab' | 'checkbox' | 'radio' | 'link' = 'button') => {
  const ziel = await screen.findByRole(rolle, { name });
  await act(async () => {
    fireEvent.press(ziel);
  });
};

export const erscheint = (text: string | RegExp) => waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0));

/** Tippt auf einen sichtbaren Text, wie es jemand ohne Vorleser tut. */
export const tippeText = async (text: string) => {
  const ziel = await screen.findByText(text);
  await act(async () => {
    fireEvent.press(ziel);
  });
};

/** Hinterlegt vor dem Start eine gültige Sitzung mit der Berechtigung „FB4-Angehörige". */
export function meldeAn() {
  const teil = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const accessToken = `${teil({ alg: 'none' })}.${teil({ sub: 'test', name: 'Test', groups: ['FB4-Studierende'] })}.x`;
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(
    JSON.stringify({ accessToken, expiresAt: Date.now() + 86_400_000 }),
  );
}
