import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RequiresConsent } from '@/consent/RequiresConsent';
import { logError } from '@/errors/AppError';
import { RADIUS, useTheme } from '@/theme';
import { SymbolText } from '@/ui/AppSymbol';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { AppButton, MessageView, SegmentedControl } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { useTicketAusschnitt } from '../api';
import { darstellungFuer, type Darstellung } from '../ausschnitt';
import { useTicketHelligkeit } from '../helligkeit';
import { ticketLaden, ticketLoeschen, type GeladenesTicket } from '../ticketAblage';
import { TicketImportFehler, ticketImportieren } from '../ticketImport';
import { TicketBild } from '../ui/TicketBild';

// Semesterticket (Capability `semester-ticket`, Roadmap-Schritt 8). Das Ticket
// ist eine Funktion mit personenbezogenen Daten und liegt hinter dem
// Zustimmungs-Gate (SHELL-F-030, SEC-F-010). Im Web-Export gibt es keinen
// gesicherten Systemspeicher; dort steht nur ein Hinweis (design.md,
// Entscheidung 7).

type Zustand =
  | { phase: 'laden' }
  | { phase: 'leer' }
  | { phase: 'lesefehler' }
  | { phase: 'anzeige'; ticket: GeladenesTicket };

type ImportFehler = 'format' | 'zuGross' | 'speichern' | 'unbekannt';

export function TicketScreen() {
  const { t } = useTranslation();
  if (Platform.OS === 'web') {
    return (
      <Screen>
        <MessageView symbol="smartphone" title={t('ticket.nurAppTitel')} body={t('ticket.nurAppHinweis')} />
      </Screen>
    );
  }
  return (
    <RequiresConsent>
      <TicketInhalt />
    </RequiresConsent>
  );
}

