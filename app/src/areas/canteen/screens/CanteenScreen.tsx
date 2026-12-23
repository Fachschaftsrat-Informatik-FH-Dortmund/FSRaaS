import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { quelleMaxAlter } from '@/cache/ttl';
import { logError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { SymbolText } from '@/ui/AppSymbol';
import { Abschnittstitel } from '@/ui/Bedienelemente';
import { BlaetterSymbol } from '@/ui/BlaetterSymbol';
import { GlassSurface, useLiquidGlassActive } from '@/ui/GlassSurface';
import { AppButton, MessageView } from '@/ui/primitives';
import { SchreibwarteschlangeStatus } from '@/ui/SchreibwarteschlangeStatus';
import { Screen } from '@/ui/Screen';
import { AsyncStates, type QueryLike } from '@/ui/state/AsyncStates';
import {
  useMensen,
  useOeffnungsangaben,
  useSpeisepläne,
  type Gericht,
  type Mensa,
  type Oeffnungsangaben,
} from '../api';
import { konsolidiere, type KonsolidiertesGericht } from '../consolidate';
import {
  useBewertungen,
  useEigeneBewertungenAbgleich,
  useEigeneStufen,
  type Bewertungsuebersicht,
} from '../bewertungen';
import { ART_LOESCHEN, BEWERTUNGS_ARTEN, type BewertungsAuftrag } from '../eigeneBewertungen';
import { gerichtZiel } from '../gerichtRoute';
import { useGerichtFilter } from '../filter';
import { useSortierGruppierung } from '../sortierPreset';
import { wendeAn, type SortierKontext } from '../sortierung';
import { formatDatum } from '../datum';
import { preisFuer, preisText } from '../preise';
import { BewertungAnzeige } from '../ui/BewertungAnzeige';
import { AllergeneZusatzstoffe, Co2Angabe, GerichtName, Kennzeichnungen } from '../ui/GerichtAngaben';
import { usePriceGroup, type PriceGroup } from '../priceGroup';
import { nachholenBeimAppStart, richteAbgleichFuerBestandEin } from '../registerBackgroundTask';
import { useCanteenSelection } from '../selection';
import { AnkerListe } from '@/ui/AnkerListe';
import { wischRichtung } from '../gesten';
import {
  ausgabezeitFuer,
  istGeoeffnet,
  oeffnungszeitFuer,
  schliessungFuer,
} from '../oeffnungszeiten';
import { isoHeute, naechsterTag } from '../tageswahl';
import { useHeute } from '../useHeute';

// MENSA: Tages-Speiseplan als eine über die gewählten Mensen zusammengefasste
// Gerichtsliste (MENSA-F-012 ff.). Abschnitte und Gerichte-Reihenfolge folgen
// dem aktiven Sortier-/Gruppierpreset (`sortierung.ts` / `sortierPreset.ts`,
// Requirements „Wahl der Gruppierung" ff.); die maßgebliche Mensa bleibt an die
// Auswahlreihenfolge gebunden. Blättern über die Datumsauswahl (MENSA-F-045) und
// Wischen (MENSA-F-046), begrenzt auf heute und Folgetage (MENSA-F-042),
// geschlossene Wochenendtage übersprungen (Requirement „Überspringen
// geschlossener Wochenendtage"). Herunterziehen lädt neu (MENSA-F-240). Je
// Gericht die Gesamtbewertung als reine Anzeige; bewertet wird in der
// Detailansicht (Capability `canteen-ratings`).

export function CanteenScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const glas = useLiquidGlassActive();
  const { ids, loaded } = useCanteenSelection();
  const { mensen } = useMensen();
  // Requirement „Aktueller Tag als Ausgangspunkt der Tagesauswahl": Gemerkt wird
  // nur ein abweichend gewählter Tag (`null` = der Ansicht folgt „heute"), damit
  // sie über Nacht mitgeht; ein vergangener Tag fällt auf heute zurück.
  const heute = useHeute();
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const datum = gewaehlt !== null && gewaehlt > heute ? gewaehlt : heute;
  const setDatum = (tag: string) => setGewaehlt(tag === isoHeute() ? null : tag);

  useEffect(() => {
    void nachholenBeimAppStart();
  }, []);
  useEigeneBewertungenAbgleich();
  // Lieblingsgerichte können von einem anderen Gerät stammen: ohne Rückfrage
  // anmelden, wenn die Berechtigung schon besteht.
  const hatLieblingsgericht = Object.values(useEigeneStufen()).includes(3);
  useEffect(() => {
    if (!hatLieblingsgericht) return;
    richteAbgleichFuerBestandEin({ fragen: false }).catch((error: unknown) => logError('mensa.weckruf', error));
  }, [hatLieblingsgericht]);

  // Öffnungsangaben je gewählter Mensa (Requirement „Öffnungszeiten je Mensa und
  // Wochentag"): ein Abruf je Mensa, unabhängig vom angezeigten Tag — die Antwort
  // trägt Wochenplan, Vorausschau und Schließtage in einem. Sie steht hier oben,
  // weil das Überspringen geschlossener Wochenendtage sie braucht, und wird an die
  // Liste weitergegeben, statt dort ein zweites Mal abgerufen zu werden.
  const oeffnungsQueries = useOeffnungsangaben(ids);
  const oeffnungVon = new Map(ids.map((id, i) => [id, oeffnungsQueries[i]?.data]));

  // Maßgeblich für das Überspringen eines Wochenendtages ist die Öffnungsangabe,
  // nicht das Vorliegen eines Speiseplans: der Speiseplan führt grundsätzlich
  // keine Wochenendtage. Weil die Öffnungsangaben Wochenplan und Vorausschau in
  // einem tragen, ist dafür kein Vorabruf benachbarter Tage nötig.
  const eineGeoeffnet = (tag: string): boolean | undefined => {
    let bekannt = false;
    for (const id of ids) {
      const offen = istGeoeffnet(oeffnungVon.get(id), tag);
      if (offen === undefined) continue;
      bekannt = true;
      if (offen) return true;
    }
    return bekannt ? false : undefined;
  };

  const blaettern = (richtung: -1 | 1) => {
    const ziel = naechsterTag(datum, richtung, eineGeoeffnet);
    if (ziel) setDatum(ziel);
  };

  if (!loaded) {
    return (
      <Screen center>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  if (ids.length === 0) {
    return (
      <Screen center>
        <MessageView
          title={t('mensa.keineMensaTitel')}
          body={t('mensa.keineMensaHinweis')}
          action={
            <View style={styles.leerAktionen}>
              <AppButton
                label={t('mensa.mensenWaehlen')}
                onPress={() => router.push('/canteen/auswahl')}
              />
              <AppButton
                variant="secondary"
                label={t('mensa.alleMensenAnzeigen')}
                onPress={() => router.push(`/canteen/alle?datum=${datum}`)}
              />
            </View>
          }
        />
      </Screen>
    );
  }

  const amAnfang = datum <= heute;

  return (
    <Screen tight>
      {/* MENSA-F-280: Datumsauswahl mittig; der Filterzugang sitzt in der
          Kopfzeile (app/(tabs)/canteen/_layout.tsx), nicht hier. */}
      <GlassSurface
        interactive
        fallbackBackground="transparent"
        style={[styles.kopf, glas && styles.kopfGlas, glas && styles.kopfIos]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mensa.tagZurueck')}
          accessibilityState={{ disabled: amAnfang }}
          disabled={amAnfang}
          onPress={() => blaettern(-1)}
          style={styles.pfeil}
        >
          <BlaetterSymbol richtung="zurueck" aus={amAnfang} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={amAnfang ? formatDatum(datum, t) : t('mensa.zuHeuteHinweis')}
          accessibilityState={{ disabled: amAnfang }}
          disabled={amAnfang}
          onPress={() => setGewaehlt(null)}
          style={styles.datumFeld}
        >
          <Text style={[styles.datum, { color: colors.text }]}>{formatDatum(datum, t)}</Text>
          {!amAnfang ? (
            <Text style={[styles.zuHeute, { color: colors.accentText }]}>{t('mensa.zuHeute')}</Text>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mensa.tagVor')}
          onPress={() => blaettern(1)}
          style={styles.pfeil}
        >
          <BlaetterSymbol richtung="vor" />
        </Pressable>
      </GlassSurface>

      <SchreibwarteschlangeStatus
        arten={BEWERTUNGS_ARTEN}
        beschreibe={(e) =>
          t(e.art === ART_LOESCHEN ? 'bewertung.auftragLoeschen' : 'bewertung.auftragSpeichern', {
            name: (e.auftrag.nutzdaten as BewertungsAuftrag).name,
          })
        }
      />

      <MensaListe
        ids={ids}
        datum={datum}
        mensen={mensen}
        oeffnungVon={oeffnungVon}
        onBlaettern={blaettern}
        onTagWaehlen={setDatum}
      />
    </Screen>
  );
}

/** Öffnungsangaben je Mensa-Kennung; `undefined` = noch nicht geladen. */
type OeffnungKarte = Map<string, Oeffnungsangaben | undefined>;

function MensaListe({
  ids,
  datum,
  mensen,
  oeffnungVon,
  onBlaettern,
  onTagWaehlen,
}: {
  ids: string[];
  datum: string;
  mensen: Mensa[];
  oeffnungVon: OeffnungKarte;
  onBlaettern: (richtung: -1 | 1) => void;
  onTagWaehlen: (tag: string) => void;
}) {
  const { t } = useTranslation();
  const ergebnisse = useSpeisepläne(ids, datum);

  // `geoeffnet` entscheidet über den Zustand einer Mensa ohne Gericht — geschlossen
  // oder geöffnet ohne Speiseplan (Requirements „Geschlossen-Hinweis für
  // geschlossene Mensa" / „Hinweis für geöffnete Mensa ohne Speiseplan").
  const proMensa = ids.map((id, i) => ({
    mensaId: id,
    gerichte: ergebnisse[i]?.data?.gerichte ?? [],
    naechsteOeffnung: ergebnisse[i]?.data?.naechsteOeffnung ?? null,
    geoeffnet: istGeoeffnet(oeffnungVon.get(id), datum),
    // Ein gescheiterter Abruf ohne Zwischenstand ist kein fehlender Speiseplan.
    ladefehler: Boolean(ergebnisse[i]?.isError) && ergebnisse[i]?.data === undefined,
  }));

  const irgendwasGeladen = ergebnisse.some((r) => r.data !== undefined);

  // Von der Quelle selbst gemeldeter Stand (INT-020 `updated`, vom Backend als
  // `standAlter.quelleStand` durchgereicht). Maßgeblich ist der älteste über die
  // gewählten Mensen: der Hinweis soll den schlechtesten angezeigten Stand
  // nennen, nicht den besten (Requirement „Altershinweis bei veralteten Daten
  // der Mensa-Schnittstelle").
  // Nicht als Zeitpunkt lesbare Angaben fallen vorab heraus: ein `NaN` gewänne
  // je nach Reihenfolge den Vergleich und unterdrückte den Hinweis, obwohl eine
  // andere Mensa einen gültigen, überalterten Stand meldet.
  const quelleStaendeMs = ergebnisse
    .map((r) => r.data?.standAlter?.quelleStand)
    .map((x) => (typeof x === 'string' ? Date.parse(x) : Number.NaN))
    .filter((ms) => !Number.isNaN(ms));
  const aeltesterQuelleStand =
    quelleStaendeMs.length > 0 ? new Date(Math.min(...quelleStaendeMs)).toISOString() : null;

  const aktualisierteMs = ergebnisse
    .filter((r) => r.data !== undefined && r.dataUpdatedAt > 0)
    .map((r) => r.dataUpdatedAt);

  const aggregat: QueryLike<{ proMensa: typeof proMensa }> = {
    data: irgendwasGeladen ? { proMensa } : undefined,
    isPending: ergebnisse.every((r) => r.isPending),
    isError: ergebnisse.every((r) => r.isError) && !irgendwasGeladen,
    isFetching: ergebnisse.some((r) => r.isFetching),
    isStale: ergebnisse.some((r) => r.isStale),
    error: ergebnisse.find((r) => r.isError)?.error ?? null,
    dataUpdatedAt: aktualisierteMs.length > 0 ? Math.min(...aktualisierteMs) : 0,
    refetch: () => Promise.all(ergebnisse.map((r) => r.refetch())),
  };

  return (
    <AsyncStates
      query={aggregat}
      isEmpty={() => false}
      emptyNextStep={t('mensa.keinAngebotHinweis')}
      quelleStand={{
        zeitpunkt: aeltesterQuelleStand,
        maxAlterMs: quelleMaxAlter('speiseplan'),
      }}
    >
      {(data) => (
        <GerichtListe
          proMensa={data.proMensa}
          datum={datum}
          mensen={mensen}
          oeffnungVon={oeffnungVon}
          onBlaettern={onBlaettern}
          onTagWaehlen={onTagWaehlen}
          onAktualisieren={() => void aggregat.refetch()}
          aktualisiertGerade={aggregat.isFetching}
        />
      )}
    </AsyncStates>
  );
}

function GerichtListe({
  proMensa,
  datum,
  mensen,
  oeffnungVon,
  onBlaettern,
  onTagWaehlen,
  onAktualisieren: speiseplanNeuLaden,
  aktualisiertGerade,
}: {
  proMensa: {
    mensaId: string;
    gerichte: Gericht[];
    naechsteOeffnung: string | null;
    geoeffnet: boolean | undefined;
    ladefehler: boolean;
  }[];
  datum: string;
  mensen: Mensa[];
  oeffnungVon: OeffnungKarte;
  onBlaettern: (richtung: -1 | 1) => void;
  onTagWaehlen: (tag: string) => void;
  onAktualisieren: () => void;
  aktualisiertGerade: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const eigeneStufen = useEigeneStufen();
  const { karte: uebersichten, neuLaden: bewertungenNeuLaden } = useBewertungen(
    proMensa.map((p) => p.mensaId),
    datum,
  );
  const onAktualisieren = () => {
    speiseplanNeuLaden();
    bewertungenNeuLaden();
  };
  const { group } = usePriceGroup();
  const { betroffen } = useGerichtFilter();
  const { aktiv: preset } = useSortierGruppierung();

  const nameVon = useMemo(() => {
    const map = new Map(mensen.map((m) => [m.id, m.name]));
    return (id: string) => map.get(id) ?? id;
  }, [mensen]);

  const konsolidierung = useMemo(() => konsolidiere(proMensa), [proMensa]);
  const geschlossene = konsolidierung.geschlossene;
  const ohneSpeiseplan = konsolidierung.ohneSpeiseplan;
  // Requirement „Sichtbare Fehlermeldung beim Ladefehler": Wo sonst „kein
  // Speiseplan" stünde, steht bei gescheitertem Abruf der Fehler.
  const fehlerhaft = new Set(proMensa.filter((p) => p.ladefehler).map((p) => p.mensaId));
  const ladefehlerSichtbar = ohneSpeiseplan.some((id) => fehlerhaft.has(id));
  const ids = proMensa.map((p) => p.mensaId);
  const nurEineMensa = ids.length === 1;
  // Wiedereröffnungshinweis (Requirement „Wiedereröffnungshinweis an der
  // geschlossenen Mensa"): das Backend ermittelt `naechsteOeffnung` je Mensa aus
  // Öffnungsvorschau und Schließtagen und liefert sie mit dem Tages-Speiseplan
  // (api.ts, MensaQuelle.NaechsteOeffnung) — nicht mehr aus einem
  // Speiseplan-Bestand, dessen Horizont je Mensa schwankte.
  const naechsteOeffnungVon = useMemo(
    () => new Map(proMensa.map((p) => [p.mensaId, p.naechsteOeffnung])),
    [proMensa],
  );

  // Sortier-/Gruppiermodell (Requirements „Wahl der Gruppierung" ff.): die
  // Abschnitte folgen dem aktiven Preset statt der festen Mensa-Gliederung. Die
  // maßgebliche Mensa bleibt an die Auswahlreihenfolge gebunden.
  const kontext: SortierKontext = {
    preisGruppe: group,
    mensaReihenfolge: ids,
    mensaName: nameVon,
    sprache: i18n.language,
    // Überschrift eines CO₂-Klassen-Abschnitts — derselbe Klartext wie am
    // Gericht, damit Abschnitt und Abzeichen dieselbe Sprache sprechen.
    co2Name: (klasse) => t('mensa.co2Klasse', { klasse }),
    bewertung: (schluessel, art) =>
      art === 'community'
        ? uebersichten.get(schluessel)?.gesamt.durchschnitt
        : eigeneStufen[schluessel],
  };
  const struktur = wendeAn(preset, konsolidierung, kontext);
  const mensaGruppierung = struktur.gruppierungAktiv && preset.gruppierung === 'mensa';
  const hatGerichte = struktur.abschnitte.some((a) => a.gerichte.length > 0);

  // Ernährungsfilter je Abschnitt auswerten (MENSA-F-190/F-200) und den
  // Anzeigezustand jedes Abschnitts nach der Tabelle in design.md D3 bestimmen:
  // ein leerer Gerichte-Abschnitt wird bei Mensa-Gruppierung zum
  // Filter-Hinweis-Abschnitt, sonst entfällt er; ein geschlossener Abschnitt
  // bleibt immer erhalten. Die reine Sortierlogik erfährt nichts von Filtern.
  let ausgeblendet = 0;
  const angezeigte: {
    id: string;
    titel: string | null;
    art: 'gerichte' | 'geschlossen' | 'ohneSpeiseplan' | 'gefiltert';
    gerichte: KonsolidiertesGericht[];
  }[] = [];
  for (const a of struktur.abschnitte) {
    if (a.zustand === 'geschlossen' || a.zustand === 'ohneSpeiseplan') {
      angezeigte.push({ id: a.id, titel: a.titel, art: a.zustand, gerichte: [] });
      continue;
    }
    const sichtbar = a.gerichte.filter((e) => !betroffen(e.massgeblich));
    ausgeblendet += a.gerichte.length - sichtbar.length;
    if (sichtbar.length > 0) {
      angezeigte.push({ id: a.id, titel: a.titel, art: 'gerichte', gerichte: sichtbar });
    } else if (mensaGruppierung) {
      angezeigte.push({ id: a.id, titel: a.titel, art: 'gefiltert', gerichte: [] });
    }
  }

  const sichtbareIds = new Set(angezeigte.map((a) => a.id));
  const mehrereAbschnitte = angezeigte.length > 1;
  // Chip-Leiste (Requirement „Chip-Leiste zeigt Gruppen der aktiven Gruppierung"):
  // die Gruppen der aktiven Gruppierung in Gruppenreihenfolge; ohne Gruppierung
  // keine Chips. Bei Mensa-Gruppierung führt jede gewählte Mensa einen Abschnitt
  // — mit Angebot, mit Geschlossen-Hinweis, mit dem Hinweis auf den fehlenden
  // Speiseplan oder mit Filter-Hinweis —, ihr Chip ist damit stets auswählbar;
  // nicht auswählbar bleibt nur eine Gruppe ohne eigenen Abschnitt, was allein
  // die Kategorie-Gruppierung betrifft (Requirement „Nicht auswählbare Chips
  // ohne sichtbaren Abschnitt").
  const chips = !struktur.gruppierungAktiv
    ? []
    : mensaGruppierung
      ? struktur.abschnitte.map((a) => ({
          id: a.id,
          titel: nameVon(a.id),
          deaktiviert: !sichtbareIds.has(a.id),
        }))
      : struktur.abschnitte.map((a) => ({
          id: a.id,
          titel: a.titel ?? t('mensa.sammelgruppe'),
          deaktiviert: !sichtbareIds.has(a.id),
        }));

  // Der PanResponder entsteht einmal; er ruft deshalb über das Ref das Callback
  // des aktuellen Tages auf.
  const blaetternRef = useRef(onBlaettern);
  useEffect(() => {
    blaetternRef.current = onBlaettern;
  });
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_e, g) => {
        const richtung = wischRichtung(g.dx);
        if (richtung !== 0) blaetternRef.current(richtung);
      },
    }),
  ).current;

  /**
   * Öffnungszeit-Zeile einer Mensa für den Fußbereich, mit der Ausgabezeit, wo die
   * Quelle eine abweichende führt (Requirement „Ausweis der Ausgabezeit bei
   * abweichender Öffnungszeit"). `null`, wenn die Mensa am Tag geschlossen ist
   * oder die Quelle keine Zeit führt.
   */
  const oeffnungZeile = (id: string): string | null => {
    const zeit = oeffnungszeitFuer(oeffnungVon.get(id), datum);
    if (!zeit) return null;
    const ausgabe = ausgabezeitFuer(oeffnungVon.get(id), datum);
    const mensa = nameVon(id);
    return ausgabe
      ? t('mensa.oeffnungszeitMensaMitAusgabe', { mensa, zeit, ausgabe })
      : t('mensa.oeffnungszeitMensa', { mensa, zeit });
  };

  /**
   * Geschlossen-Hinweis samt Grund, Zeitraum und Wiedereröffnungstag — wortgleich,
   * ob er im Abschnitt der Mensa steht (Gruppierung „nach Mensa") oder am
   * Listenende (Requirements „Geschlossen-Hinweis für geschlossene Mensa",
   * „Grund und Zeitraum einer Schließung", „Wiedereröffnungshinweis an der
   * geschlossenen Mensa").
   */
  const geschlossenText = (id: string): string => {
    const teile = [t('mensa.geschlossenHeute', { mensa: nameVon(id) })];
    const schliessung = schliessungFuer(oeffnungVon.get(id), datum);
    if (schliessung) {
      const { grund, bis } = schliessung;
      const datumKurz = bis != null ? kurzdatum(bis) : null;
      if (grund != null && datumKurz != null) {
        teile.push(t('mensa.schliessungGrundBis', { grund, datum: datumKurz }));
      } else if (grund != null) {
        teile.push(t('mensa.schliessungGrund', { grund }));
      } else if (datumKurz != null) {
        teile.push(t('mensa.schliessungBis', { datum: datumKurz }));
      }
    }
    const wieder = naechsteOeffnungVon.get(id) ?? null;
    if (wieder != null) teile.push(formatWiedereroeffnung(wieder, datum, t));
    return teile.join(' ');
  };

  // Öffnungszeit-, Geschlossen- und „kein Speiseplan"-Zeilen erscheinen im
  // Fußbereich nur, wenn die Gruppierung nicht „nach Mensa" ist — bei
  // Mensa-Gruppierung tragen die Abschnittsüberschriften die Öffnungszeit und die
  // Abschnitte selbst die Hinweise (design.md D5, Requirements „Öffnungszeit an
  // der Mensa-Abschnittsüberschrift" / „Geschlossen-Hinweis für geschlossene
  // Mensa" / „Hinweis für geöffnete Mensa ohne Speiseplan"). Führt am Tag keine
  // gewählte Mensa ein Angebot, entstehen gar keine Abschnitte (design.md D4,
  // Leerzustand „Heute kein Angebot") — dann trägt der Fußbereich den vollen
  // Kontext, unabhängig von der Gruppierung. Für eine geschlossene Mensa
  // erscheint keine Öffnungszeit (Requirement „Keine Öffnungszeit für
  // geschlossene Mensa"); für eine geöffnete ohne Speiseplan erscheint sie.
  const mensaAbschnitteAktiv = mensaGruppierung && hatGerichte;
  const oeffnungszeilen = mensaAbschnitteAktiv
    ? []
    : proMensa
        .filter((p) => !geschlossene.includes(p.mensaId) && !p.ladefehler)
        .map((p) => oeffnungZeile(p.mensaId))
        .filter((z): z is string => z !== null);

  const fuss = (
    <View style={styles.fuss}>
      {oeffnungszeilen.map((z) => (
        <Text key={z} style={[styles.fussZeile, { color: colors.textMuted }]}>
          {z}
        </Text>
      ))}
      {ausgeblendet > 0 ? (
        <Text style={[styles.fussZeile, { color: colors.textMuted }]}>
          {t('mensa.ausgeblendet', { count: ausgeblendet })}
        </Text>
      ) : null}
      {!mensaAbschnitteAktiv
        ? geschlossene.map((id) => (
            <Text key={id} style={[styles.fussZeile, { color: colors.textMuted }]}>
              {geschlossenText(id)}
            </Text>
          ))
        : null}
      {!mensaAbschnitteAktiv
        ? ohneSpeiseplan.map((id) => (
            <Text key={id} style={[styles.fussZeile, { color: colors.textMuted }]}>
              {t(fehlerhaft.has(id) ? 'mensa.ladefehlerMensa' : 'mensa.keinSpeiseplanMensa', {
                mensa: nameVon(id),
              })}
            </Text>
          ))
        : null}
      {ladefehlerSichtbar ? (
        <AppButton variant="secondary" label={t('common.retry')} onPress={onAktualisieren} />
      ) : null}
      <View style={styles.fussAktion}>
        <AlleMensenKnopf datum={datum} />
      </View>
    </View>
  );

  const refreshControl = (
    <RefreshControl refreshing={aktualisiertGerade} onRefresh={onAktualisieren} />
  );

  // Alle Gerichte durch den Filter ausgeblendet und kein Abschnitt bleibt stehen
  // — eigener Leerzustand (Abschnitt 7). Bei Mensa-Gruppierung tritt dieser Fall
  // nicht ein: dort behält jede Mensa mit Angebot ihren Abschnitt als
  // Filter-Hinweis (design.md D3).
  if (hatGerichte && angezeigte.length === 0 && ausgeblendet > 0) {
    return (
      <ScrollView
        contentContainerStyle={styles.liste}
        refreshControl={refreshControl}
        {...swipe.panHandlers}
      >
        <MessageView
          symbol="zusatzstoffe"
          title={t('mensa.alleAusgeblendetTitel')}
          body={t('mensa.alleAusgeblendetHinweis')}
        />
        {fuss}
      </ScrollView>
    );
  }

  // Requirement „Schließtag aller gewählten Mensen": Die Schließung ist die
  // Hauptaussage, ohne zusätzlichen Hinweis auf den fehlenden Speiseplan.
  if (!hatGerichte && geschlossene.length === ids.length) {
    const wieder = geschlossene
      .map((id) => naechsteOeffnungVon.get(id))
      .filter((tag): tag is string => !!tag)
      .sort()[0];
    const titel =
      wieder && tageDifferenz(datum, wieder) > 1
        ? t('mensa.geschlossenBisTitel', { datum: langDatum(vortag(wieder), i18n.language) })
        : t('mensa.geschlossenTitel', { count: ids.length });
    return (
      <ScrollView
        contentContainerStyle={styles.liste}
        refreshControl={refreshControl}
        {...swipe.panHandlers}
      >
        <MessageView
          title={titel}
          action={
            <View style={styles.leerAktionen}>
              {geschlossene.map((id) => (
                <Text key={id} style={[styles.geschlossenGrund, { color: colors.text }]}>
                  {geschlossenText(id)}
                </Text>
              ))}
              {wieder ? (
                <AppButton
                  label={t('mensa.zumTag', { datum: langDatum(wieder, i18n.language) })}
                  onPress={() => onTagWaehlen(wieder)}
                />
              ) : null}
              <AlleMensenKnopf datum={datum} />
            </View>
          }
        />
      </ScrollView>
    );
  }

  // Keine der gewählten Mensen führt ein Angebot: der querschnittliche
  // Leerzustand „Heute kein Angebot" (Capability `architecture`), nicht eine
  // Liste aus lauter Geschlossen-Abschnitten (design.md D4).
  if (!hatGerichte) {
    return (
      <ScrollView
        contentContainerStyle={styles.liste}
        refreshControl={refreshControl}
        {...swipe.panHandlers}
      >
        {ladefehlerSichtbar ? (
          <MessageView symbol="warnung" title={t('states.errorTitle')} />
        ) : (
          <MessageView
            title={t(datum === isoHeute() ? 'mensa.keinAngebotTitel' : 'mensa.keinAngebotAndererTagTitel')}
            body={t('mensa.keinAngebotHinweis')}
          />
        )}
        {fuss}
      </ScrollView>
    );
  }

  return (
    <>
      <AnkerListe
        chips={chips}
        contentContainerStyle={styles.liste}
        scrollProps={{
          refreshControl,
          showsVerticalScrollIndicator: false,
          ...swipe.panHandlers,
        }}
        fuss={fuss}
        abschnitte={angezeigte.map((abschnitt) => {
          // Öffnungszeit an der Überschrift nur bei Mensa-Gruppierung und nur für
          // eine Mensa, die die Schnittstelle nicht als geschlossen führt — also
          // auch für eine geöffnete ohne Speiseplan und für eine vollständig
          // gefilterte, nie für eine geschlossene (design.md D5, Requirements
          // „Keine Öffnungszeit für geschlossene Mensa" / „Öffnungszeit an der
          // Mensa-Abschnittsüberschrift"). Die Abschnitts-Kennung ist bei
          // Mensa-Gruppierung die Mensa-Kennung.
          const zeit =
            mensaGruppierung && abschnitt.art !== 'geschlossen' && !fehlerhaft.has(abschnitt.id)
              ? oeffnungszeitFuer(oeffnungVon.get(abschnitt.id), datum)
              : null;
          // Ausgabezeit nur, wo die Quelle eine von der Öffnungszeit abweichende
          // führt (Requirement „Ausweis der Ausgabezeit bei abweichender
          // Öffnungszeit").
          const ausgabe = zeit ? ausgabezeitFuer(oeffnungVon.get(abschnitt.id), datum) : null;
          // Überschrift: bei Mensa-Gruppierung immer (auch bei nur einem Abschnitt,
          // D6); sonst wie bisher nur bei mehreren Abschnitten mit Titel.
          const zeigeKopf = mensaGruppierung
            ? true
            : struktur.gruppierungAktiv && mehrereAbschnitte && abschnitt.titel != null;
          const kopfName = mensaGruppierung ? nameVon(abschnitt.id) : abschnitt.titel;
          return {
            id: abschnitt.id,
            inhalt: (
              <View style={styles.sektion}>
                {zeigeKopf && kopfName != null ? (
                  <View>
                    <Abschnittstitel>{kopfName}</Abschnittstitel>
                    {zeit ? (
                      <View style={styles.sektionZeiten}>
                        <Text style={[styles.sektionZeit, { color: colors.textMuted }]}>
                          {t('mensa.oeffnungszeit', { zeit })}
                        </Text>
                        {ausgabe ? (
                          <Text style={[styles.sektionZeit, { color: colors.textMuted }]}>
                            {t('mensa.ausgabezeit', { zeit: ausgabe })}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {abschnitt.art === 'geschlossen' ? (
                  <Text style={[styles.hinweisZeile, { color: colors.textMuted }]}>
                    {geschlossenText(abschnitt.id)}
                  </Text>
                ) : null}
                {abschnitt.art === 'ohneSpeiseplan' ? (
                  <Text style={[styles.hinweisZeile, { color: colors.textMuted }]}>
                    {t(fehlerhaft.has(abschnitt.id) ? 'mensa.ladefehler' : 'mensa.keinSpeiseplan')}
                  </Text>
                ) : null}
                {abschnitt.art === 'gefiltert' ? (
                  <Text style={[styles.hinweisZeile, { color: colors.textMuted }]}>
                    {t('mensa.mensaGefiltert')}
                  </Text>
                ) : null}
                {abschnitt.gerichte.map((g) => (
                  <GerichtKarte
                    key={g.schluessel}
                    eintrag={g}
                    zeigeAnbieter={mensaGruppierung ? g.anbieter.length > 1 : !nurEineMensa}
                    nameVon={nameVon}
                    group={group}
                    favorit={eigeneStufen[g.schluessel] === 3}
                    uebersicht={uebersichten.get(g.schluessel)}
                    onOeffnen={() =>
                      router.push(gerichtZiel(g.schluessel, g.massgeblich.mensaId, datum))
                    }
                  />
                ))}
              </View>
            ),
          };
        })}
      />
    </>
  );
}

function GerichtKarte({
  eintrag,
  zeigeAnbieter,
  nameVon,
  group,
  favorit,
  uebersicht,
  onOeffnen,
}: {
  eintrag: KonsolidiertesGericht;
  zeigeAnbieter: boolean;
  nameVon: (id: string) => string;
  group: PriceGroup;
  favorit: boolean;
  uebersicht: Bewertungsuebersicht | undefined;
  onOeffnen: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const g = eintrag.massgeblich;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('bewertung.oeffnenHinweis')}
      onPress={onOeffnen}
      style={[styles.zeile, { borderBottomColor: colors.border }]}
    >
      <View style={styles.zeileKopf}>
        <GerichtName gericht={g} style={styles.zeileName} />
        <View style={styles.preisSpalte}>
          <Text style={[styles.preis, { color: colors.text }]}>{preisText(preisFuer(g, group))}</Text>
          <Text style={[styles.preisGruppe, { color: colors.textMuted }]}>{t(`priceGroup.${group}`)}</Text>
        </View>
      </View>
      {favorit ? (
        <SymbolText symbol="lieblingsgericht" textStyle={styles.liebling}>
          {t('mensa.lieblingsgericht')}
        </SymbolText>
      ) : null}
      {uebersicht ? <BewertungAnzeige mittel={uebersicht.gesamt} /> : null}

      {zeigeAnbieter ? (
        <Text style={[styles.anbieter, { color: colors.textMuted }]}>
          {t('mensa.angebotIn', { mensen: eintrag.anbieter.map(nameVon).join(', ') })}
        </Text>
      ) : null}

      <Kennzeichnungen gericht={g} />

      <Co2Angabe klasse={g.co2Klasse} />

      <AllergeneZusatzstoffe gericht={g} />
    </Pressable>
  );
}

function AlleMensenKnopf({ datum }: { datum: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <AppButton
      variant="secondary"
      label={t('mensa.alleMensenAnzeigen')}
      onPress={() => router.push(`/canteen/alle?datum=${datum}`)}
    />
  );
}

// -------------------------------------------------------------------- Helfer

/**
 * Wiedereröffnungshinweis (Requirement „Wiedereröffnungshinweis an der
 * geschlossenen Mensa", design.md D3): der Wochentag des ermittelten Tages,
 * ergänzt um das Datum in Kurzform, wenn der Tag mehr als sechs Tage vom
 * angezeigten Tag entfernt liegt — sonst wäre „Montag" mit dem nächsten oder
 * übernächsten Montag zu verwechseln.
 */
function formatWiedereroeffnung(naechsteOeffnung: string, datum: string, t: TFunction): string {
  const [y, m, d] = naechsteOeffnung.split('-').map(Number);
  const wd = new Date(y!, m! - 1, d!).getDay();
  const tag = t(`mensa.weekday.${wd}`);
  if (tageDifferenz(datum, naechsteOeffnung) <= 6) return t('mensa.wiederGeoeffnet', { tag });
  return t('mensa.wiederGeoeffnetDatum', { tag, datum: kurzdatum(naechsteOeffnung) });
}

/** „4. Januar" in der Oberflächensprache. */
function langDatum(isoDatum: string, sprache: string): string {
  const [y, m, d] = isoDatum.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(sprache, { day: 'numeric', month: 'long' });
}

function vortag(isoDatum: string): string {
  const [y, m, d] = isoDatum.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! - 1)).toISOString().slice(0, 10);
}

/** ISO-Datum als Tag und Monat (`04.10.`) — das Jahr trägt keine Auskunft hinzu. */
function kurzdatum(isoDatum: string): string {
  const [, m, d] = isoDatum.split('-');
  return `${d}.${m}.`;
}

/** Anzahl ganzer Tage zwischen zwei ISO-Datumsangaben (`bis` − `von`). */
function tageDifferenz(von: string, bis: string): number {
  const [y1, m1, d1] = von.split('-').map(Number);
  const [y2, m2, d2] = bis.split('-').map(Number);
  const t1 = Date.UTC(y1!, m1! - 1, d1!);
  const t2 = Date.UTC(y2!, m2! - 1, d2!);
  return Math.round((t2 - t1) / 86_400_000);
}

const styles = StyleSheet.create({
  kopf: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kopfGlas: { paddingHorizontal: 6, paddingVertical: 2 },
  kopfIos: { borderRadius: 999 },
  pfeil: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  datumFeld: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  datum: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  zuHeute: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  leerAktionen: { gap: 8, alignSelf: 'stretch' },
  geschlossenGrund: { fontSize: 16, lineHeight: 23 },
  liste: { gap: 16, paddingBottom: 24 },
  sektion: { gap: 4 },
  sektionZeiten: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, paddingTop: 4 },
  sektionZeit: { fontSize: 13, fontVariant: ['tabular-nums'] },
  hinweisZeile: { fontSize: 13 },
  zeile: { borderBottomWidth: 1, paddingVertical: 12, gap: 4 },
  zeileKopf: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  zeileName: { flex: 1 },
  preisSpalte: { alignItems: 'flex-end' },
  preis: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  preisGruppe: { fontSize: 12 },
  liebling: { fontWeight: '700' },
  anbieter: { fontSize: 13 },
  fuss: { gap: 6, paddingTop: 4 },
  fussZeile: { fontSize: 13 },
  fussAktion: { marginTop: 8 },
});
