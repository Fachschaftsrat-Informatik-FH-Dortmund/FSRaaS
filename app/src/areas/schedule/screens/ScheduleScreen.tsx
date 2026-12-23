import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, ScrollView, StyleSheet, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { useAuth } from '@/auth/AuthProvider';
import { NurFuerBerechtigte } from '@/auth/NurFuerBerechtigte';
import { RADIUS, useTheme } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { useOnlineStatus } from '@/state/useOnlineStatus';
import { BlaetterSymbol } from '@/ui/BlaetterSymbol';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { GlassSurface, useLiquidGlassActive } from '@/ui/GlassSurface';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates, type QueryLike } from '@/ui/state/AsyncStates';
import { alternativenDesTages, gewaehlteModule, nichtGewaehlteDesTages } from '../alternativen';
import { useStudiengaenge, useTermineFuerEndpunkte, useVorlesungszeit } from '../api';
import { auswahlbestandZustand } from '../quellenZustand';
import {
  anfangsAnsicht,
  useAnsichtEinstellungen,
  useAnsichtsstand,
  type Ansichtsstand,
} from '../ansichtEinstellungen';
import { layoutTag } from '../dayLayout';
import { useEinblendungsStand } from '../einblendungsStand';
import { useEinrichtung } from '../einrichtung';
import { feiertagAm, type FeiertagSchluessel } from '../feiertage';
import { anzeigeFarbe, aufgehellteFlaeche, textfarbeFuerHintergrund } from '../farbe';
import { wischRichtung } from '../../canteen/gesten';
import { ermittleJetztStatus } from '../jetzt';
import { ermittleKonflikte, type Konflikte } from '../konflikt';
import { baueModulliste } from '../kursbaum';
import { kachelTitel, offiziellerTitel as titelVon, useModulnamen } from '../modulnamen';
import { teileEndzahl } from '../namenskuerzung';
import { planEintraegeFuerModul } from '../planungsstand';
import { useScheduleEntries } from '../planStore';
import { istKuenftig, pruefungenImPlan, raumAngabe } from '../pruefungen';
import { useSemesterstand } from '../semesterstand';
import { erkenneSemesterwechsel } from '../semesterwechsel';
import { istAktiv, sortiereNachBeginnzeit } from '../time';
import type { DaySlot, PlanEntry, Weekday } from '../typen';
import { spanneDesTages } from '../zeitachse';
import { isoDatumVon, leerGrund, termineDerWoche, termineDesTages } from '../wochenansicht';
import { sichtbareWochentage } from '../wochentage';
import {
  datumFuerWochentag,
  verschiebeDatum,
  verschiebeWoche,
  wocheAusserhalbVorlesungszeit,
  wochenanfang,
  wochentagVonDatum,
  zielWochentagBeimOeffnen,
} from '../wochenrechnung';
import { PRUEFUNG_SYMBOL } from '../ui/pruefungSymbol';
import { PruefungsHinweis } from '../ui/PruefungsHinweis';
import { SCHLUSS_SYMBOL, SchlussZeile, type SchlussArt } from '../ui/SchlussZeile';
import { WochentagsLeiste } from '../ui/WochentagsLeiste';

// Wochenansicht des Stundenplans (Roadmap-Schritt 5, Etappe 3). Sie verdrahtet
// die vorhandene, für sich getestete Logikschicht des Bereichs — `wochentage`,
// `wochenrechnung`, `dayLayout`, `jetzt`, `konflikt`, `zeitachse`,
// `semesterwechsel` — und fügt selbst keine Fachlogik hinzu.
//
// Der persönliche Plan liegt ausschließlich lokal (DATA-F-010); die vier
// Zustände Laden, Leer, Fehler und Offline kommen trotzdem über `AsyncStates`,
// die einzige Grundstruktur dafür (ARCH-N-020, design.md Entscheidung 6). Der
// lokale Speicher wird dazu als `QueryLike` gereicht.

/**
 * Höhe einer Minute auf der proportionalen Achse (dp). 1,5 dp je Minute, damit
 * der kürzeste im Bestand vorkommende Termin (30 min) mit 45 dp über der
 * Mindestgröße von 44×44 dp für Bedienelemente bleibt (UX-N-020). Für einen
 * noch kürzeren Termin greift zusätzlich `minHeight: 44` an der Kachel: Sie
 * wird dann etwas höher als proportional — die Bedienbarkeit geht hier der
 * exakten Proportion vor.
 */
const DP_JE_MINUTE = 1.5;
/**
 * Höhe einer Kachel, in die Zeit, zweizeiliger Titel und die Zeile der
 * Schlüsse passen; je weitere Zeile (Art und Raum, eigene Angaben) kommt
 * `KACHEL_ZEILE_DP` hinzu. Darunter trägt die Zeitzeile nur die Symbole.
 */
const KACHEL_MIT_SCHLUSSZEILE_DP = 92;
const KACHEL_ZEILE_DP = 18;
/** Ab so vielen Spalten nebeneinander ist eine Kachel zu schmal für eine weitere Textzeile. */
const KACHEL_SCHMAL_AB_SPALTEN = 3;
const MINUTEN_JE_STUNDE = 60;

function formatZeit(minutenSeitMitternacht: number): string {
  const stunden = Math.floor(minutenSeitMitternacht / MINUTEN_JE_STUNDE);
  const minuten = minutenSeitMitternacht % MINUTEN_JE_STUNDE;
  return `${String(stunden).padStart(2, '0')}:${String(minuten).padStart(2, '0')}`;
}

/** `"YYYY-MM-DD"` als `"TT.MM."` — Kalenderdatum je Wochentag in der Leiste. */
function formatTagesdatum(isoDatum: string): string {
  const [, monat, tag] = isoDatum.split('-');
  return `${tag}.${monat}.`;
}