function TicketInhalt() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [zustand, setZustand] = useState<Zustand>({ phase: 'laden' });
  const [importLaeuft, setImportLaeuft] = useState(false);
  const [importFehler, setImportFehler] = useState<ImportFehler | null>(null);
  const [loeschenFragen, setLoeschenFragen] = useState(false);
  const [loeschenFehler, setLoeschenFehler] = useState(false);
  const [ganzesDokument, setGanzesDokument] = useState(false);
  const ausschnitt = useTicketAusschnitt();

  const neuLaden = useCallback(
    () =>
      ticketLaden().then(
        (ticket) => setZustand(ticket ? { phase: 'anzeige', ticket } : { phase: 'leer' }),
        // ticketLaden hat den Fehler bereits protokolliert (SEC-F-060).
        () => setZustand({ phase: 'lesefehler' }),
      ),
    [],
  );

  useEffect(() => {
    let aktiv = true;
    ticketLaden().then(
      (ticket) => aktiv && setZustand(ticket ? { phase: 'anzeige', ticket } : { phase: 'leer' }),
      () => aktiv && setZustand({ phase: 'lesefehler' }),
    );
    return () => {
      aktiv = false;
    };
  }, []);

  useTicketHelligkeit(zustand.phase === 'anzeige');

  async function importieren() {
    setImportFehler(null);
    setLoeschenFehler(false);
    setImportLaeuft(true);
    try {
      const ergebnis = await ticketImportieren();
      if (ergebnis.status === 'importiert') {
        setGanzesDokument(false);
        await neuLaden();
      }
    } catch (error) {
      if (error instanceof TicketImportFehler) {
        setImportFehler(error.grund);
      } else {
        logError('ticket.import', error);
        setImportFehler('unbekannt');
      }
    } finally {
      setImportLaeuft(false);
    }
  }

  async function loeschen() {
    setLoeschenFragen(false);
    try {
      await ticketLoeschen();
      setImportFehler(null);
      setLoeschenFehler(false);
      setZustand({ phase: 'leer' });
    } catch {
      // ticketLoeschen hat protokolliert; sichtbar machen statt verschlucken.
      setLoeschenFehler(true);
    }
  }

  const fehlerHinweis =
    importFehler !== null || loeschenFehler ? (
      <View accessibilityRole="alert" style={[styles.fehler, { borderColor: colors.danger }]}>
        <SymbolText symbol="warnung" color={colors.danger} size={15} textStyle={styles.fehlerTitel}>
          {loeschenFehler ? t('ticket.loeschen') : t('ticket.importFehlerTitel')}
        </SymbolText>
        <Text style={{ color: colors.text }}>
          {loeschenFehler ? t('ticket.loeschenFehler') : t(`ticket.importFehler.${importFehler}`)}
        </Text>
      </View>
    ) : null;

  const loeschDialog = (
    <ConfirmDialog
      visible={loeschenFragen}
      title={t('ticket.loeschen')}
      message={t('ticket.loeschenFrage')}
      onDismiss={() => setLoeschenFragen(false)}
      actions={[
        { label: t('ticket.loeschenBestaetigen'), variant: 'destructive', onPress: () => void loeschen() },
        { label: t('common.cancel'), variant: 'secondary', onPress: () => setLoeschenFragen(false) },
      ]}
    />
  );

  if (zustand.phase === 'laden' || importLaeuft) {
    return (
      <Screen>
        <MessageView busy title={importLaeuft ? t('ticket.importLaeuft') : t('ticket.laden')} />
      </Screen>
    );
  }

  if (zustand.phase === 'leer') {
    return (
      <Screen scroll tight>
        {fehlerHinweis}
        <MessageView
          symbol="ticket"
          title={t('ticket.leerTitel')}
          body={t('ticket.leerHinweis')}
          action={<AppButton label={t('ticket.importieren')} onPress={() => void importieren()} />}
        />
      </Screen>
    );
  }

  if (zustand.phase === 'lesefehler') {
    return (
      <Screen scroll tight>
        {fehlerHinweis}
        <MessageView
          symbol="warnung"
          title={t('ticket.lesefehlerTitel')}
          body={t('ticket.lesefehlerHinweis')}
          action={
            <View style={styles.aktionen}>
              <AppButton label={t('ticket.loeschen')} variant="destructive" onPress={() => setLoeschenFragen(true)} />
            </View>
          }
        />
        {loeschDialog}
      </Screen>
    );
  }

  const { ticket } = zustand;
  const ausschnittDarstellung = darstellungFuer(
    { art: ticket.meta.art, seiteBreitePt: ticket.meta.seiteBreitePt, seiteHoehePt: ticket.meta.seiteHoehePt },
    ausschnitt.data,
  );
  const darstellung: Darstellung = ganzesDokument ? { modus: 'gesamt', grund: 'nichtGepflegt' } : ausschnittDarstellung;
  const datum = new Date(ticket.meta.importiertAm).toLocaleDateString(
    i18n.language.startsWith('en') ? 'en-GB' : 'de-DE',
    { day: '2-digit', month: '2-digit', year: 'numeric' },
  );
  const passtNicht =
    ausschnittDarstellung.modus === 'gesamt' &&
    (ausschnittDarstellung.grund === 'ausserhalb' || ausschnittDarstellung.grund === 'keineFlaeche');

  return (
    <View style={[styles.anzeige, { backgroundColor: colors.background }]}>
      {fehlerHinweis}
      {ausschnittDarstellung.modus === 'ausschnitt' ? (
        <SegmentedControl<'ausschnitt' | 'gesamt'>
          label={t('ticket.anzeigeLabel')}
          value={ganzesDokument ? 'gesamt' : 'ausschnitt'}
          onChange={(wert) => setGanzesDokument(wert === 'gesamt')}
          options={[
            { value: 'ausschnitt', label: t('ticket.ausschnitt') },
            { value: 'gesamt', label: t('ticket.ganzesDokument') },
          ]}
        />
      ) : null}
      {passtNicht ? (
        <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('ticket.ausschnittPasstNicht')}</Text>
      ) : null}

      <TicketBild
        // Neuer Schlüssel bei anderem Ticket oder anderer Darstellung: Zoom zurück auf Ausgang.
        key={`${ticket.meta.importiertAm}-${darstellung.modus}`}
        bildUri={ticket.bildUri}
        breitePx={ticket.meta.breitePx}
        hoehePx={ticket.meta.hoehePx}
        darstellung={darstellung}
        beschreibung={t('ticket.bildBeschreibung', { datum })}
      />

      <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('ticket.importiertAm', { datum })}</Text>
      <View style={styles.aktionen}>
        <AppButton label={t('ticket.ersetzen')} variant="secondary" onPress={() => void importieren()} />
        <AppButton label={t('ticket.loeschen')} variant="destructive" onPress={() => setLoeschenFragen(true)} />
      </View>
      {loeschDialog}
    </View>
  );
}

const styles = StyleSheet.create({
  anzeige: { flex: 1, padding: 12, gap: 10 },
  aktionen: { gap: 8, alignSelf: 'stretch' },
  hinweis: { fontSize: 13, fontVariant: ['tabular-nums'] },
  fehler: { borderWidth: 1, borderRadius: RADIUS.flaeche, padding: 12, gap: 4 },
  fehlerTitel: { fontWeight: '600' },
});
