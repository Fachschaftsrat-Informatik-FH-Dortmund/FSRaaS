import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNavigation, usePreventRemove, type NavigationAction } from 'expo-router/react-navigation';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';

import { useTheme } from '@/theme';
import { SCHEDULE_PALETTE } from '@/theme/tokens';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { anzeigeFarbe, farbeFuerVeranstaltung, textfarbeFuerHintergrund } from '../farbe';
import { ermittleKonflikte } from '../konflikt';
import { useAnsichtEinstellungen } from '../ansichtEinstellungen';
import {
  MODULNAME_MAX_LAENGE,
  eigenerNameVon,
  modulSchluesselVon,
  offiziellerTitel as titelVon,
  useModulnamen,
} from '../modulnamen';
import { useScheduleEntries, wiederkehrendAusZeitraum, wochentagEigenerTermin } from '../planStore';
import { raumAngabe, zeitAngabe } from '../pruefungen';
import { istAktiv } from '../time';
import type { PlanEntry } from '../typen';
import { PRUEFUNG_SYMBOL } from '../ui/pruefungSymbol';
import { SCHLUSS_SYMBOL, SchlussZeile } from '../ui/SchlussZeile';
import { endeDesNaechstenVorkommens } from '../wochenrechnung';

/** Schlüssel der automatischen Farbvergabe (`farbe.ts`) für einen Planeintrag — courseId, ersatzweise Name/Titel (wie `kursbaum.ts`). */
function automatikSchluessel(entry: PlanEntry): string {
  if (entry.kind === 'offiziell') return entry.courseId.trim() !== '' ? entry.courseId : entry.name;
  if (entry.kind === 'pruefung') return entry.modulnummer ?? entry.bezeichnung;
  return entry.title;
}

// Termindetails (Requirement „Anzeige der Termindetails"). Der Bildschirm zeigt
// alle Angaben des Eintrags und trägt die Bedienwege, die die Anforderungen
// ausdrücklich als sichtbar verlangen: Farbwahl je Termin, Deaktivieren mit den
// zwei Reichweiten (Requirement „Deaktivieren eines Termins"), Bearbeiten und
// Löschen eines eigenen Termins sowie die bewusste Übernahme trotz Konflikt.
//
// Er schreibt ausschließlich über `planStore.ts`, also rein gerätelokal
// (DATA-F-010).

const MINUTEN_JE_STUNDE = 60;

function formatZeit(minutenSeitMitternacht: number): string {
  const stunden = Math.floor(minutenSeitMitternacht / MINUTEN_JE_STUNDE);
  const minuten = minutenSeitMitternacht % MINUTEN_JE_STUNDE;
  return `${String(stunden).padStart(2, '0')}:${String(minuten).padStart(2, '0')}`;
}

function formatZeitpunkt(unixSekunden: number): string {
  const datum = new Date(unixSekunden * 1000);
  const tag = String(datum.getDate()).padStart(2, '0');
  const monat = String(datum.getMonth() + 1).padStart(2, '0');
  const uhrzeit = `${String(datum.getHours()).padStart(2, '0')}:${String(datum.getMinutes()).padStart(2, '0')}`;
  return `${tag}.${monat}. ${uhrzeit}`;
}

function formatDatum(unixSekunden: number): string {
  const datum = new Date(unixSekunden * 1000);
  return `${String(datum.getDate()).padStart(2, '0')}.${String(datum.getMonth() + 1).padStart(2, '0')}.${datum.getFullYear()}`;
}

/** `Date` (nur Kalendertag zählt) als Unix-Sekunden zur Mittagszeit — unempfindlich gegenüber Zeitzonen-Randfällen. */
function dateZuUnixMittag(datum: Date): number {
  return Math.floor(new Date(datum.getFullYear(), datum.getMonth(), datum.getDate(), 12, 0, 0).getTime() / 1000);
}