/** Kennung für einen aus einer Alternative übernommenen Planeintrag (design.md/`neueId()`-Muster). */
function neueAlternativeId(): string {
  return `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Requirement „Zurückgenommene Darstellung eingeblendeter Termine", Szenario
 * „Alternativtermin antippen": Zeit, Veranstaltungsart, Raum und Gruppe eines
 * eingeblendeten Termins als eine Zeile für die Rückfrage.
 */
function einblendungsAngaben(entry: PlanEntry, t: TFunction): string {
  const zeit = `${t(`schedule.weekday.${entry.weekday}`)} ${formatZeit(entry.timeBeginMin)}–${formatZeit(entry.timeEndMin)}`;
  if (entry.kind !== 'offiziell') return zeit;
  return t('schedule.einblendungAngaben', {
    zeit,
    art: entry.courseType,
    raum: entry.roomId,
    gruppe: entry.studentSet,
  });
}

function dauerText(minuten: number, t: TFunction): string {
  const stunden = Math.floor(minuten / MINUTEN_JE_STUNDE);
  const rest = minuten % MINUTEN_JE_STUNDE;
  if (stunden === 0) return t('schedule.dauerMinuten', { count: rest });
  if (rest === 0) return t('schedule.dauerStunden', { count: stunden });
  return t('schedule.dauerStundenMinuten', { stunden, minuten: rest });
}

export function ScheduleScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const { einrichtung, loaded: einrichtungGeladen } = useEinrichtung();
  const { entries, loaded: planGeladen, mehrereUebernehmen } = useScheduleEntries();
  const { einstellungen, loaded: einstellungenGeladen } = useAnsichtEinstellungen();
  // Requirement „Einblendung nur für die laufende Sitzung": nicht gespeichert.
  const { stand: einblendung, aktiv: einblendungAktiv } = useEinblendungsStand();
  const { zuletztBetrachtet, loaded: standGeladen, merkeStand } = useAnsichtsstand();
  // Requirement „Geltungsbereich des eigenen Namens": die Kacheln erscheinen
  // erst mit geladenen eigenen Namen, damit sie nicht kurz die offizielle
  // Bezeichnung zeigen und dann umspringen.
  const { loaded: modulnamenGeladen } = useModulnamen();
  const vorlesungszeit = useVorlesungszeit();
  const { studiengaenge, zustand: studiengaengeQuery } = useStudiengaenge();
  const { istFb4Angehoerig } = useAuth();

  // Requirements „Einblenden aller Veranstaltungen gewählter Module" und
  // „Einblenden nicht gewählter Veranstaltungen": der Auswahlbestand kommt nur
  // ins Spiel, wenn einer der beiden Schalter aktiv ist — der persönliche Plan
  // bleibt sonst wie gehabt rein gerätelokal (DATA-F-010).
  const gewaehlteEndpunkte = useMemo(
    () =>
      einblendungAktiv
        ? studiengaenge
            .filter((s) => einrichtung.endpunkte.includes(s.sname))
            .map((s) => ({ sname: s.sname, name: s.name }))
        : [],
    [einblendungAktiv, studiengaenge, einrichtung.endpunkte],
  );
  const auswahlbestand = useTermineFuerEndpunkte(gewaehlteEndpunkte);
  const bestand = auswahlbestandZustand(studiengaengeQuery, auswahlbestand, einrichtung.endpunkte.length);
  const alleModule = useMemo(
    () => baueModulliste(auswahlbestand.perEndpunkt).flatMap((a) => a.module),
    [auswahlbestand.perEndpunkt],
  );

  const jetzt = useJetzt();
  const jetztSek = Math.floor(jetzt.getTime() / 1000);
  const heuteDatum = isoDatumVon(jetzt);
  const heutigerWochentag = wochentagVonDatum(heuteDatum);
  const laufendeWoche = wochenanfang(heuteDatum);

  const [stand, setStand] = useState<Ansichtsstand | null>(null);
  const allesGeladen =
    einrichtungGeladen && planGeladen && einstellungenGeladen && standGeladen && modulnamenGeladen;

  // Requirement „Gruppenkennung verpflichtend vor dem Planungsmodus", Szenario
  // „Bestehender Plan ohne Kennung" (design.md, Entscheidung 6.3): Termine im
  // Plan ohne gesetzte Kennung kann nur eine frühere Fassung der App
  // hinterlassen haben — die neue Reihenfolge setzt die Kennung vor den ersten
  // Planeintrag. Die Einträge bleiben dabei unangetastet (Requirement „Kein
  // selbsttätiges Entfernen des Stundenplans"); geführt wird allein die
  // Nutzerin, und das einmalig je Aufbau der Ansicht.
  const kennungNachgefordert = useRef(false);
  useEffect(() => {
    if (!allesGeladen || kennungNachgefordert.current) return;
    // Eine Prüfung braucht keine Gruppenkennung, und ohne Einrichtung auch ein
    // eigener Termin nicht.
    if (einrichtung.gruppenkennung !== null || entries.every((e) => e.kind === 'pruefung')) return;
    if (einrichtung.endpunkte.length === 0 && entries.every((e) => e.kind !== 'offiziell')) return;
    kennungNachgefordert.current = true;
    router.push('/gruppenkennung');
  }, [allesGeladen, einrichtung.gruppenkennung, einrichtung.endpunkte, entries, router]);

  // Requirement „Sprung zum aktuellen Wochentag": einmalig beim Öffnen, sobald
  // alle gerätelokalen Stände vorliegen. Der Ausweichtag am Wochenende gilt
  // laut Anforderung allein beim automatischen Sprung.
  useEffect(() => {
    if (!allesGeladen || stand !== null) return;
    const zielTag = einstellungen.sprungZuHeute
      ? zielWochentagBeimOeffnen(heutigerWochentag, (tag) => termineDesTages(entries, laufendeWoche, tag).length > 0)
      : heutigerWochentag;
    setStand(
      anfangsAnsicht(einstellungen.sprungZuHeute, zuletztBetrachtet, {
        wochenanfang: laufendeWoche,
        wochentag: zielTag,
      }),
    );
  }, [allesGeladen, stand, einstellungen.sprungZuHeute, zuletztBetrachtet, heutigerWochentag, laufendeWoche, entries]);

  function wechsleStand(next: Ansichtsstand) {
    setStand(next);
    merkeStand(next);
  }

  const wocheTermine = useMemo(
    () => (stand ? termineDerWoche(entries, stand.wochenanfang, ALLE_WOCHENTAGE) : []),
    [entries, stand],
  );

  // Requirement „Wochentagsleiste mit bedarfsweisem Samstag": Samstag und
  // Sonntag nur, wenn dort ein sichtbarer Termin liegt.
  const wochentage = useMemo(
    () => sichtbareWochentage((tag) => wocheTermine.some((e) => e.weekday === tag)),
    [wocheTermine],
  );

  const tagesTermine = useMemo(
    () => (stand ? termineDesTages(entries, stand.wochenanfang, stand.wochentag) : []),
    [entries, stand],
  );
  // Konflikthinweis und Jetzt-Anzeige gelten ausschließlich dem persönlichen
  // Plan — eine eingeblendete Alternative ist kein angenommener oder offener
  // Konflikt, sie steht noch gar nicht im Plan.
  const konflikte = useMemo(() => ermittleKonflikte(tagesTermine, jetztSek), [tagesTermine, jetztSek]);

  // Requirement „Hinweis auf gesetzlichen Feiertag": allein aus dem
  // Kalenderdatum des angezeigten Tages berechnet — ohne Raumplan (INT-009),
  // ohne dessen Abrufstand und ohne Zuordnung über `courseId`. Der Hinweis
  // gilt darum für jeden Termin des Tages gleichermaßen.
  const feiertag = useMemo(
    () => (stand ? feiertagAm(datumFuerWochentag(stand.wochenanfang, stand.wochentag)) : null),
    [stand],
  );

  // Ohne gesetzte Gruppenkennung lässt sich keine Zugehörigkeit berechnen
  // (Requirement „Gruppenkennung verpflichtend vor dem Planungsmodus"); dieser
  // Zustand führt ohnehin auf den Schritt zur Gruppenkennung, die Einblendung
  // ruht bis dahin.
  //
  // Beide Einblendungen laufen durch `termineDesTages`, damit das Requirement
  // „Anzeige nur im Gültigkeitszeitraum" auch für sie gilt (Change
  // `alle-veranstaltungen-einblenden`, design.md Entscheidung 2).
  const eingeblendeteTermine = useMemo(() => {
    if (!stand || !auswahlbestand.alleGeladen || !einrichtung.gruppenkennung) return [];
    const kennung = einrichtung.gruppenkennung;
    const roh = [
      ...(einblendung.alternativen
        ? alternativenDesTages(alleModule, entries, stand.wochentag, kennung)
        : []),
      ...(einblendung.alle ? nichtGewaehlteDesTages(alleModule, entries, stand.wochentag, kennung) : []),
    ];
    return termineDesTages(roh, stand.wochenanfang, stand.wochentag);
  }, [
    stand,
    einblendung.alternativen,
    einblendung.alle,
    auswahlbestand.alleGeladen,
    alleModule,
    entries,
    einrichtung.gruppenkennung,
  ]);
  // Die eingeblendeten Termine fließen unverändert in Zeitachse und Stapelung
  // ein (`dayLayout.ts`, Merkmal `einblendung`) — keine eigene
  // Darstellungslogik an dieser Stelle.
  const tagesTermineAnzeige = useMemo(
    () => sortiereNachBeginnzeit([...tagesTermine, ...eingeblendeteTermine]),
    [tagesTermine, eingeblendeteTermine],
  );
  const spanne = useMemo(() => spanneDesTages(tagesTermineAnzeige), [tagesTermineAnzeige]);

  // Requirement „Tageswechsel durch Wischen": waagerechtes Wischen zusätzlich
  // zur Wochentagsleiste, die als sichtbarer Weg bestehen bleibt (UX-N-Regel
  // „keine Aktion allein über eine Geste"). Muster und Baustein (`gesten.ts`)
  // aus dem Mensaplan.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_e, g) => {
          if (!stand) return;
          const richtung = wischRichtung(g.dx);
          if (richtung === 0) return;
          const naechstesDatum = verschiebeDatum(datumFuerWochentag(stand.wochenanfang, stand.wochentag), richtung);
          wechsleStand({
            wochenanfang: wochenanfang(naechstesDatum),
            wochentag: wochentagVonDatum(naechstesDatum),
          });
        },
      }),
    [stand],
  );

  // Der lokale Plan als `QueryLike`, damit Laden und Leerzustand über dieselbe
  // Grundstruktur laufen wie jede datenabhängige Ansicht (ARCH-N-020).
  const planQuery: QueryLike<PlanEntry[]> = {
    data: allesGeladen && stand !== null ? entries : undefined,
    isPending: !allesGeladen || stand === null,
    isError: false,
    isFetching: false,
    isStale: false,
    error: undefined,
    dataUpdatedAt: Date.now(),
    refetch: () => undefined,
  };

  const keineEinrichtung = einrichtung.endpunkte.length === 0;

  // Requirement „Einblenden aller Veranstaltungen gewählter Module", Szenario
  // „Alternative übernehmen": ein Tipp auf eine eingeblendete Alternative
  // öffnet das Übernahme-Blatt statt des Termindetails.
  const [alternativeUebernehmen, setAlternativeUebernehmen] = useState<PlanEntry | null>(null);
  // Requirement „Aufnehmen eines Moduls aus der Einblendung": der angetippte,
  // nicht gewählte Termin, für den die Rückfrage offen ist.
  const [nichtGewaehltAufnehmen, setNichtGewaehltAufnehmen] = useState<PlanEntry | null>(null);
  function oeffneTermin(id: string) {
    const eintrag = tagesTermineAnzeige.find((e) => e.id === id);
    if (eintrag?.einblendung?.art === 'alternative') {
      setAlternativeUebernehmen(eintrag);
      return;
    }
    if (eintrag?.einblendung?.art === 'nichtGewaehlt') {
      setNichtGewaehltAufnehmen(eintrag);
      return;
    }
    router.push({ pathname: '/detail', params: { id } });
  }
  function alternativeUebernehmenAls(anstelle: boolean) {
    if (!alternativeUebernehmen) return;
    const { einblendung: _einblendung, id: _id, ...rest } = alternativeUebernehmen;
    const neu: PlanEntry = { ...rest, id: neueAlternativeId() } as PlanEntry;
    // Modulvergleich wie überall (`planEintraegeFuerModul`): `courseId`,
    // ersatzweise der Name — eine leere Kennung ist kein gemeinsames Modul.
    const modul = alleModule.find((m) => m.key === alternativeUebernehmen.einblendung?.modulKey);
    const zuEntfernen =
      anstelle && alternativeUebernehmen.kind === 'offiziell' && modul
        ? planEintraegeFuerModul(entries, modul)
            .filter((e) => e.courseType === alternativeUebernehmen.courseType)
            .map((e) => e.id)
        : [];
    mehrereUebernehmen([neu], zuEntfernen);
    setAlternativeUebernehmen(null);
  }
  /**
   * Requirement „Aufnehmen eines Moduls aus der Einblendung", Szenario
   * „Aufnahme bestätigt": der Planungsmodus führt das Modul aus dem
   * Routenparameter als Kandidaten (design.md, Entscheidung 5). In den Plan
   * kommt erst, was dort gewählt und gesichert wird.
   */
  function modulAufnehmen() {
    const modulKey = nichtGewaehltAufnehmen?.einblendung?.modulKey;
    setNichtGewaehltAufnehmen(null);
    if (!modulKey) return;
    router.push({ pathname: '/planung', params: { module: modulKey } });
  }

  return (
    <Screen tight>
      <SemesterwechselHinweis />
      <SicherungsHinweis />

      {/* Nur mit künftiger Prüfung eingehängt — erst dann wird der Stand abgefragt. */}
      {planGeladen && pruefungenImPlan(entries).some((e) => istKuenftig(e, jetzt)) ? <PruefungsHinweis /> : null}

      <AsyncStates<PlanEntry[]>
        query={planQuery}
        // Übernommene Prüfungen und eigene Termine stehen auch ohne Einrichtung im Plan.
        isEmpty={(alle) => alle.length === 0 || (keineEinrichtung && alle.every((e) => e.kind === 'offiziell'))}
        emptyTitle={keineEinrichtung ? t('schedule.kurseKeineEinrichtungTitel') : t('schedule.planLeerTitel')}
        emptyNextStep={
          keineEinrichtung ? t('schedule.kurseKeineEinrichtungHinweis') : t('schedule.planLeerHinweis')
        }
        emptyAction={
          keineEinrichtung ? (
            <AppButton label={t('schedule.einrichtungOeffnen')} onPress={() => router.push('/einrichtung')} />
          ) : (
            <AppButton label={t('schedule.weiterZurKursauswahl')} onPress={() => router.push('/kurse')} />
          )
        }
      >
        {() =>
          stand === null ? null : (
            <View style={styles.inhalt}>
              <JetztAnzeige
                termine={
                  stand.wochenanfang === laufendeWoche
                    ? termineDesTages(entries, laufendeWoche, heutigerWochentag)
                    : []
                }
                jetztMin={jetzt.getHours() * MINUTEN_JE_STUNDE + jetzt.getMinutes()}
                jetztSek={jetztSek}
              />

              {/* Requirement „Feststehender Kopfbereich der Wochenansicht": Wochenangabe
                  und Wochentagsleiste stehen außerhalb des scrollenden Tagesbereichs. */}
              <Wochenkopf stand={stand} laufendeWoche={laufendeWoche} onWechsel={wechsleStand} />

              <Wochentagsleiste
                stand={stand}
                wochentage={wochentage}
                heutigerWochentag={stand.wochenanfang === laufendeWoche ? heutigerWochentag : null}
                onWaehle={(wochentag) => wechsleStand({ ...stand, wochentag })}
              />

              <ScrollView
                testID="tagBereich"
                style={styles.tagBereich}
                contentContainerStyle={styles.tagBereichInhalt}
                showsVerticalScrollIndicator={false}
                {...swipe.panHandlers}
              >
                {einblendungAktiv && !istFb4Angehoerig && bestand.data === undefined ? (
                  // Ohne Anmeldung und ohne Zwischenspeicher: Anmeldeweg statt
                  // Fehler oder dauerhafter Ladeanzeige.
                  <NurFuerBerechtigte eingebettet>{null}</NurFuerBerechtigte>
                ) : einblendungAktiv ? (
                  <AlternativenStatus
                    alleGeladen={bestand.data !== undefined}
                    isError={bestand.isError}
                    onWiederholen={() => bestand.refetch()}
                    keineGewaehltenModule={
                      einblendung.alternativen &&
                      !einblendung.alle &&
                      gewaehlteModule(alleModule, entries).length === 0
                    }
                  />
                ) : null}
                {wocheAusserhalbVorlesungszeit(
                  stand.wochenanfang,
                  vorlesungszeit.data?.von ?? null,
                  vorlesungszeit.data?.bis ?? null,
                ) ? (
                  // Prüfungen gehören nicht zum regulären Plan und bleiben sichtbar.
                  <>
                    <MessageView
                      symbol="uhrzeit"
                      title={t('schedule.vorlesungsfreiTitel')}
                      body={t('schedule.vorlesungsfreiHinweis')}
                      style={styles.hinweisFlaeche}
                    />
                    <KompakteListe
                      termine={pruefungenImPlan(tagesTermine)}
                      konflikte={konflikte}
                      feiertag={feiertag}
                      jetztSek={jetztSek}
                      onOeffne={oeffneTermin}
                    />
                  </>
                ) : tagesTermineAnzeige.length === 0 ? (
                  <LeererTag grund={leerGrund(entries, stand.wochenanfang, stand.wochentag)} />
                ) : einstellungen.zeitachse ? (
                  <Zeitachse
                    slots={layoutTag(tagesTermineAnzeige, spanne.vonMin, spanne.bisMin)}
                    spanne={spanne}
                    konflikte={konflikte}
                    feiertag={feiertag}
                    jetztSek={jetztSek}
                    jetztMin={
                      stand.wochenanfang === laufendeWoche && stand.wochentag === heutigerWochentag
                        ? jetzt.getHours() * MINUTEN_JE_STUNDE + jetzt.getMinutes()
                        : null
                    }
                    onOeffne={oeffneTermin}
                  />
                ) : (
                  <KompakteListe
                    termine={tagesTermineAnzeige}
                    konflikte={konflikte}
                    feiertag={feiertag}
                    jetztSek={jetztSek}
                    onOeffne={oeffneTermin}
                  />
                )}
              </ScrollView>
            </View>
          )
        }
      </AsyncStates>

      {/* Requirements „Einblenden aller Veranstaltungen gewählter Module",
          Szenario „Alternative übernehmen", und „Zurückgenommene Darstellung
          eingeblendeter Termine", Szenario „Alternativtermin antippen": die
          Rückfrage sagt zuerst, was der Termin ist, dann bietet sie die
          Übernahme an (Change `alternativtermine-abgesetzt-und-sitzungsweise`,
          design.md Entscheidung 4). */}
      <ConfirmDialog
        visible={alternativeUebernehmen !== null}
        title={t('schedule.alternativeTitel')}
        message={
          alternativeUebernehmen
            ? [
                t('schedule.alternativeHinweis'),
                einblendungsAngaben(alternativeUebernehmen, t),
                t('schedule.alternativeUebernehmenFrage', { titel: titelVon(alternativeUebernehmen) }),
              ].join('\n\n')
            : ''
        }
        actions={[
          { label: t('schedule.alternativeAnstelle'), variant: 'primary', onPress: () => alternativeUebernehmenAls(true) },
          { label: t('schedule.alternativeZusaetzlich'), onPress: () => alternativeUebernehmenAls(false) },
          { label: t('schedule.abbrechen'), onPress: () => setAlternativeUebernehmen(null) },
        ]}
        onDismiss={() => setAlternativeUebernehmen(null)}
      />

      {/* Requirement „Aufnehmen eines Moduls aus der Einblendung": vorbelegt auf
          „nein" — die erste, hervorgehobene Aktion lässt die Auswahl unverändert,
          ebenso Zurück-Taste und Escape. */}
      <ConfirmDialog
        visible={nichtGewaehltAufnehmen !== null}
        title={t('schedule.nichtGewaehltTitel')}
        message={
          nichtGewaehltAufnehmen
            ? [
                t('schedule.nichtGewaehltHinweis'),
                einblendungsAngaben(nichtGewaehltAufnehmen, t),
                t('schedule.nichtGewaehltFrage', { titel: titelVon(nichtGewaehltAufnehmen) }),
              ].join('\n\n')
            : ''
        }
        actions={[
          { label: t('schedule.nichtGewaehltAblehnen'), variant: 'primary', onPress: () => setNichtGewaehltAufnehmen(null) },
          { label: t('schedule.nichtGewaehltAufnehmen'), onPress: modulAufnehmen },
        ]}
        onDismiss={() => setNichtGewaehltAufnehmen(null)}
      />
    </Screen>
  );
}

const ALLE_WOCHENTAGE: readonly Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Aktuelle Uhrzeit, minütlich fortgeschrieben — Grundlage von `jetzt.ts` und der Uhrzeitmarke. */
function useJetzt(): Date {
  const [jetzt, setJetzt] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setJetzt(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return jetzt;
}

/**
 * Requirement „Hinweis bei Semesterwechsel": Die aktuell über INT-001
 * gelieferte Endpunktliste wird gegen den zuletzt gesehenen Stand gehalten.
 * Ohne gewählte Endpunkte gibt es nichts abzugleichen.
 *
 * Requirement „Kein selbsttätiges Entfernen des Stundenplans": dieser Hinweis
 * bietet das Leeren oder Zurücksetzen ausschließlich über das Verwaltungsblatt
 * an (`VerwaltungsblattZugang`) — er entfernt nie selbst etwas aus dem Plan.
 */
function SemesterwechselHinweis() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const glass = useLiquidGlassActive();
  const router = useRouter();
  const { einrichtung } = useEinrichtung();
  const { studiengaenge, bestaetigt } = useStudiengaenge();
  const { gespeicherteEndpunkte, loaded, merkeEndpunkte } = useSemesterstand();

  // Ohne Ausgangsstand gäbe es nie etwas zu vergleichen: der erste erfolgreich
  // geladene Stand wird gemerkt. Eine nicht aufgefrischte Liste (auch: ohne
  // Anmeldung) und eine leere gelten nicht als abgeglichen und dürfen nicht als
  // Semesterwechsel erscheinen.
  const ausgangsstandFehlt =
    loaded &&
    einrichtung.endpunkte.length > 0 &&
    gespeicherteEndpunkte === null &&
    studiengaenge.length > 0 &&
    bestaetigt;
  useEffect(() => {
    if (ausgangsstandFehlt) merkeEndpunkte(studiengaenge.map((s) => s.sname));
  }, [ausgangsstandFehlt, studiengaenge, merkeEndpunkte]);

  if (!loaded || !bestaetigt || einrichtung.endpunkte.length === 0 || studiengaenge.length === 0) return null;

  const aktuelle = studiengaenge.map((s) => s.sname);
  const ergebnis = erkenneSemesterwechsel(gespeicherteEndpunkte, aktuelle);
  if (!ergebnis.geaendert) return null;

  return (
    <GlassSurface
      fallbackBackground={colors.banner}
      style={[styles.banner, glass && styles.bannerIos]}
      accessibilityLiveRegion="polite"
    >
      <Text style={{ color: glass ? colors.text : colors.onBanner }}>{t('schedule.semesterwechselHinweis')}</Text>
      <View style={styles.bannerAktionen}>
        <AppButton
          variant="secondary"
          label={t('schedule.einrichtungOeffnen')}
          onPress={() => router.push('/einrichtung')}
        />
        <AppButton
          variant="secondary"
          label={t('schedule.semesterwechselVerstanden')}
          onPress={() => merkeEndpunkte(ergebnis.nachher)}
        />
      </View>
    </GlassSurface>
  );
}

/**
 * Requirement „Kein kommentarloses Löschen bei inkonsistentem Bestand": nennt,
 * was nicht lesbar war. Bewusst ohne Aussicht auf Wiederherstellung.
 */
function SicherungsHinweis() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const glass = useLiquidGlassActive();
  const { verworfeneEintraegeAnzahl, bestandUnlesbar, sicherungBestaetigen } = useScheduleEntries();

  if (verworfeneEintraegeAnzahl === 0) return null;

  return (
    <GlassSurface
      fallbackBackground={colors.banner}
      style={[styles.banner, glass && styles.bannerIos]}
      accessibilityLiveRegion="polite"
    >
      <Text style={{ color: glass ? colors.text : colors.onBanner }}>
        {bestandUnlesbar
          ? t('schedule.sicherungHinweisGanz')
          : t('schedule.sicherungHinweis', { count: verworfeneEintraegeAnzahl })}
      </Text>
      <View style={styles.bannerAktionen}>
        <AppButton variant="secondary" label={t('common.understood')} onPress={sicherungBestaetigen} />
      </View>
    </GlassSurface>
  );
}

/** Requirement „Anzeige des laufenden und nächsten Termins" — nebeneinander über dem Plan. */
function JetztAnzeige({
  termine,
  jetztMin,
  jetztSek,
}: {
  termine: readonly PlanEntry[];
  jetztMin: number;
  jetztSek: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const status = ermittleJetztStatus(termine, jetztMin, jetztSek);
  if (!status.laufend && !status.naechster) return null;

  return (
    <View style={[styles.jetzt, { borderBottomColor: colors.border }]} accessibilityLiveRegion="polite">
      {status.laufend ? (
        <View style={styles.jetztSpalte}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {t('schedule.jetztLaufend', {
              titel: titelVon(status.laufend),
              minuten: dauerText(status.laufendVerbleibendMin ?? 0, t),
            })}
          </Text>
        </View>
      ) : null}
      {status.naechster ? (
        <View style={styles.jetztSpalte}>
          <Text style={{ color: colors.textMuted }}>
            {t('schedule.jetztNaechster', {
              titel: titelVon(status.naechster),
              minuten: dauerText(status.naechsterInMin ?? 0, t),
            })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Requirement „Rückkehr zur laufenden Woche über die Wochenangabe": die Wochenangabe selbst ist der Bedienweg. */
function Wochenkopf({
  stand,
  laufendeWoche,
  onWechsel,
}: {
  stand: Ansichtsstand;
  laufendeWoche: string;
  onWechsel: (stand: Ansichtsstand) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const glas = useLiquidGlassActive();
  const laufend = stand.wochenanfang === laufendeWoche;
  const bereich = t('schedule.wochenBereich', {
    von: formatTagesdatum(stand.wochenanfang),
    bis: formatTagesdatum(datumFuerWochentag(stand.wochenanfang, 'Sun')),
  });

  return (
    <GlassSurface
      interactive
      fallbackBackground="transparent"
      style={[styles.wochenkopf, glas && styles.wochenkopfIos]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('schedule.wocheVorige')}
        onPress={() => onWechsel({ ...stand, wochenanfang: verschiebeWoche(stand.wochenanfang, -1) })}
        style={styles.blaettern}
      >
        <BlaetterSymbol richtung="zurueck" />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={laufend ? bereich : t('schedule.wocheAktuell')}
        onPress={laufend ? undefined : () => onWechsel({ ...stand, wochenanfang: laufendeWoche })}
        style={styles.wochenText}
      >
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{bereich}</Text>
        {!laufend ? (
          <Text style={{ color: colors.accentText, fontSize: 12, textAlign: 'center' }}>{t('schedule.wocheAktuell')}</Text>
        ) : null}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('schedule.wocheNaechste')}
        onPress={() => onWechsel({ ...stand, wochenanfang: verschiebeWoche(stand.wochenanfang, 1) })}
        style={styles.blaettern}
      >
        <BlaetterSymbol richtung="vor" />
      </Pressable>
    </GlassSurface>
  );
}

/**
 * Requirement „Wochentagsleiste mit bedarfsweisem Samstag": Wochentag und
 * Kalenderdatum je Eintrag, ohne Terminanzahl (Requirement, REMOVED
 * „Belegungsvorschau je Tag"), über die gemeinsame Komponente
 * `WochentagsLeiste` (design.md, Entscheidung 8).
 */
function Wochentagsleiste({
  stand,
  wochentage,
  heutigerWochentag,
  onWaehle,
}: {
  stand: Ansichtsstand;
  wochentage: readonly Weekday[];
  heutigerWochentag: Weekday | null;
  onWaehle: (wochentag: Weekday) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <WochentagsLeiste
      aktiverWochentag={stand.wochentag}
      onWaehle={onWaehle}
      eintraege={wochentage.map((wochentag) => {
        const datum = datumFuerWochentag(stand.wochenanfang, wochentag);
        const aktiv = wochentag === stand.wochentag;
        return {
          wochentag,
          accessibilityLabel: `${t(`schedule.weekday.${wochentag}`)} ${formatTagesdatum(datum)}`,
          inhalt: (
            <>
              {/* Der heutige Tag ist unterstrichen. */}
              <Text
                style={[
                  { color: aktiv ? colors.onAccent : colors.text, fontWeight: '600' },
                  heutigerWochentag === wochentag && styles.heute,
                ]}
              >
                {t(`schedule.weekday.${wochentag}`)}
              </Text>
              <Text style={{ color: aktiv ? colors.onAccent : colors.textMuted, fontSize: 12 }}>
                {formatTagesdatum(datum)}
              </Text>
            </>
          ),
        };
      })}
    />
  );
}

/** Requirement „Kennzeichnung eines leeren Wochentags". */
function LeererTag({ grund }: { grund: ReturnType<typeof leerGrund> }) {
  const { t } = useTranslation();
  const text = grund === 'gueltigkeitszeitraum' ? t('schedule.tagLeerZeitraum') : t('schedule.tagLeerOhneTermine');

  return <MessageView title={t('schedule.tagLeerTitel')} body={text} style={styles.hinweisFlaeche} />;
}

/**
 * Requirement „Einblenden aller Veranstaltungen gewählter Module": die vier
 * Zustände Laden, Fehler/Offline und Leer, solange der Schalter aktiv ist —
 * ohne Bestand bleibt er wirkungslos und sagt es, der eigene Plan bleibt
 * davon unberührt (er wird unabhängig von dieser Anzeige gerendert). Anders
 * als `AsyncStates` (ARCH-N-020, die einzige Grundstruktur je Bildschirm)
 * ist dies eine kompakte Zusatzanzeige innerhalb des Tagesbereichs, nach
 * demselben Muster wie `LeererTag` — `AsyncStates`s datentragende Ansicht
 * würde mit ihrer `flex:1`-Fläche den übrigen Tagesbereich verdrängen.
 */
function AlternativenStatus({
  alleGeladen,
  isError,
  onWiederholen,
  keineGewaehltenModule,
}: {
  alleGeladen: boolean;
  isError: boolean;
  onWiederholen: () => void;
  keineGewaehltenModule: boolean;
}) {
  const { t } = useTranslation();
  const online = useOnlineStatus();

  if (isError) {
    const offline = !online;
    return (
      <MessageView
        symbol={offline ? 'offline' : 'warnung'}
        title={offline ? t('states.offlineTitle') : t('states.errorTitle')}
        body={t('schedule.alternativenNichtVerfuegbar')}
        action={<AppButton label={t('common.retry')} onPress={onWiederholen} />}
        style={styles.hinweisFlaeche}
      />
    );
  }
  if (!alleGeladen) {
    return <MessageView busy title={t('states.loading')} style={styles.hinweisFlaeche} />;
  }
  if (keineGewaehltenModule) {
    return (
      <MessageView
        title={t('schedule.alternativenLeerTitel')}
        body={t('schedule.alternativenLeerHinweis')}
        style={styles.hinweisFlaeche}
      />
    );
  }
  return null;
}

/**
 * Requirements „Proportionale Zeitachse", „Nebeneinanderdarstellung
 * überschneidender Termine" und „Hervorhebung des laufenden Termins und der
 * aktuellen Uhrzeit". Die Slots kommen unverändert
 * aus `dayLayout.layoutTag`; hier wird allein auf Pixel umgerechnet
 * (design.md, Entscheidung 1) — je Abschnitt eine eigene Höhe, keine lineare
 * Formel mehr.
 */
function Zeitachse({
  slots,
  spanne,
  konflikte,
  feiertag,
  jetztMin,
  jetztSek,
  onOeffne,
}: {
  slots: readonly DaySlot[];
  spanne: { vonMin: number; bisMin: number };
  konflikte: Konflikte;
  feiertag: FeiertagSchluessel | null;
  jetztMin: number | null;
  jetztSek: number;
  onOeffne: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  // Requirement „Hervorhebung des laufenden Termins und der aktuellen Uhrzeit",
  // Szenario „Uhrzeit vor dem ersten Termin": die Kennzeichnung wird an den
  // Rand geheftet, statt zu verschwinden.
  const jetztGeklemmt =
    jetztMin === null ? null : Math.min(Math.max(jetztMin, spanne.vonMin), spanne.bisMin);

  let cursor = 0;
  const abschnitte = slots.map((slot, index) => {
    const hoehe = slot.hoeheMin * DP_JE_MINUTE;
    const top = cursor;
    cursor += hoehe;
    return { slot, top, hoehe, key: index };
  });
  const gesamthoehe = cursor;

  return (
    <View style={[styles.achse, { height: gesamthoehe }]}>
      {abschnitte.map(({ slot, top, hoehe, key }) =>
        slot.art === 'luecke' ? (
          <View key={`luecke-${key}`} style={[styles.abschnitt, { top, height: hoehe }]}>
            {slot.kurz ? null : (
              <View
                accessibilityRole="text"
                accessibilityLabel={t('schedule.lueckeLabel', {
                  dauer: dauerText(slot.echteDauerMin, t),
                  von: formatZeit(slot.vonMin),
                  bis: formatZeit(slot.bisMin),
                })}
                style={styles.luecke}
              >
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {t('schedule.luecke', { dauer: dauerText(slot.echteDauerMin, t) })}
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View key={`belegt-${key}`} style={[styles.abschnitt, { top, height: hoehe }]}>
            {slot.slots.map((einzelslot) => (
              <View
                key={einzelslot.entry.id}
                style={[
                  styles.terminPlatz,
                  {
                    top: (einzelslot.entry.timeBeginMin - slot.vonMin) * DP_JE_MINUTE,
                    height: (einzelslot.entry.timeEndMin - einzelslot.entry.timeBeginMin) * DP_JE_MINUTE,
                    left: `${(einzelslot.spalte / einzelslot.spalten) * 100}%`,
                    width: `${(1 / einzelslot.spalten) * 100}%`,
                  },
                ]}
              >
                <TerminKachel
                  platz={{
                    hoeheDp: (einzelslot.entry.timeEndMin - einzelslot.entry.timeBeginMin) * DP_JE_MINUTE,
                    spalten: einzelslot.spalten,
                  }}
                  entry={einzelslot.entry}
                  konflikte={konflikte}
                  feiertag={feiertag}
                  jetztSek={jetztSek}
                  laeuft={
                    jetztMin !== null &&
                    einzelslot.entry.timeBeginMin <= jetztMin &&
                    jetztMin < einzelslot.entry.timeEndMin
                  }
                  onOeffne={onOeffne}
                />
              </View>
            ))}
          </View>
        ),
      )}

      {jetztGeklemmt !== null ? (
        <View
          accessibilityRole="text"
          accessibilityLabel={t('schedule.aktuelleUhrzeit', { zeit: formatZeit(jetztMin ?? jetztGeklemmt) })}
          style={[styles.uhrzeitMarke, { top: mapJetztAufAchse(jetztGeklemmt, abschnitte), backgroundColor: colors.danger }]}
        />
      ) : null}
    </View>
  );
}

/** Bildet eine (bereits an die Tagesspanne geklemmte) Uhrzeit auf die kumulierte Pixelposition der Abschnitte ab. */
function mapJetztAufAchse(
  minute: number,
  abschnitte: readonly { slot: DaySlot; top: number; hoehe: number }[],
): number {
  for (const { slot, top } of abschnitte) {
    if (minute >= slot.vonMin && minute <= slot.bisMin) {
      if (slot.art === 'luecke' && slot.gestaucht) return top; // in einer gestauchten Lücke nicht maßstabsgetreu abbildbar
      return top + (minute - slot.vonMin) * DP_JE_MINUTE;
    }
  }
  const letzter = abschnitte[abschnitte.length - 1];
  return letzter ? letzter.top + letzter.hoehe : 0;
}

/** Requirement „Abschalten der proportionalen Zeitachse": kompakte Liste ohne Lückendarstellung. */
function KompakteListe({
  termine,
  konflikte,
  feiertag,
  jetztSek,
  onOeffne,
}: {
  termine: readonly PlanEntry[];
  konflikte: Konflikte;
  feiertag: FeiertagSchluessel | null;
  jetztSek: number;
  onOeffne: (id: string) => void;
}) {
  return (
    <View style={styles.liste}>
      {termine.map((entry) => (
        <TerminKachel
          key={entry.id}
          entry={entry}
          konflikte={konflikte}
          feiertag={feiertag}
          jetztSek={jetztSek}
          laeuft={false}
          onOeffne={onOeffne}
        />
      ))}
    </View>
  );
}

/**
 * Ein Termin im Plan. Trägt alle Kennzeichnungen, die die Anforderungen
 * verlangen — eigen, deaktiviert, gruppenfremd, Prüfung, Konflikthinweis und
 * angenommener Konflikt —, jede zusätzlich zur Farbe als Text oder Symbol
 * (UX-F-070). Die Beschriftungsfarbe kommt aus `farbe.ts` und hält damit den
 * Mindestkontrast 4,5:1 ein (UX-N-010). Ein deaktivierter Termin
 * (`istAktiv`, Requirement „Wirkung eines deaktivierten Termins") bleibt an
 * seinem Platz, wird aber zusätzlich zur Zurücknahme über Text erkennbar.
 *
 * Requirement „Unterscheidung abgeleiteter Angaben von Quelldaten": Was die
 * App geschlossen hat, steht mit Symbol in einer eigenen Zeile, getrennt von
 * den Angaben der Nutzerin und des Fachbereichs. Reicht der Platz auf der
 * Zeitachse nicht (`platz`), stehen nur die Symbole neben der Uhrzeit; den
 * Text trägt das `accessibilityLabel`.
 */
export function TerminKachel({
  entry,
  konflikte,
  feiertag,
  jetztSek,
  laeuft,
  onOeffne,
  platz,
}: {
  /** Höhe und Spaltenzahl auf der Zeitachse; in der Liste ohne Beschränkung. */
  platz?: { hoeheDp: number; spalten: number };
  entry: PlanEntry;
  konflikte: Konflikte;
  /** Requirement „Hinweis auf gesetzlichen Feiertag": Kennung des Feiertags,
   * auf den der angezeigte Tag fällt, sonst `null`. */
  feiertag: FeiertagSchluessel | null;
  jetztSek: number;
  laeuft: boolean;
  onOeffne: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Requirement „Farbwahl je Termin": bei abgeschalteter Farbautomatik zeigt
  // ein automatisch eingefärbter Termin die neutrale Fläche, eine eigene
  // Farbwahl bleibt sichtbar (`anzeigeFarbe`, `farbe.ts`).
  const { einstellungen } = useAnsichtEinstellungen();
  const farbe = anzeigeFarbe(entry, einstellungen.farbautomatik);
  // Requirement „Zurückgenommene Darstellung eingeblendeter Termine": ein
  // eingeblendeter Termin zeigt eine aufgehellte, deckende Fläche; die Schrift
  // wird gegen genau diese Fläche gewählt und hält so 4,5:1 ein (`farbe.ts`).
  const flaeche = entry.einblendung ? aufgehellteFlaeche(farbe, colors.background) : farbe;
  const textfarbe = textfarbeFuerHintergrund(flaeche);
  const deaktiviert = !istAktiv(entry, jetztSek);
  // Requirement „Geltungsbereich des eigenen Namens": allein die Kachel zeigt
  // den eigenen Namen des Moduls (`modulnamen.ts`, design.md Entscheidung 4).
  const { namen } = useModulnamen();
  const titel = kachelTitel(entry, namen);

  // `schluss` kennzeichnet, was die App selbst geschlossen hat; `null` sind
  // Angaben, die aus der Hand der Nutzerin stammen.
  const kennzeichen: { text: string; schluss: SchlussArt | null }[] = [];
  const merke = (schluss: SchlussArt | null, text: string) => kennzeichen.push({ schluss, text });
  // Requirement „Hinweis auf gesetzlichen Feiertag": steht voran, damit er bei
  // mehreren Kennzeichen nicht als erstes abgeschnitten wird. Wie jedes andere
  // Kennzeichen trägt er die Bedeutung als Text, nie allein über Farbe (UX-F-070).
  if (feiertag !== null) {
    merke('feiertag', t('schedule.feiertagHinweis', { feiertag: t(`schedule.feiertage.${feiertag}`) }));
  }
  if (entry.einblendung?.art === 'alternative') merke('alternative', t('schedule.kennzeichenAlternative'));
  if (entry.einblendung?.art === 'nichtGewaehlt') merke('nichtGewaehlt', t('schedule.kennzeichenNichtGewaehlt'));
  // Angabe der Hochschule, kein Schluss der App: nicht in der `SchlussZeile`.
  const istPruefung = entry.kind === 'pruefung';
  if (entry.kind === 'eigen') merke(null, t('schedule.kennzeichenEigen'));
  if (deaktiviert) merke(null, t('schedule.kennzeichenDeaktiviert'));
  if (!entry.gruppenzugehoerig) merke('gruppenfremd', t('schedule.kennzeichenGruppenfremd'));
  if (konflikte.hinweisIds.has(entry.id)) merke('konflikt', t('schedule.konfliktHinweis'));
  if (konflikte.angenommenIds.has(entry.id)) merke('konflikt', t('schedule.konfliktKennzeichen'));
  if (laeuft) merke('laeuft', t('schedule.laeuftGerade'));

  const eigeneAngaben = kennzeichen.filter((k) => k.schluss === null).map((k) => k.text);
  const schluesse = kennzeichen.flatMap((k) =>
    k.schluss === null ? [] : [{ symbol: SCHLUSS_SYMBOL[k.schluss], text: k.text }],
  );
  const nurSymbole =
    platz !== undefined &&
    (platz.spalten >= KACHEL_SCHMAL_AB_SPALTEN ||
      platz.hoeheDp <
        KACHEL_MIT_SCHLUSSZEILE_DP +
          (entry.kind !== 'eigen' ? KACHEL_ZEILE_DP : 0) +
          (eigeneAngaben.length > 0 ? KACHEL_ZEILE_DP : 0));

  const zeitraum = `${formatZeit(entry.timeBeginMin)}–${formatZeit(entry.timeEndMin)}`;

  return (
    <Pressable
      testID={`kachel-${entry.id}`}
      accessibilityRole="button"
      accessibilityLabel={[
        zeitraum,
        titel,
        ...(entry.kind === 'pruefung' ? [t('schedule.pruefungen.kennzeichen'), raumAngabe(t, entry.raeume)] : []),
        ...kennzeichen.map((k) => k.text),
      ].join(' · ')}
      onPress={() => onOeffne(entry.id)}
      style={[
        styles.kachel,
        { backgroundColor: flaeche },
        istPruefung && [styles.kachelPruefung, { borderColor: colors.text }],
        laeuft && { borderColor: colors.text, borderWidth: 3 },
        deaktiviert && styles.kachelDeaktiviert,
        // Requirement „Zurückgenommene Darstellung eingeblendeter Termine": der
        // gestrichelte Rahmen in voller Veranstaltungsfarbe hält die Zuordnung
        // sichtbar, während die Fläche zurücktritt — beides kommt zur
        // Textkennzeichnung hinzu, ersetzt sie nie.
        entry.einblendung !== undefined && [styles.kachelEingeblendet, { borderColor: farbe }],
      ]}
    >
      <View style={styles.kachelZeitZeile}>
        <Text style={[styles.kachelZeit, { color: textfarbe }]} numberOfLines={1}>
          {zeitraum}
        </Text>
        {nurSymbole
          ? [...new Set(schluesse.map((s) => s.symbol))].map((symbol) => (
              <AppSymbol key={symbol} name={symbol} size={13} color={textfarbe} />
            ))
          : null}
      </View>
      <KachelTitel titel={titel} farbe={textfarbe} />
      {entry.kind === 'offiziell' ? (
        <Text style={[styles.kachelZeile, { color: textfarbe }]} numberOfLines={1}>
          {`${entry.courseType} · ${entry.roomId}`}
        </Text>
      ) : null}
      {entry.kind === 'pruefung' ? (
        <View style={styles.kachelSymbolZeile}>
          <AppSymbol name={PRUEFUNG_SYMBOL} size={13} color={textfarbe} />
          <Text style={[styles.kachelZeile, styles.kachelSymbolText, styles.kachelPruefungText, { color: textfarbe }]} numberOfLines={1}>
            {`${t('schedule.pruefungen.kennzeichen')} · ${raumAngabe(t, entry.raeume)}`}
          </Text>
        </View>
      ) : null}
      {eigeneAngaben.length > 0 ? (
        <Text style={[styles.kachelZeile, { color: textfarbe }]} numberOfLines={2}>
          {eigeneAngaben.join(' · ')}
        </Text>
      ) : null}
      {!nurSymbole && schluesse.length > 0 ? (
        <SchlussZeile>
          {[...new Map(schluesse.map((s) => [s.text, s])).values()].map((s) => (
            <View key={s.text} style={styles.kachelSymbolZeile}>
              <AppSymbol name={s.symbol} size={13} color={textfarbe} />
              <Text style={[styles.kachelZeile, styles.kachelSymbolText, { color: textfarbe }]} numberOfLines={2}>
                {s.text}
              </Text>
            </View>
          ))}
        </SchlussZeile>
      ) : null}
    </Pressable>
  );
}

/**
 * Requirement „Kürzung langer Veranstaltungsnamen unter Erhalt einer
 * Endzahl" (design.md, Entscheidung 3): Endet der Name auf eine Zahl, stehen
 * Stamm und Zahl nebeneinander — der Stamm schrumpft und wird vom Textlayout
 * am Ende mit „…" gekürzt, die Zahl schrumpft nie. Ohne Endzahl kürzt ein
 * einzelner Text am Ende. Keine Messung der verfügbaren Breite. Der
 * Vorleser bekommt den ungekürzten Namen über das `accessibilityLabel` der
 * Kachel.
 */
function KachelTitel({ titel, farbe }: { titel: string; farbe: string }) {
  const { stamm, endzahl } = teileEndzahl(titel);
  if (endzahl === null) {
    return (
      <Text testID="kachelTitel" style={[styles.kachelTitel, { color: farbe }]} numberOfLines={2} ellipsizeMode="tail">
        {titel}
      </Text>
    );
  }
  return (
    <View testID="kachelTitel" style={styles.kachelTitelZeile}>
      <Text
        testID="kachelTitelStamm"
        style={[styles.kachelTitel, styles.kachelTitelStamm, { color: farbe }]}
        numberOfLines={2}
        ellipsizeMode="tail"
      >
        {stamm}
      </Text>
      <Text testID="kachelTitelEndzahl" style={[styles.kachelTitel, styles.kachelTitelEndzahl, { color: farbe }]} numberOfLines={1}>
        {endzahl}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inhalt: { flex: 1, gap: 12 },
  tagBereich: { flex: 1 },
  tagBereichInhalt: { flexGrow: 1 },
  banner: { padding: 12, borderRadius: RADIUS.flaeche, gap: 8 },
  bannerIos: { borderRadius: 18 },
  bannerAktionen: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  jetzt: { flexDirection: 'row', borderBottomWidth: 1, paddingVertical: 10, gap: 12 },
  heute: { textDecorationLine: 'underline' },
  jetztSpalte: { flex: 1 },
  wochenkopf: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wochenkopfIos: { borderRadius: 22, paddingHorizontal: 6, paddingVertical: 2 },
  blaettern: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  wochenText: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  hinweisFlaeche: { flexGrow: 0, paddingVertical: 32 },
  achse: { position: 'relative', marginTop: 4 },
  abschnitt: { position: 'absolute', left: 0, right: 0 },
  luecke: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  terminPlatz: { position: 'absolute', paddingRight: 4 },
  uhrzeitMarke: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: RADIUS.flaeche },
  liste: { gap: 8 },
  kachel: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.flaeche,
    padding: 8,
    gap: 2,
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  // Requirement „Wirkung eines deaktivierten Termins": zurückgenommen dargestellt,
  // die Bedeutung trägt zusätzlich das Textkennzeichen (nie allein die Opazität).
  kachelDeaktiviert: { opacity: 0.55 },
  // Requirement „Visuelle Kennzeichnung von Prüfungsterminen": abgesetzter Rahmen.
  kachelPruefung: { borderWidth: 4 },
  kachelPruefungText: { fontWeight: '700' },
  kachelEingeblendet: { borderWidth: 2, borderStyle: 'dashed' },
  kachelZeit: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  kachelZeitZeile: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kachelSymbolZeile: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  kachelSymbolText: { flexShrink: 1 },
  kachelTitel: { fontSize: 14, fontWeight: '700' },
  kachelTitelZeile: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  kachelTitelStamm: { flexShrink: 1, minWidth: 0 },
  kachelTitelEndzahl: { flexShrink: 0 },
  kachelZeile: { fontSize: 12 },
});
