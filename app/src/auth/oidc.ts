// Kapselung der OIDC-Mechanik gegen Authentik (INT-012, ADR 0010):
// Authorization-Code-Fluss mit PKCE im Systembrowser — die App nimmt niemals
// Zugangsdaten entgegen (SEC-F-040). Diese Datei ist die einzige Stelle mit
// direktem expo-auth-session-Bezug; die übrige Anmeldelogik ist davon getrennt
// und ohne Browser testbar.

import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { config } from '@/config';
import { AppError } from '@/errors/AppError';

WebBrowser.maybeCompleteAuthSession();

// `profile` liefert bei Authentik standardmäßig den `groups`-Claim (Default-
// Scope-Mapping „OpenID 'profile'"); ein eigener `groups`-Scope ist nicht nötig
// und würde bei fehlender Definition ein `invalid_scope` auslösen.
const SCOPES = ['openid', 'profile', 'email', 'offline_access'];

/**
 * Im Web muss der Rücksprung auf der ausgelieferten Oberfläche selbst landen: Nur
 * dort läuft `maybeCompleteAuthSession`. Der Schrägstrich am Ende gehört dazu, die
 * Weiterleitung von `/admin` auf `/admin/` würde den Anmeldecode verwerfen.
 */
function webRedirectUri(): string {
  const origin = globalThis.location?.origin;
  return origin ? `${origin}${process.env.EXPO_BASE_URL ?? ''}/` : '';
}

export const redirectUri =
  Platform.OS === 'web' ? webRedirectUri() : AuthSession.makeRedirectUri({ scheme: 'fb4', path: 'auth' });

/** Meldungsschlüssel, an dem Aufrufer einen Abbruch durch die Person erkennen. */
export const ANMELDUNG_ABGEBROCHEN = 'admin.signInCancelled';

/** Pfad der Löschseite und ihre Rückleitung (INT-012). */
const LOESCHSEITE = '/if/flow/fb4-konto-loeschen/';
const GELOESCHT = 'konto=geloescht';

export interface OidcTokens {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresIn?: number;
}

export function isConfigured(): boolean {
  return Boolean(config.authIssuer);
}

async function discovery(): Promise<AuthSession.DiscoveryDocument> {
  if (!isConfigured()) {
    throw new AppError({ kind: 'auth', message: 'admin.authNotConfigured', retryable: false });
  }
  // expo-auth-session hängt „/.well-known/…" an. Der Issuer endet bei Authentik auf
  // einen Schrägstrich, und den doppelten beantwortet Authentik mit 404.
  const d = await AuthSession.fetchDiscoveryAsync(config.authIssuer.replace(/\/+$/, ''));
  // Vor dem Aufruf schneidet expo-auth-session einen Schrägstrich am Ende ab; ohne ihn
  // antwortet Authentik am Token-Endpunkt mit 404. Die leere Abfrage schützt ihn.
  return { ...d, tokenEndpoint: d.tokenEndpoint?.replace(/\/$/, '/?') };
}

function toTokens(res: AuthSession.TokenResponse): OidcTokens {
  return {
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    idToken: res.idToken,
    expiresIn: res.expiresIn,
  };
}

/**
 * Interaktive Anmeldung (öffnet den Systembrowser). `erneut` verlangt sie auch
 * dann, wenn im Browser noch eine Sitzung besteht.
 */
export async function signInInteractive({ erneut = false }: { erneut?: boolean } = {}): Promise<OidcTokens> {
  const d = await discovery();
  const request = new AuthSession.AuthRequest({
    clientId: config.authClientId,
    redirectUri,
    scopes: SCOPES,
    usePKCE: true,
    ...(erneut ? { prompt: AuthSession.Prompt.Login } : {}),
  });
  abmeldefensterSchliessen?.();
  const result = await request.promptAsync(d);
  if (result.type === 'dismiss' || result.type === 'cancel') {
    throw new AppError({ kind: 'auth', message: ANMELDUNG_ABGEBROCHEN, retryable: true });
  }
  if (result.type !== 'success' || !result.params.code) {
    throw new AppError({ kind: 'auth', message: 'admin.signInFailed', retryable: true });
  }
  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId: config.authClientId,
      code: result.params.code,
      redirectUri,
      extraParams: { code_verifier: request.codeVerifier ?? '' },
    },
    d,
  );
  return toTokens(token);
}

/** IDENT-N-030: Zugriffstoken über das Refresh-Token erneuern. */
export async function refreshTokens(refreshToken: string): Promise<OidcTokens> {
  const d = await discovery();
  const token = await AuthSession.refreshAsync({ clientId: config.authClientId, refreshToken }, d);
  return toTokens(token);
}

/** Schließt ein noch offenes Abmeldefenster; nur im Web gesetzt. */
let abmeldefensterSchliessen: (() => void) | null = null;

/** IDENT-F-140: serverseitige Abmeldung beim Identitätsanbieter (RP-Initiated Logout). */
export async function endSession(idToken: string | undefined): Promise<void> {
  const d = await discovery();
  if (!d.endSessionEndpoint) return;
  const params = new URLSearchParams({
    post_logout_redirect_uri: redirectUri,
    client_id: config.authClientId,
  });
  if (idToken) params.set('id_token_hint', idToken);
  abmeldefensterSchliessen?.();
  const fenster = WebBrowser.openAuthSessionAsync(`${d.endSessionEndpoint}?${params.toString()}`, redirectUri);
  if (Platform.OS !== 'web') {
    await fenster;
    return;
  }
  // Im Web bleibt die Oberfläche neben dem Fenster bedienbar. Solange es offen ist,
  // öffnet expo-web-browser kein weiteres: „Anmelden" bliebe ohne sichtbare Wirkung.
  let schliessen = () => {};
  const geschlossen = new Promise<void>((resolve) => {
    schliessen = () => {
      WebBrowser.dismissAuthSession();
      resolve();
    };
  });
  abmeldefensterSchliessen = schliessen;
  try {
    await Promise.race([fenster, geschlossen]);
  } finally {
    if (abmeldefensterSchliessen === schliessen) abmeldefensterSchliessen = null;
  }
}

/**
 * Öffnet die Seite, auf der die angemeldete Person ihr Konto selbst löscht.
 * `true` nur, wenn die Seite nach der Löschung in die App zurückgeleitet hat.
 */
export async function oeffneKontoLoeschseite(): Promise<boolean> {
  const seite = new URL(LOESCHSEITE, config.authIssuer).toString();
  abmeldefensterSchliessen?.();
  const ergebnis = await WebBrowser.openAuthSessionAsync(seite, redirectUri);
  return ergebnis.type === 'success' && (ergebnis.url.split('?')[1] ?? '').split('#')[0]!.split('&').includes(GELOESCHT);
}
