import { useCallback } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Brightness from 'expo-brightness';

import { logError } from '@/errors/AppError';
import { useHelligkeitEinstellung } from './helligkeitEinstellung';

// Requirement „Erhöhte Bildschirmhelligkeit bei der Anzeige" (Capability
// `semester-ticket`, design.md Entscheidung 5).
//
// Android: nur die Helligkeit des App-Fensters, zurück über
// `restoreSystemBrightnessAsync` (Fenster folgt wieder dem System) — keine
// Berechtigung, keine Änderung der Systemeinstellung. iOS: Die Helligkeit ist
// systemweit; der vorherige Wert wird gemerkt und zurückgeschrieben.
//
// Die Schritte laufen nacheinander (Kette), damit ein schnelles Verlassen nach
// dem Öffnen nicht von einem verspäteten „Erhöhen" überholt wird.

export class HelligkeitSteuerung {
  private vorher: number | null = null;
  private erhoeht = false;
  private kette: Promise<void> = Promise.resolve();

  erhoehen(): Promise<void> {
    return this.einreihen(async () => {
      if (this.erhoeht) return;
      try {
        if (Platform.OS === 'ios') this.vorher = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(1);
        this.erhoeht = true;
      } catch (error) {
        logError('ticket.brightness.raise', error);
      }
    });
  }

  zuruecksetzen(): Promise<void> {
    return this.einreihen(async () => {
      if (!this.erhoeht) return;
      this.erhoeht = false;
      try {
        if (Platform.OS === 'ios') {
          if (this.vorher !== null) await Brightness.setBrightnessAsync(this.vorher);
        } else {
          await Brightness.restoreSystemBrightnessAsync();
        }
      } catch (error) {
        logError('ticket.brightness.restore', error);
      }
    });
  }

  private einreihen(schritt: () => Promise<void>): Promise<void> {
    this.kette = this.kette.then(schritt);
    return this.kette;
  }
}

/**
 * Erhöht die Helligkeit, solange die Ticketansicht im Vordergrund ist, ein
 * Ticket zeigt und die Einstellung aktiv ist. Zurückgesetzt wird beim Verlassen
 * der Ansicht, beim Abbau und sobald die App nicht mehr aktiv ist — unter iOS
 * schon bei `inactive`, damit ein Beenden im Hintergrund nichts hängen lässt.
 */
export function useTicketHelligkeit(ticketSichtbar: boolean): void {
  const { erhoehen, loaded } = useHelligkeitEinstellung();
  const soll = ticketSichtbar && loaded && erhoehen;

  useFocusEffect(
    useCallback(() => {
      if (!soll) return undefined;
      const steuerung = new HelligkeitSteuerung();
      if (AppState.currentState === 'active') void steuerung.erhoehen();
      const abo = AppState.addEventListener('change', (zustand) => {
        if (zustand === 'active') void steuerung.erhoehen();
        else void steuerung.zuruecksetzen();
      });
      return () => {
        abo.remove();
        void steuerung.zuruecksetzen();
      };
    }, [soll]),
  );
}