export function TerminDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const {
    entries,
    loaded,
    deaktivierungSetzen,
    farbeSetzen,
    farbeAufAutomatikSetzen,
    farbeFuerModulSetzen,
    entfernen,
    konfliktAnnehmen,
    aktualisieren,
  } = useScheduleEntries();
  const { einstellungen: ansichtEinstellungen } = useAnsichtEinstellungen();
  const { namen: modulnamen, loaded: modulnamenGeladen, setzen: modulnameSetzen, entfernen: modulnameEntfernen } =
    useModulnamen();
  const [loeschenBestaetigen, setLoeschenBestaetigen] = useState(false);
  const jetztSek = Math.floor(Date.now() / 1000);

  const entry = entries.find((e) => e.id === params.id);

  // Requirement „Farbwahl je Termin", Szenario „Geltungsbereich erfragen": vor
  // dem Verlassen der Ansicht nach einer Farbänderung erfragen, ob sie für
  // alle Veranstaltungen des Moduls oder nur für den geöffneten Termin gelten
  // soll. Nur ein offizieller Termin gehört einem Modul an; ein eigener
  // Termin trägt seine Farbe allein und braucht keine Rückfrage.
  const navigation = useNavigation();
  const [farbeGeaendert, setFarbeGeaendert] = useState(false);
  const [pendingAction, setPendingAction] = useState<NavigationAction | null>(null);
  usePreventRemove(farbeGeaendert && entry?.kind === 'offiziell', ({ data }) => {
    setPendingAction(data.action);
  });

  function geltungsbereichEinzeln() {
    if (pendingAction) navigation.dispatch(pendingAction);
    setPendingAction(null);
    setFarbeGeaendert(false);
  }
  function geltungsbereichModul() {
    if (entry && entry.kind === 'offiziell') farbeFuerModulSetzen(entry.courseId, entry.name, entry.color);
    if (pendingAction) navigation.dispatch(pendingAction);
    setPendingAction(null);
    setFarbeGeaendert(false);
  }

  if (!loaded || !modulnamenGeladen) {
    return (
      <Screen center>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  if (!entry) {
    return (
      <Screen center>
        <MessageView
          symbol="—"
          title={t('schedule.detailFehltTitel')}
          body={t('schedule.detailFehltHinweis')}
          action={<AppButton label={t('common.back')} onPress={() => router.back()} />}
        />
      </Screen>
    );
  }

  const tagesTermine = entries.filter((e) => e.weekday === entry.weekday);
  const konflikte = ermittleKonflikte(tagesTermine, jetztSek);
  const offeneGegenparts = konflikte.offen
    .filter((paar) => paar.a.id === entry.id || paar.b.id === entry.id)
    .map((paar) => (paar.a.id === entry.id ? paar.b : paar.a));
  const angenommeneGegenparts = konflikte.angenommen
    .filter((paar) => paar.a.id === entry.id || paar.b.id === entry.id)
    .map((paar) => (paar.a.id === entry.id ? paar.b : paar.a));

  // Requirement „Farbwahl je Termin", Szenario „Zurück zur Automatik": die
  // automatisch vergebene Farbe lässt sich jederzeit neu berechnen — sie wird
  // nirgends als eigener Zustand geführt (`farbe.ts` ist deterministisch).
  const automatischeFarbe = farbeFuerVeranstaltung(automatikSchluessel(entry));
  // Der Kopfbereich zeigt dieselbe Farbe wie die Kachel in der Wochenansicht.
  const kopffarbe = anzeigeFarbe(entry, ansichtEinstellungen.farbautomatik);

  const zeitraum = `${t(`schedule.weekday.${entry.weekday}`)} ${formatZeit(entry.timeBeginMin)}–${formatZeit(
    entry.timeEndMin,
  )}`;

  return (
    <Screen scroll tight hideScrollbar>
      <View
        style={[
          styles.kopf,
          { backgroundColor: kopffarbe },
          entry.kind === 'pruefung' && [styles.kopfPruefung, { borderColor: colors.text }],
        ]}
      >
        {entry.kind === 'pruefung' ? (
          <Text style={[styles.pruefung, { color: textfarbeFuerHintergrund(kopffarbe) }]}>
            {`${PRUEFUNG_SYMBOL} ${t('schedule.pruefungen.kennzeichen')}`}
          </Text>
        ) : null}
        <Text style={[styles.titel, { color: textfarbeFuerHintergrund(kopffarbe) }]}>
          {titelVon(entry)}
        </Text>
        <Text style={{ color: textfarbeFuerHintergrund(kopffarbe) }}>{zeitraum}</Text>
      </View>

      <View style={styles.angaben}>
        {entry.kind === 'offiziell' ? (
          <>
            <Angabe label={t('schedule.detailArt')} wert={entry.courseType} />
            <Angabe label={t('schedule.detailBezeichnung')} wert={entry.name} />
            {/* Requirement „Geltungsbereich des eigenen Namens", Szenario
                „Bedienweg im Termindetail": unterhalb der offiziellen
                Bezeichnung, die hier unverändert stehen bleibt. */}
            <EigenerNameAbschnitt
              key={eigenerNameVon(entry, modulnamen) ?? ''}
              eigenerName={eigenerNameVon(entry, modulnamen)}
              onSetzen={(name) => modulnameSetzen(modulSchluesselVon(entry)!, name)}
              onEntfernen={() => modulnameEntfernen(modulSchluesselVon(entry)!)}
            />
            <Angabe
              label={t('schedule.detailGruppe')}
              wert={entry.studentSet === '*' ? t('schedule.kurseGruppeAlle') : entry.studentSet}
            />
            <Angabe label={t('schedule.detailLehrperson')} wert={entry.lecturerName} />
            <Angabe label={t('schedule.detailRaum')} wert={entry.roomId} />
          </>
        ) : entry.kind === 'pruefung' ? (
          <>
            <Angabe label={t('schedule.detailBezeichnung')} wert={entry.bezeichnung} />
            {entry.modulnummer ? (
              <Angabe label={t('schedule.pruefungen.modulnummer')} wert={entry.modulnummer} />
            ) : null}
            <Angabe label={t('schedule.terminDatumLabel')} wert={zeitAngabe(t, entry.beginn, entry.ende)} />
            <Angabe label={t('schedule.detailRaum')} wert={raumAngabe(t, entry.raeume)} />
            <Angabe label={t('schedule.detailHerkunft')} wert={t('schedule.pruefungen.quelle')} />
          </>
        ) : (
          <>
            <Angabe label={t('schedule.detailBezeichnung')} wert={entry.title} />
            <Angabe label={t('schedule.detailHerkunft')} wert={t('schedule.kennzeichenEigen')} />
            {entry.lecturerName ? (
              <Angabe label={t('schedule.detailLehrperson')} wert={entry.lecturerName} />
            ) : null}
            {entry.roomId ? <Angabe label={t('schedule.detailRaum')} wert={entry.roomId} /> : null}
            <Angabe
              label={t('schedule.detailWiederholung')}
              wert={
                entry.wiederkehrend ? t('schedule.terminWiederkehrend') : t('schedule.terminEinmalig')
              }
            />
          </>
        )}
        <Angabe label={t('schedule.detailZeitraum')} wert={zeitraum} />
        {/* Requirement „Unterscheidung abgeleiteter Angaben von Quelldaten":
            die Gruppenzugehörigkeit schließt die App aus der Kennung. */}
        {!entry.gruppenzugehoerig ? (
          <SchlussZeile>
            <Text style={{ color: colors.textMuted }}>{SCHLUSS_SYMBOL.gruppenfremd}</Text>
            <Text style={{ color: colors.text, flexShrink: 1 }}>
              {`${t('schedule.detailGruppenzugehoerigkeit')}: ${t('schedule.kennzeichenGruppenfremd')}`}
            </Text>
          </SchlussZeile>
        ) : null}
      </View>

      {entry.kind !== 'pruefung' ? (
        <GueltigkeitszeitraumAbschnitt entry={entry} onSetzen={aktualisieren} />
      ) : null}

      <DeaktivierenAbschnitt entry={entry} jetztSek={jetztSek} onSetzen={deaktivierungSetzen} />

      <View>
        <Text style={[styles.abschnitt, { color: colors.text }]}>{t('schedule.detailFarbe')}</Text>
        <View style={styles.farben}>
          {SCHEDULE_PALETTE.map((farbe) => {
            const gewaehlt = entry.farbeVonNutzer === true && farbe === entry.color;
            return (
              <Pressable
                key={farbe}
                accessibilityRole="radio"
                accessibilityState={{ selected: gewaehlt }}
                accessibilityLabel={t('schedule.farbeWaehlen', { farbe })}
                onPress={() => {
                  farbeSetzen(entry.id, farbe);
                  setFarbeGeaendert(true);
                }}
                style={[styles.farbe, { backgroundColor: farbe, borderColor: colors.border }]}
              >
                <Text style={{ color: textfarbeFuerHintergrund(farbe), fontSize: 16 }}>
                  {gewaehlt ? '✓' : ' '}
                </Text>
              </Pressable>
            );
          })}
          {/* Requirement „Farbwahl je Termin", Szenario „Zurück zur Automatik". */}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: entry.farbeVonNutzer !== true }}
            accessibilityLabel={t('schedule.farbeKeine')}
            onPress={() => {
              farbeAufAutomatikSetzen(entry.id, automatischeFarbe);
              setFarbeGeaendert(true);
            }}
            style={[styles.farbe, styles.farbeKeine, { borderColor: colors.border }]}
          >
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('schedule.farbeKeineKurz')}</Text>
          </Pressable>
        </View>
      </View>

      {offeneGegenparts.length > 0 || angenommeneGegenparts.length > 0 ? (
        <View style={[styles.konflikte, { borderColor: colors.border }]}>
          <Text style={[styles.abschnitt, { color: colors.text }]}>{t('schedule.detailKonflikte')}</Text>
          {angenommeneGegenparts.map((gegenpart) => (
            <SchlussZeile key={gegenpart.id}>
              <Text style={{ color: colors.textMuted }}>{SCHLUSS_SYMBOL.konflikt}</Text>
              <Text style={{ color: colors.textMuted, flexShrink: 1 }}>
                {t('schedule.konfliktPaarMit', { titel: titelVon(gegenpart) })}
              </Text>
            </SchlussZeile>
          ))}
          {offeneGegenparts.map((gegenpart) => (
            <View key={gegenpart.id} style={styles.konfliktZeile}>
              <View style={styles.konfliktText}>
                <SchlussZeile>
                  <Text style={{ color: colors.text }}>{SCHLUSS_SYMBOL.konflikt}</Text>
                  <Text style={{ color: colors.text, flexShrink: 1 }}>
                    {t('schedule.konfliktMit', { titel: titelVon(gegenpart) })}
                  </Text>
                </SchlussZeile>
              </View>
              <AppButton
                variant="secondary"
                label={t('schedule.konfliktAnnehmen')}
                onPress={() => konfliktAnnehmen(entry.id, gegenpart.id)}
              />
            </View>
          ))}
        </View>
      ) : null}

      {entry.kind === 'eigen' ? (
        <AppButton
          variant="secondary"
          label={t('schedule.terminBearbeiten')}
          onPress={() => router.push({ pathname: '/termin', params: { id: entry.id } })}
        />
      ) : null}

      {/*
        Requirement „Unterscheidung von Entfernen und Löschen im Termindetail":
        Ein offizieller Termin besteht im FBWS unverändert fort — er lässt sich
        im Planungsmodus jederzeit wiederherstellen (`planungsstand.ts` liest
        ausschließlich den aktuellen Plan, kein zusätzlicher Code nötig) — und
        ist damit nicht zerstörend: weder rot gestaltet noch bestätigungspflichtig.
        Ein eigener Termin ist Handarbeit ohne Quelle und bleibt zerstörend.
      */}
      {entry.kind === 'offiziell' && entry.courseId.trim() !== '' ? (
        <AppButton
          variant="secondary"
          label={t('schedule.pruefungen.anzeigen')}
          onPress={() => router.push({ pathname: '/pruefungen', params: { suche: entry.courseId.trim() } })}
        />
      ) : null}

      {entry.kind !== 'eigen' ? (
        <AppButton
          variant="secondary"
          label={t('schedule.terminAusPlanNehmen')}
          onPress={() => {
            entfernen(entry.id);
            router.back();
          }}
        />
      ) : (
        <>
          <AppButton
            variant="destructive"
            label={t('schedule.terminLoeschen')}
            onPress={() => setLoeschenBestaetigen(true)}
          />
          {/* Requirement „Bestätigungsdialoge als Pop-up": Rückfrage über der Ansicht. */}
          <ConfirmDialog
            visible={loeschenBestaetigen}
            message={t('schedule.terminLoeschenFrage')}
            actions={[
              {
                label: t('schedule.terminLoeschenBestaetigen'),
                variant: 'destructive',
                onPress: () => {
                  setLoeschenBestaetigen(false);
                  entfernen(entry.id);
                  router.back();
                },
              },
              { label: t('common.cancel'), onPress: () => setLoeschenBestaetigen(false) },
            ]}
            onDismiss={() => setLoeschenBestaetigen(false)}
          />
        </>
      )}

      {/*
        Requirement „Bestätigungsdialoge als Pop-up" (Issue #68): Rückfrage nach
        dem Geltungsbereich über der Ansicht. Schließen ohne Antwort bleibt auf
        dem Termindetail; beim nächsten Verlassen wird erneut gefragt.
      */}
      <ConfirmDialog
        visible={pendingAction !== null}
        message={t('schedule.farbeGeltungFrage')}
        actions={[
          { label: t('schedule.farbeGeltungModul'), variant: 'primary', onPress: geltungsbereichModul },
          { label: t('schedule.farbeGeltungEinzeln'), onPress: geltungsbereichEinzeln },
        ]}
        onDismiss={() => setPendingAction(null)}
      />
    </Screen>
  );
}

