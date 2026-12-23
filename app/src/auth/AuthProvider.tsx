import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { wechsleKonto } from '@/areas/canteen/eigeneBewertungen';
import { AppError, logError } from '@/errors/AppError';
import { meldeTokengeberAn } from '@/net/geschuetzt';
import { raeumeEigeneDatenBeimAbmelden } from '@/state/abmeldung';
import { verwerfeGeschuetzteAbfragen } from '@/state/geschuetzteAbfragen';
import { meldeKontogeberAn } from '@/state/konto';
import type { AdminRole } from './claims';
import { decodeJwt, displayNameFromClaims, istFb4AngehoerigAusClaims, rolesFromClaims } from './claims';
import * as oidc from './oidc';
import { needsRefresh, sessionFromTokenResponse, type StoredSession } from './session';
import { clearSession, loadSession, saveSession } from './tokenStore';

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'unavailable';

export interface AuthValue {
  status: AuthStatus;
  roles: AdminRole[];
  displayName?: string;
  /** Stabile Konto-Kennung (`sub`), nur angemeldet. */
  kontoId?: string;
  /** Berechtigung für Stundenplan- und Raumdaten (ADR 0022). */
  istFb4Angehoerig: boolean;
  /** Öffnet den Systembrowser für die Anmeldung (SEC-F-040). */
  signIn: () => Promise<void>;
  /** Lokales Entfernen (DATA-F-130) und serverseitige Abmeldung (IDENT-F-140). */
  signOut: () => Promise<void>;
  /**
   * Verlangt eine neue Anmeldung im Systembrowser. `false`, wenn sie ein anderes
   * Konto ergibt; die bisherige Sitzung bleibt dann unverändert.
   */
  erneutAnmelden: () => Promise<boolean>;
  /** Erneuert die Sitzung sofort; `false`, wenn der Anbieter sie endgültig ablehnt. */
  sitzungGilt: () => Promise<boolean>;
  /** Entfernt die Sitzung nur vom Gerät, etwa weil das Konto gelöscht ist. */
  verwerfeSitzung: () => Promise<void>;
  /**
   * Gültiges Zugriffstoken, bei Bedarf erneuert (IDENT-N-030); null wenn nicht
   * angemeldet. Scheitert die Erneuerung nur vorübergehend, wirft die Funktion
   * einen wiederholbaren {@link AppError}; die Sitzung bleibt bestehen.
   */
  getAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthValue | null>(null);

function derive(session: StoredSession | null) {
  const claims = decodeJwt(session?.idToken ?? session?.accessToken);
  return {
    roles: session ? rolesFromClaims(claims) : [],
    istFb4Angehoerig: session ? istFb4AngehoerigAusClaims(claims) : false,
    displayName: session ? displayNameFromClaims(claims) : undefined,
    kontoId: session ? claims?.sub : undefined,
  };
}

/** Vorübergehend gescheiterte Erneuerung als wiederholbarer Fehler. */
function erneuerungsFehler(error: unknown): AppError {
  const { kind: erkannt } = AppError.from(error);
  // Unlesbare Antwort (5xx mit HTML-Seite) oder OAuth-Fehlercode: Der Anbieter
  // wurde erreicht, hat aber nicht geliefert.
  const vomAnbieter = error instanceof SyntaxError || typeof (error as { code?: unknown })?.code === 'string';
  const kind = erkannt !== 'unknown' ? erkannt : vomAnbieter ? 'server' : 'auth';
  return new AppError({ kind, message: `error.${kind === 'auth' ? 'unknown' : kind}`, retryable: true, cause: error });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>(
    oidc.isConfigured() ? 'loading' : 'unavailable',
  );
  // Aktuelle Sitzung für getAccessToken: Ein Aufrufer, der die Funktion vor einer
  // Erneuerung erhalten hat, darf nicht das verbrauchte Refresh-Token sehen.
  const sessionRef = useRef<StoredSession | null>(null);
  // Verhindert parallele Erneuerungen desselben Refresh-Tokens.
  const refreshing = useRef<Promise<string | null> | null>(null);
  const queryClient = useQueryClient();
  // Erfüllt, sobald die abgelegte Sitzung gelesen ist: Wer beim Start schon ein
  // Token braucht, wartet darauf, statt als „nicht angemeldet" zu gelten.
  const [laden] = useState(() => {
    let fertig = () => {};
    const bereit = new Promise<void>((resolve) => {
      fertig = resolve;
    });
    if (!oidc.isConfigured()) fertig();
    return { bereit, fertig };
  });

  useEffect(() => {
    if (!oidc.isConfigured()) return;
    let aktiv = true;
    loadSession()
      .then((s) => {
        if (!aktiv) return;
        sessionRef.current = s;
        setSession(s);
        setStatus(s ? 'signed-in' : 'signed-out');
      })
      .catch((error) => {
        if (!aktiv) return;
        logError('auth.load', error);
        setStatus('signed-out');
      })
      .finally(laden.fertig);
    return () => {
      aktiv = false;
    };
  }, [laden]);

  const persist = useCallback(async (s: StoredSession | null) => {
    sessionRef.current = s;
    setSession(s);
    setStatus(s ? 'signed-in' : 'signed-out');
    if (s) {
      await saveSession(s);
      return;
    }
    // Abmelden und endgültiger Ablauf: Raum- und Prüfungsplandaten gehen mit.
    verwerfeGeschuetzteAbfragen(queryClient);
    await clearSession();
  }, [queryClient]);

  const signIn = useCallback(async () => {
    const tokens = await oidc.signInInteractive();
    const neu = sessionFromTokenResponse(tokens);
    // Die Spiegelung eines anderen Kontos geht, bevor die neue Sitzung gilt.
    const { kontoId } = derive(neu);
    if (kontoId) await wechsleKonto(kontoId).catch((error) => logError('auth.kontowechsel', error));
    await persist(neu);
  }, [persist]);

  const erneutAnmelden = useCallback(async () => {
    const { kontoId } = derive(sessionRef.current);
    const neu = sessionFromTokenResponse(await oidc.signInInteractive({ erneut: true }));
    if (!kontoId || derive(neu).kontoId !== kontoId) return false;
    await persist(neu);
    return true;
  }, [persist]);

  const verwerfeSitzung = useCallback(async () => {
    try {
      await persist(null);
    } finally {
      await raeumeEigeneDatenBeimAbmelden(queryClient);
    }
  }, [persist, queryClient]);

  const signOut = useCallback(async () => {
    const current = sessionRef.current;
    await verwerfeSitzung();
    try {
      await oidc.endSession(current?.idToken);
    } catch (error) {
      // Die lokale Abmeldung ist bereits erfolgt; die serverseitige darf sie
      // nicht rückgängig machen, aber der Fehler wird protokolliert (SEC-F-060).
      logError('auth.endSession', error);
    }
  }, [verwerfeSitzung]);

  const erneuern = useCallback(
    async (alt: StoredSession): Promise<string | null> => {
      let next: StoredSession;
      try {
        const tokens = await oidc.refreshTokens(alt.refreshToken!);
        // Eine Antwort ohne Token und ohne OAuth-Fehler reicht die Bibliothek durch.
        if (!tokens.accessToken) throw new SyntaxError('Antwort ohne Zugriffstoken');
        next = sessionFromTokenResponse(tokens);
      } catch (error) {
        // Inzwischen ab- oder neu angemeldet: Das Ergebnis betrifft niemanden mehr.
        if (sessionRef.current !== alt) return sessionRef.current?.accessToken ?? null;
        logError('auth.refresh', error);
        // Nur die endgültige Ablehnung des Refresh-Tokens beendet die Sitzung.
        if ((error as { code?: unknown })?.code !== 'invalid_grant') throw erneuerungsFehler(error);
        await persist(null);
        return null;
      }
      if (sessionRef.current !== alt) return sessionRef.current?.accessToken ?? null;
      // Misslingt nur das Ablegen, gilt die neue Sitzung im Speicher weiter.
      await persist(next).catch((error) => logError('auth.persist', error));
      return next.accessToken;
    },
    [persist],
  );

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    await laden.bereit;
    const aktuell = sessionRef.current;
    if (!aktuell) return null;
    if (!needsRefresh(aktuell)) return aktuell.accessToken;
    if (!aktuell.refreshToken) {
      await persist(null);
      return null;
    }
    refreshing.current ??= erneuern(aktuell).finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }, [persist, erneuern, laden]);

  const sitzungGilt = useCallback(async (): Promise<boolean> => {
    // Eine schon laufende Erneuerung sagt nichts über den Stand von jetzt.
    await refreshing.current?.catch(() => null);
    const aktuell = sessionRef.current;
    if (!aktuell?.refreshToken) return false;
    refreshing.current ??= erneuern(aktuell).finally(() => {
      refreshing.current = null;
    });
    return (await refreshing.current) !== null;
  }, [erneuern]);

  // Layout-Effekt: angemeldet, bevor die Abfrage-Effekte darunter laufen.
  useLayoutEffect(() => meldeTokengeberAn(getAccessToken), [getAccessToken]);
  useLayoutEffect(
    () => meldeKontogeberAn(async () => {
      await laden.bereit;
      return derive(sessionRef.current).kontoId ?? null;
    }),
    [laden],
  );

  const value = useMemo<AuthValue>(() => {
    const { roles, displayName, kontoId, istFb4Angehoerig } = derive(session);
    return {
      status, roles, displayName, kontoId, istFb4Angehoerig,
      signIn, signOut, erneutAnmelden, sitzungGilt, verwerfeSitzung, getAccessToken,
    };
  }, [status, session, signIn, signOut, erneutAnmelden, sitzungGilt, verwerfeSitzung, getAccessToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth muss innerhalb von <AuthProvider> stehen.');
  return ctx;
}

/** ADMIN-F-020: trägt das angemeldete Konto mindestens eine Verwaltungsrolle? */
export function useHasAdminRole(): boolean {
  return useAuth().roles.length > 0;
}
