import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { NurFuerBerechtigte } from '@/auth/NurFuerBerechtigte';
import { AnkerListe } from '@/ui/AnkerListe';
import { useTheme } from '@/theme';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { useStudiengaenge, useTermineFuerEndpunkte } from '../api';
import { auswahlbestandZustand } from '../quellenZustand';
import { useEinrichtung } from '../einrichtung';
import { baueModulliste, type Modul, type ModulAbschnitt } from '../kursbaum';
import { filtereModulAbschnitte } from '../kurssuche';
import { registriereModulauswahlAktion } from '../modulauswahlAktion';
import { navigiereNachAbmeldung, useWeiterAktionAnmelden } from '../weiterAktion';
import { planEintraegeFuerModul } from '../planungsstand';
import { useScheduleEntries } from '../planStore';
import type { OfficialTermin, PlanEntry } from '../typen';
import { StandHinweis } from '../ui/StandHinweis';

export { planEintraegeFuerModul };

// Modulauswahl (Requirement „Modulauswahl ohne Veranstaltungsart und Gruppen-
// Slot"): reine Ankreuzliste, die nur beantwortet „welche Module belege ich".
// Aufgebaut auf `kursbaum.baueModulliste`/`kurssuche.filtereModulAbschnitte`,
// Abschnittsnavigation über `AnkerListe` (design.md, Entscheidung 5) — die
// einzige Fachsemester-Navigation, kein zusätzliches Filterelement
// (Requirement „Gliederung der Modulauswahl nach Fachsemester"). Die
// Modulauswahl schreibt noch nichts in den persönlichen Plan (design.md,
// Non-Goal) — sie sammelt Kandidaten; welche Veranstaltungsart und welcher
// Gruppen-Slot gilt, entscheidet der Planungsmodus (eigener Change). Ein
// bereits vorhandener Planeintrag zu einem Modul zeigt es dennoch angekreuzt
// (Requirement „Abwahl eines Moduls mit vorhandenen Planeinträgen").

function abschnittSchluessel(kennung: ModulAbschnitt['kennung']): string {
  return kennung.art === 'fachsemester' ? `fachsemester:${kennung.grade}` : `endpunkt:${kennung.name}`;
}

/** Requirement „Einrichtung des Stundenplans nur nach Anmeldung". */
export function CourseSelectionScreen() {
  return (
    <NurFuerBerechtigte>
      <Modulauswahl />
    </NurFuerBerechtigte>
  );
}