type OffenerPicker = 'von' | 'bis' | null;

/**
 * Requirement „Gültigkeitszeitraum je Eintrag änderbar": Beginn und Ende
 * einzeln setzbar, jeweils auch offen, für offizielle wie eigene Einträge.
 * Jede Änderung wirkt sofort (wie Farbe und Deaktivieren auf diesem
 * Bildschirm) — es gibt keinen gesonderten Speicherschritt. Eine Eingabe, die
 * das Ende vor den Beginn setzen würde, wird zurückgewiesen und benennt den
 * Grund, ohne den bisherigen Zeitraum zu verwerfen. Bei einem eigenen Termin
 * wird `wiederkehrend` bei jeder Änderung aus dem neuen Zeitraum abgeleitet
 * (design.md, Entscheidung 8) — kein unabhängiger Zustand. Schränkt der
 * Zeitraum ihn auf genau einen Tag ein, zieht der Wochentag mit.
 */
function GueltigkeitszeitraumAbschnitt({
  entry,
  onSetzen,
}: {
  entry: PlanEntry;
  onSetzen: (id: string, patch: Partial<PlanEntry>) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [offenerPicker, setOffenerPicker] = useState<OffenerPicker>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  function uebernehmen(gueltigVon: number | null, gueltigBis: number | null) {
    if (gueltigVon !== null && gueltigBis !== null && gueltigBis < gueltigVon) {
      setFehler(t('schedule.gueltigFehlerReihenfolge'));
      return;
    }
    setFehler(null);
    const patch: Partial<PlanEntry> = { gueltigVon, gueltigBis };
    if (entry.kind === 'eigen') {
      const wiederkehrend = wiederkehrendAusZeitraum(gueltigVon, gueltigBis);
      Object.assign(patch, { wiederkehrend, weekday: wochentagEigenerTermin(wiederkehrend, gueltigVon, entry.weekday) });
    }
    onSetzen(entry.id, patch);
  }

  return (
    <View>
      <Text style={[styles.abschnitt, { color: colors.text }]}>{t('schedule.detailGueltigkeitszeitraum')}</Text>
      {fehler ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.danger, marginBottom: 8 }}>
          {fehler}
        </Text>
      ) : null}
      <ZeitraumFeld
        label={t('schedule.gueltigVonLabel')}
        wert={entry.gueltigVon}
        offenLabel={t('schedule.gueltigOffenSetzen')}
        onAendern={() => setOffenerPicker('von')}
        onOffenSetzen={() => uebernehmen(null, entry.gueltigBis)}
      />
      {offenerPicker === 'von' ? (
        <DateTimePicker
          testID="gueltig-von-picker"
          value={entry.gueltigVon !== null ? new Date(entry.gueltigVon * 1000) : new Date()}
          mode="date"
          onChange={(_event, gewaehlt) => {
            setOffenerPicker(null);
            if (gewaehlt) uebernehmen(dateZuUnixMittag(gewaehlt), entry.gueltigBis);
          }}
        />
      ) : null}

      <ZeitraumFeld
        label={t('schedule.gueltigBisLabel')}
        wert={entry.gueltigBis}
        offenLabel={t('schedule.gueltigOffenSetzen')}
        onAendern={() => setOffenerPicker('bis')}
        onOffenSetzen={() => uebernehmen(entry.gueltigVon, null)}
      />
      {offenerPicker === 'bis' ? (
        <DateTimePicker
          testID="gueltig-bis-picker"
          value={entry.gueltigBis !== null ? new Date(entry.gueltigBis * 1000) : new Date()}
          mode="date"
          onChange={(_event, gewaehlt) => {
            setOffenerPicker(null);
            if (gewaehlt) uebernehmen(entry.gueltigVon, dateZuUnixMittag(gewaehlt));
          }}
        />
      ) : null}
    </View>
  );
}