function Modulauswahl() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const { einrichtung, loaded: einrichtungGeladen } = useEinrichtung();
  const { entries, loaded: planGeladen, entfernen } = useScheduleEntries();
  const { studiengaenge, zustand: studiengaengeQuery, standZeitpunkt } = useStudiengaenge();

  const gewaehlteEndpunkte = useMemo(
    () =>
      studiengaenge
        .filter((s) => einrichtung.endpunkte.includes(s.sname))
        .map((s) => ({ sname: s.sname, name: s.name })),
    [studiengaenge, einrichtung.endpunkte],
  );
  const termineQuery = useTermineFuerEndpunkte(gewaehlteEndpunkte);

  const abschnitte = useMemo(() => baueModulliste(termineQuery.perEndpunkt), [termineQuery.perEndpunkt]);

  // Requirement „Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots":
  // Ohne Endpunktliste ist die Terminabfrage leer und gälte sonst als geladen.
  const aggregat = auswahlbestandZustand(studiengaengeQuery, termineQuery, einrichtung.endpunkte.length);

  const [suchtext, setSuchtext] = useState('');
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [bestaetigungFuer, setBestaetigungFuer] = useState<string | null>(null);
  const [verwerfenBestaetigen, setVerwerfenBestaetigen] = useState(false);
  const [verwerfenEntscheidungOffen, setVerwerfenEntscheidungOffen] = useState(false);
  const seedRef = useRef(false);

  const alleModule = useMemo(() => abschnitte.flatMap((a) => a.module), [abschnitte]);

  // Requirement „Verwerfen der Modulauswahl": Kopfzeilen-Bedienweg
  // (`_layout.tsx`, außerhalb dieses Komponentenbaums), dasselbe Register-Muster
  // wie der Planungsmodus (`planungAktion.ts`).
  useEffect(() => {
    registriereModulauswahlAktion({
      verwerfen: () => {
        // Ein noch offener Einzelmodul-Bedienweg (Abwahl mit Planeinträgen)
        // würde sonst gleichzeitig mit der globalen Rückfrage stehen bleiben.
        setBestaetigungFuer(null);
        setVerwerfenBestaetigen(true);
      },
    });
    return () => registriereModulauswahlAktion(null);
  }, []);

  // Requirements „Weiterführender Bedienweg in der Kopfzeile" und „Eigener
  // Schritt für die Gruppenkennung nach der Modulauswahl": Der Weg zum
  // nächsten Schritt sitzt in der Kopfzeile (`weiterAktion.ts`) und führt auf
  // den Schritt zur Gruppenkennung, nicht mehr unmittelbar in den
  // Planungsmodus. Die angekreuzten Module reisen unverändert als
  // Routenparameter mit (design.md, Entscheidung 3).
  //
  // An- und Abmeldung liegen in `useWeiterAktionAnmelden`, der Navigationsweg
  // hinter `navigiereNachAbmeldung` — beides für alle drei Bildschirme dieses
  // Bedienwegs gleich (Change `weiter-bedienweg-absturzschutz`, design.md
  // Entscheidungen 2 und 3).
  const weiter = useCallback(() => {
    if (auswahl.length === 0) return;
    navigiereNachAbmeldung(() =>
      router.push({ pathname: '/gruppenkennung', params: { module: auswahl.join(',') } }),
    );
  }, [auswahl, router]);

  useWeiterAktionAnmelden(auswahl.length > 0, weiter);

  function verwerfenBestaetigt() {
    setVerwerfenBestaetigen(false);
    const betroffen = alleModule.some((m) => auswahl.includes(m.key) && planEintraegeFuerModul(entries, m).length > 0);
    if (betroffen) {
      setVerwerfenEntscheidungOffen(true);
    } else {
      setAuswahl([]);
    }
  }

  function verwerfenEntscheidungGetroffen(terminEntfernen: boolean) {
    if (terminEntfernen) {
      for (const modul of alleModule.filter((m) => auswahl.includes(m.key))) {
        for (const eintrag of planEintraegeFuerModul(entries, modul)) entfernen(eintrag.id);
      }
    }
    setAuswahl([]);
    setVerwerfenEntscheidungOffen(false);
  }

  // Ein Modul, zu dem bereits Planeinträge stehen (aus einem früheren Stand
  // oder vom Planungsmodus), erscheint ohne Zutun angekreuzt — einmalig,
  // sobald der Auswahlbestand vorliegt.
  useEffect(() => {
    if (seedRef.current || abschnitte.length === 0) return;
    seedRef.current = true;
    const vorbelegt = abschnitte
      .flatMap((a) => a.module)
      .filter((m) => planEintraegeFuerModul(entries, m).length > 0)
      .map((m) => m.key);
    if (vorbelegt.length > 0) setAuswahl(vorbelegt);
  }, [abschnitte, entries]);

  if (!einrichtungGeladen || !planGeladen) {
    return (
      <Screen center>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  if (einrichtung.endpunkte.length === 0) {
    return (
      <Screen center>
        <MessageView
          symbol="—"
          title={t('schedule.kurseKeineEinrichtungTitel')}
          body={t('schedule.kurseKeineEinrichtungHinweis')}
          action={<AppButton label={t('schedule.einrichtungOeffnen')} onPress={() => router.push('/einrichtung')} />}
        />
      </Screen>
    );
  }

  const gefiltert = filtereModulAbschnitte(abschnitte, { text: suchtext });

  function modulUmschalten(modul: Modul) {
    const aktuell = auswahl.includes(modul.key);
    if (!aktuell) {
      setAuswahl((bisher) => [...bisher, modul.key]);
      return;
    }
    const betroffene = planEintraegeFuerModul(entries, modul);
    if (betroffene.length === 0) {
      setAuswahl((bisher) => bisher.filter((k) => k !== modul.key));
      return;
    }
    setBestaetigungFuer(modul.key); // Requirement „Abwahl eines Moduls mit vorhandenen Planeinträgen", vorbelegt auf „nein"
  }

  const abwahlModul = bestaetigungFuer === null ? undefined : alleModule.find((m) => m.key === bestaetigungFuer);

  function abwahlBestaetigen(modul: Modul, terminEntfernen: boolean) {
    setAuswahl((bisher) => bisher.filter((k) => k !== modul.key));
    if (terminEntfernen) {
      for (const eintrag of planEintraegeFuerModul(entries, modul)) entfernen(eintrag.id);
    }
    setBestaetigungFuer(null);
  }

  return (
    <Screen tight>
      <StandHinweis zeitpunkt={standZeitpunkt ?? termineQuery.veraltetSeit} />
      <TextInput
        accessibilityLabel={t('schedule.kurseSuchePlatzhalter')}
        placeholder={t('schedule.kurseSuchePlatzhalter')}
        value={suchtext}
        onChangeText={setSuchtext}
        style={[styles.suche, { borderColor: colors.border, color: colors.text }]}
      />

      <AsyncStates<OfficialTermin[]>
        query={aggregat}
        isEmpty={() => gefiltert.length === 0}
        emptyTitle={t('schedule.kurseLeerTitel')}
        emptyNextStep={t('schedule.kurseLeerHinweis')}
      >
        {() => (
          <AnkerListe
            chips={gefiltert.map((a) => ({
              id: abschnittSchluessel(a.kennung),
              titel: a.kennung.art === 'fachsemester' ? t('schedule.fachsemesterOption', { grade: a.kennung.grade }) : a.kennung.name,
            }))}
            abschnitte={gefiltert.map((a) => ({
              id: abschnittSchluessel(a.kennung),
              inhalt: (
                <View style={styles.abschnitt}>
                  <Text style={[styles.abschnittTitel, { color: colors.textMuted }]}>
                    {a.kennung.art === 'fachsemester'
                      ? t('schedule.fachsemesterOption', { grade: a.kennung.grade })
                      : a.kennung.name}
                  </Text>
                  {a.module.map((modul) => (
                    <ModulZeile
                      key={modul.key}
                      modul={modul}
                      gewaehlt={auswahl.includes(modul.key)}
                      onUmschalten={() => modulUmschalten(modul)}
                    />
                  ))}
                </View>
              ),
            }))}
            contentContainerStyle={styles.liste}
          />
        )}
      </AsyncStates>

      {/*
        Requirement „Bestätigungsdialoge als Pop-up": alle drei Rückfragen
        dieser Ansicht erscheinen über ihr — auch über dem Kopfzeilen-Bedienweg
        „Verwerfen". Schließen ohne Antwort: Abwahl unterbleibt (Modul bleibt
        angekreuzt), Verwerfen unterbleibt, und die zweite Stufe nach bereits
        bestätigtem Verwerfen gilt als „behalten" (design.md, Entscheidung 3).
      */}
      <ConfirmDialog
        visible={abwahlModul !== undefined}
        message={t('schedule.modulAbwahlFrage')}
        actions={[
          {
            label: t('schedule.modulAbwahlBehalten'),
            variant: 'primary',
            onPress: () => abwahlModul && abwahlBestaetigen(abwahlModul, false),
          },
          {
            label: t('schedule.modulAbwahlEntfernen'),
            variant: 'destructive',
            onPress: () => abwahlModul && abwahlBestaetigen(abwahlModul, true),
          },
        ]}
        onDismiss={() => setBestaetigungFuer(null)}
      />

      <ConfirmDialog
        visible={verwerfenBestaetigen}
        message={t('schedule.modulauswahlVerwerfenFrage')}
        actions={[
          { label: t('schedule.modulauswahlVerwerfenBestaetigen'), variant: 'destructive', onPress: verwerfenBestaetigt },
          { label: t('common.cancel'), onPress: () => setVerwerfenBestaetigen(false) },
        ]}
        onDismiss={() => setVerwerfenBestaetigen(false)}
      />

      <ConfirmDialog
        visible={verwerfenEntscheidungOffen}
        message={t('schedule.modulAbwahlFrage')}
        actions={[
          { label: t('schedule.modulAbwahlBehalten'), variant: 'primary', onPress: () => verwerfenEntscheidungGetroffen(false) },
          {
            label: t('schedule.modulAbwahlEntfernen'),
            variant: 'destructive',
            onPress: () => verwerfenEntscheidungGetroffen(true),
          },
        ]}
        onDismiss={() => verwerfenEntscheidungGetroffen(false)}
      />
    </Screen>
  );
}

function ModulZeile({
  modul,
  gewaehlt,
  onUmschalten,
}: {
  modul: Modul;
  gewaehlt: boolean;
  onUmschalten: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: gewaehlt }}
        accessibilityLabel={modul.name}
        onPress={onUmschalten}
        style={[styles.zeile, { borderBottomColor: colors.border }]}
      >
        <Text style={{ color: gewaehlt ? colors.accent : colors.border, fontSize: 18, width: 24 }}>
          {gewaehlt ? '☑' : '☐'}
        </Text>
        <View style={styles.zeileText}>
          <Text style={{ color: colors.text }}>{modul.name}</Text>
          {modul.courseId ? (
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('schedule.kurseModul', { modul: modul.courseId })}</Text>
          ) : null}
        </View>
      </Pressable>

    </View>
  );
}

const styles = StyleSheet.create({
  suche: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16, marginBottom: 10 },
  liste: { paddingBottom: 24 },
  abschnitt: { gap: 4, marginBottom: 16 },
  abschnittTitel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  zeile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  zeileText: { flex: 1 },
});