function ZeitraumFeld({
  label,
  wert,
  offenLabel,
  onAendern,
  onOffenSetzen,
}: {
  label: string;
  wert: number | null;
  offenLabel: string;
  onAendern: () => void;
  onOffenSetzen: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.zeitraumZeile}>
      <Text style={{ color: colors.textMuted, fontSize: 13, flexBasis: '100%' }}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onAendern}
        style={[styles.eingabe, styles.zeitraumWert, { borderColor: colors.border }]}
      >
        <Text style={{ color: colors.text, fontSize: 16 }}>
          {wert !== null ? formatDatum(wert) : t('schedule.gueltigOffen')}
        </Text>
      </Pressable>
      {wert !== null ? (
        <AppButton variant="secondary" label={offenLabel} onPress={onOffenSetzen} />
      ) : null}
    </View>
  );
}

/**
 * Requirement „Deaktivieren eines Termins": bietet die zwei Reichweiten als
 * getrennte Einträge an (design.md, Entscheidung 4) und die Rücknahme, sobald
 * der Termin deaktiviert ist. Der aktuelle Zustand steht als Text davor —
 * die Bedeutung hängt nicht allein an der Farbe der Wochenansicht.
 */
function DeaktivierenAbschnitt({
  entry,
  jetztSek,
  onSetzen,
}: {
  entry: PlanEntry;
  jetztSek: number;
  onSetzen: (id: string, deaktiviertBis: null | 'dauerhaft' | number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const aktiv = istAktiv(entry, jetztSek);

  return (
    <View>
      <Text style={[styles.abschnitt, { color: colors.text }]}>{t('schedule.detailDeaktivieren')}</Text>
      <Text style={{ color: colors.textMuted, marginBottom: 8 }}>
        {entry.deaktiviertBis === null
          ? t('schedule.detailAktivZustand')
          : entry.deaktiviertBis === 'dauerhaft'
            ? t('schedule.detailDeaktiviertDauerhaft')
            : t('schedule.detailDeaktiviertBis', { zeitpunkt: formatZeitpunkt(entry.deaktiviertBis) })}
      </Text>
      {aktiv ? (
        <View style={styles.deaktivierenAktionen}>
          <AppButton
            variant="secondary"
            label={t('schedule.detailDeaktivierenDauerhaft')}
            onPress={() => onSetzen(entry.id, 'dauerhaft')}
          />
          {/* Eine Prüfung hat nur ein Vorkommen an ihrem Datum; „nächstes
              Vorkommen" rechnete ab dem laufenden Wochentag. */}
          {entry.kind !== 'pruefung' ? (
            <AppButton
              variant="secondary"
              label={t('schedule.detailDeaktivierenEinmalig')}
              onPress={() =>
                onSetzen(entry.id, endeDesNaechstenVorkommens(jetztSek, entry.weekday, entry.timeEndMin))
              }
            />
          ) : null}
        </View>
      ) : (
        <AppButton label={t('schedule.detailAktivieren')} onPress={() => onSetzen(entry.id, null)} />
      )}
    </View>
  );
}

/**
 * Requirement „Eigener Name je Modul" (design.md, Entscheidung 5): Setzen über
 * Textfeld und „Übernehmen", Entfernen erst nach Rückfrage über
 * `ConfirmDialog` — ein eigener Name ist gerätelokaler Nutzerinhalt und geht
 * nie ohne Rückfrage verloren (DATA-F-020). Der Name gilt sofort und immer
 * für das ganze Modul; eine Rückfrage nach dem Geltungsbereich wie bei der
 * Farbe gibt es deshalb nicht.
 */
function EigenerNameAbschnitt({
  eigenerName,
  onSetzen,
  onEntfernen,
}: {
  eigenerName: string | null;
  onSetzen: (name: string) => void;
  onEntfernen: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [eingabe, setEingabe] = useState(eigenerName ?? '');
  const [entfernenBestaetigen, setEntfernenBestaetigen] = useState(false);
  const bereinigt = eingabe.trim();
  const uebernehmbar = bereinigt !== '' && bereinigt !== eigenerName;

  return (
    <View style={styles.angabe}>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('schedule.eigenerNameTitel')}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('schedule.eigenerNameHinweis')}</Text>
      <View style={styles.eigenerNameZeile}>
        <TextInput
          accessibilityLabel={t('schedule.eigenerNameLabel')}
          placeholder={t('schedule.eigenerNameLabel')}
          placeholderTextColor={colors.textMuted}
          value={eingabe}
          onChangeText={setEingabe}
          maxLength={MODULNAME_MAX_LAENGE}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (uebernehmbar) onSetzen(bereinigt);
          }}
          style={[styles.eingabe, styles.eigenerNameEingabe, { borderColor: colors.border, color: colors.text }]}
        />
        <AppButton
          variant="secondary"
          label={t('schedule.eigenerNameUebernehmen')}
          disabled={!uebernehmbar}
          onPress={() => onSetzen(bereinigt)}
        />
      </View>
      {eigenerName !== null ? (
        <AppButton
          variant="secondary"
          label={t('schedule.eigenerNameEntfernen')}
          onPress={() => setEntfernenBestaetigen(true)}
        />
      ) : null}
      <ConfirmDialog
        visible={entfernenBestaetigen}
        message={t('schedule.eigenerNameEntfernenFrage', { name: eigenerName ?? '' })}
        actions={[
          {
            label: t('schedule.eigenerNameEntfernenBestaetigen'),
            variant: 'destructive',
            onPress: () => {
              setEntfernenBestaetigen(false);
              onEntfernen();
            },
          },
          { label: t('common.cancel'), onPress: () => setEntfernenBestaetigen(false) },
        ]}
        onDismiss={() => setEntfernenBestaetigen(false)}
      />
    </View>
  );
}

function Angabe({ label, wert }: { label: string; wert: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.angabe}>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 16 }}>{wert}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kopf: { borderRadius: 10, padding: 14, gap: 4 },
  kopfPruefung: { borderWidth: 4 },
  pruefung: { fontWeight: '700' },
  titel: { fontSize: 20, fontWeight: '700' },
  angaben: { gap: 10 },
  angabe: { gap: 2 },
  abschnitt: { fontSize: 15, fontWeight: '600', marginBottom: 8 },
  eingabe: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12 },
  eigenerNameZeile: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  eigenerNameEingabe: { flex: 1, minWidth: 160, fontSize: 16 },
  zeitraumZeile: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  zeitraumWert: { flex: 1, minWidth: 120, justifyContent: 'center' },
  farben: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  farbe: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  farbeKeine: { borderStyle: 'dashed' },
  deaktivierenAktionen: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  konflikte: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  konfliktZeile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  konfliktText: { flex: 1 },
});
