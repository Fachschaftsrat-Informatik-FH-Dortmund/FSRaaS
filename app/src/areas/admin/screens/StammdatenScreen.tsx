import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton, SegmentedControl } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { AdminGate } from '../ui/AdminGate';
import { Meldung } from '../ui/Meldung';
import { useEntfernenRueckfrage } from '../ui/useEntfernenRueckfrage';
import { useAdminApi, type Stammdaten } from '../api';
import { parseGanzzahl } from '../zahl';

// ADMIN-F-180 / ADMIN-F-190: Mensa-, Raum- und Links-Liste sowie Semestertermine
// und Ticket-Bildausschnitt anlegen, ändern und entfernen. Gespeichert wird der
// Bestand als Ganzes, abgesichert gegen gleichzeitige Bearbeitung über den Stand
// (ADMIN-F-200). Öffnungszeiten und Speiseplan-URL der Mensen folgen mit dem
// MENSA-Schnitt (Roadmap-Schritt 4).

type Mensa = Stammdaten['mensen'][number];
type MensaEntwurf = Entwurf['mensen'][number];
type Raum = Stammdaten['raeume'][number];
type Link = Stammdaten['links'][number];
type Raumgroesse = Raum['groesse'];

type Ausschnitt = NonNullable<Stammdaten['ticketBildausschnitt']>;
const KANTEN = ['links', 'oben', 'rechts', 'unten'] as const;
const KANTEN_LABEL = {
  links: 'admin.stammdaten.ticketLinks',
  oben: 'admin.stammdaten.ticketOben',
  rechts: 'admin.stammdaten.ticketRechts',
  unten: 'admin.stammdaten.ticketUnten',
} as const;

/** Bestand im Editor: die Zahlenfelder als eingegebener Text. */
type Entwurf = Omit<Stammdaten, 'mensen' | 'ticketBildausschnitt'> & {
  mensen: (Omit<Mensa, 'reihenfolge'> & { reihenfolge: string })[];
  ticketBildausschnitt?: Record<keyof Ausschnitt, string>;
};

const LEERER_AUSSCHNITT = { links: '0', oben: '0', rechts: '0', unten: '0' };

function alsEntwurf({ mensen, ticketBildausschnitt: a, ...rest }: Stammdaten): Entwurf {
  return {
    ...rest,
    mensen: mensen.map((m) => ({ ...m, reihenfolge: String(m.reihenfolge) })),
    ticketBildausschnitt: a && {
      links: String(a.links),
      oben: String(a.oben),
      rechts: String(a.rechts),
      unten: String(a.unten),
    },
  };
}

/** Parst die Zahlenfelder; `ungueltig` nennt den i18n-Schlüssel des ersten fehlerhaften. */
function alsStammdaten({ mensen, ticketBildausschnitt: a, ...rest }: Entwurf): Stammdaten | { ungueltig: string } {
  let ungueltig: string | null = null;
  const zahl = (text: string, label: string) => {
    const n = parseGanzzahl(text);
    if (n === null) ungueltig ??= label;
    return n ?? 0;
  };
  const daten: Stammdaten = {
    ...rest,
    mensen: mensen.map((m) => ({ ...m, reihenfolge: zahl(m.reihenfolge, 'admin.stammdaten.order') })),
  };
  if (a) {
    const [links, oben, rechts, unten] = KANTEN.map((k) => zahl(a[k], KANTEN_LABEL[k]));
    daten.ticketBildausschnitt = { links: links!, oben: oben!, rechts: rechts!, unten: unten! };
  }
  return ungueltig === null ? daten : { ungueltig };
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const istDatumOderLeer = (v?: string) => !v || DATUM.test(v);

export function StammdatenScreen() {
  const { t } = useTranslation();
  const { stammdaten, stammdatenSpeichern } = useAdminApi();

  return (
    <AdminGate>
      <Screen scroll>
        <AsyncStates query={stammdaten} isEmpty={() => false} emptyNextStep={t('admin.stammdaten.emptyNextStep')}>
          {({ daten, etag }) => <Editor daten={daten} etag={etag} speichern={stammdatenSpeichern} />}
        </AsyncStates>
      </Screen>
    </AdminGate>
  );
}

function Editor({
  daten,
  etag,
  speichern,
}: {
  daten: Stammdaten;
  etag: string;
  speichern: ReturnType<typeof useAdminApi>['stammdatenSpeichern'];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [entwurf, setEntwurf] = useState<Entwurf>(() => alsEntwurf(daten));
  const [meldung, setMeldung] = useState<{ schluessel: string; fehler: boolean; feld?: string } | null>(null);
  const { frage, dialog } = useEntfernenRueckfrage();

  useEffect(() => {
    setEntwurf(alsEntwurf(daten));
  }, [daten]);

  /** Jede Änderung am Entwurf macht die Rückmeldung zum letzten Speichern gegenstandslos. */
  const aendern = (wie: (d: Entwurf) => Entwurf) => {
    setMeldung(null);
    setEntwurf(wie);
  };

  const setMensa = (i: number, patch: Partial<MensaEntwurf>) =>
    aendern((d) => ({ ...d, mensen: d.mensen.map((m, k) => (k === i ? { ...m, ...patch } : m)) }));
  const setRaum = (i: number, patch: Partial<Raum>) =>
    aendern((d) => ({ ...d, raeume: d.raeume.map((r, k) => (k === i ? { ...r, ...patch } : r)) }));
  const setLink = (i: number, patch: Partial<Link>) =>
    aendern((d) => ({ ...d, links: d.links.map((l, k) => (k === i ? { ...l, ...patch } : l)) }));
  const setTermin = (patch: Partial<Stammdaten['semestertermine']>) =>
    aendern((d) => ({ ...d, semestertermine: { ...d.semestertermine, ...patch } }));
  const setAusschnitt = (patch: Partial<NonNullable<Entwurf['ticketBildausschnitt']>>) =>
    aendern((d) => ({
      ...d,
      ticketBildausschnitt: { ...LEERER_AUSSCHNITT, ...d.ticketBildausschnitt, ...patch },
    }));

  const setStandardMensa = (i: number) =>
    aendern((d) => ({
      ...d,
      mensen: d.mensen.map((m, k) => ({ ...m, standardAuswahl: k === i ? !m.standardAuswahl : false })),
    }));

  async function speichernJetzt() {
    const termine = entwurf.semestertermine;
    if (
      ![
        termine.semesterBeginn,
        termine.semesterEnde,
        termine.naechsterWinterSemesterBeginn,
        termine.naechsterSommerSemesterBeginn,
      ].every(istDatumOderLeer)
    ) {
      setMeldung({ schluessel: 'admin.stammdaten.dateError', fehler: true });
      return;
    }
    const geprueft = alsStammdaten(entwurf);
    if ('ungueltig' in geprueft) {
      setMeldung({ schluessel: 'admin.stammdaten.zahlFehler', fehler: true, feld: t(geprueft.ungueltig) });
      return;
    }
    setMeldung(null);
    try {
      await speichern.mutateAsync({ daten: geprueft, etag });
      setMeldung({ schluessel: 'admin.saved', fehler: false });
    } catch (error) {
      const err = AppError.from(error);
      setMeldung({ schluessel: err.status === 412 ? 'admin.staleReloaded' : 'admin.saveError', fehler: true });
    }
  }

  const ausschnitt = entwurf.ticketBildausschnitt ?? LEERER_AUSSCHNITT;

  return (
    <View style={styles.wrap}>
      <Abschnitt titel={t('admin.stammdaten.mensen')}>
        {entwurf.mensen.map((m, i) => (
          <View key={`mensa-${i}`} style={[styles.karte, { borderColor: colors.border }]}>
            <Feld label={t('admin.stammdaten.mensaId')} value={m.id} onChange={(v) => setMensa(i, { id: v })} />
            <Feld label={t('admin.stammdaten.name')} value={m.name} onChange={(v) => setMensa(i, { name: v })} />
            <Feld
              label={t('admin.stammdaten.quelleId')}
              value={m.quelleId ?? ''}
              onChange={(v) => setMensa(i, { quelleId: v || undefined })}
            />
            <Feld
              label={t('admin.stammdaten.order')}
              value={m.reihenfolge}
              keyboard
              onChange={(v) => setMensa(i, { reihenfolge: v })}
            />
            <SchalterZeile
              label={t('admin.stammdaten.default')}
              value={m.standardAuswahl}
              onChange={() => setStandardMensa(i)}
            />
            <AppButton
              label={t('admin.remove')}
              variant="destructive"
              onPress={() =>
                frage(m.name || m.id || m.quelleId || '', () => aendern((d) => ({ ...d, mensen: d.mensen.filter((_, k) => k !== i) })))
              }
            />
          </View>
        ))}
        <AppButton
          label={t('admin.stammdaten.addMensa')}
          variant="secondary"
          onPress={() =>
            setEntwurf((d) => ({
              ...d,
              mensen: [...d.mensen, { id: '', name: '', standardAuswahl: false, reihenfolge: String(d.mensen.length * 10 + 10) }],
            }))
          }
        />
      </Abschnitt>

      <Abschnitt titel={t('admin.stammdaten.raeume')}>
        {entwurf.raeume.map((r, i) => (
          <View key={`raum-${i}`} style={[styles.karte, { borderColor: colors.border }]}>
            <Feld
              label={t('admin.stammdaten.roomId')}
              value={r.roomId}
              onChange={(v) => setRaum(i, { roomId: v })}
            />
            <SegmentedControl<Raumgroesse>
              label={t('admin.stammdaten.size')}
              value={r.groesse}
              onChange={(v) => setRaum(i, { groesse: v })}
              options={[
                { value: 'klein', label: t('admin.stammdaten.sizeKlein') },
                { value: 'mittel', label: t('admin.stammdaten.sizeMittel') },
                { value: 'gross', label: t('admin.stammdaten.sizeGross') },
              ]}
            />
            <SchalterZeile
              label={t('admin.stammdaten.ekey')}
              value={r.ekeyZugaenglich}
              onChange={(v) => setRaum(i, { ekeyZugaenglich: v })}
            />
            <Feld
              label={t('admin.stammdaten.schliesszeit')}
              value={r.schliesszeit ?? ''}
              onChange={(v) => setRaum(i, { schliesszeit: v || null })}
            />
            <AppButton
              label={t('admin.remove')}
              variant="destructive"
              onPress={() =>
                frage(r.roomId || r.schliesszeit || '', () => aendern((d) => ({ ...d, raeume: d.raeume.filter((_, k) => k !== i) })))
              }
            />
          </View>
        ))}
        <AppButton
          label={t('admin.stammdaten.addRaum')}
          variant="secondary"
          onPress={() =>
            setEntwurf((d) => ({
              ...d,
              raeume: [...d.raeume, { roomId: '', groesse: 'mittel', ekeyZugaenglich: false }],
            }))
          }
        />
      </Abschnitt>

      <Abschnitt titel={t('admin.stammdaten.links')}>
        {entwurf.links.map((l, i) => (
          <View key={`link-${i}`} style={[styles.karte, { borderColor: colors.border }]}>
            <Feld label={t('admin.stammdaten.name')} value={l.bezeichnung} onChange={(v) => setLink(i, { bezeichnung: v })} />
            <Feld label="URL" value={l.url} onChange={(v) => setLink(i, { url: v })} />
            <Feld
              label={t('admin.stammdaten.group')}
              value={l.gruppe ?? ''}
              onChange={(v) => setLink(i, { gruppe: v || undefined })}
            />
            <AppButton
              label={t('admin.remove')}
              variant="destructive"
              onPress={() =>
                frage(l.bezeichnung || l.url || l.gruppe || '', () => aendern((d) => ({ ...d, links: d.links.filter((_, k) => k !== i) })))
              }
            />
          </View>
        ))}
        <AppButton
          label={t('admin.stammdaten.addLink')}
          variant="secondary"
          onPress={() =>
            setEntwurf((d) => ({
              ...d,
              links: [...d.links, { bezeichnung: '', url: '', reihenfolge: d.links.length * 10 + 10 }],
            }))
          }
        />
      </Abschnitt>

      <Abschnitt titel={t('admin.stammdaten.semester')}>
        <Feld
          label={t('admin.stammdaten.semesterBeginn')}
          value={entwurf.semestertermine.semesterBeginn ?? ''}
          onChange={(v) => setTermin({ semesterBeginn: v || undefined })}
        />
        <Feld
          label={t('admin.stammdaten.semesterEnde')}
          value={entwurf.semestertermine.semesterEnde ?? ''}
          onChange={(v) => setTermin({ semesterEnde: v || undefined })}
        />
        <Feld
          label={t('admin.stammdaten.semesterWinter')}
          value={entwurf.semestertermine.naechsterWinterSemesterBeginn ?? ''}
          onChange={(v) => setTermin({ naechsterWinterSemesterBeginn: v || undefined })}
        />
        <Feld
          label={t('admin.stammdaten.semesterSommer')}
          value={entwurf.semestertermine.naechsterSommerSemesterBeginn ?? ''}
          onChange={(v) => setTermin({ naechsterSommerSemesterBeginn: v || undefined })}
        />
      </Abschnitt>

      <Abschnitt titel={t('admin.stammdaten.ticket')}>
        {/* Einheit nach Vertrag `Bildausschnitt` (Change `semesterticket`, design.md Entscheidung 4). */}
        <Text style={[styles.feldLabel, { color: colors.textMuted }]}>{t('admin.stammdaten.ticketEinheit')}</Text>
        <Feld
          label={t('admin.stammdaten.ticketLinks')}
          value={ausschnitt.links}
          keyboard
          onChange={(v) => setAusschnitt({ links: v })}
        />
        <Feld
          label={t('admin.stammdaten.ticketOben')}
          value={ausschnitt.oben}
          keyboard
          onChange={(v) => setAusschnitt({ oben: v })}
        />
        <Feld
          label={t('admin.stammdaten.ticketRechts')}
          value={ausschnitt.rechts}
          keyboard
          onChange={(v) => setAusschnitt({ rechts: v })}
        />
        <Feld
          label={t('admin.stammdaten.ticketUnten')}
          value={ausschnitt.unten}
          keyboard
          onChange={(v) => setAusschnitt({ unten: v })}
        />
      </Abschnitt>

      {meldung ? <Meldung text={t(meldung.schluessel, { feld: meldung.feld })} fehler={meldung.fehler} /> : null}
      <AppButton label={t('admin.save')} onPress={speichernJetzt} disabled={speichern.isPending} />
      {dialog}
    </View>
  );
}

function Abschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.abschnitt}>
      <Text style={[styles.abschnittTitel, { color: colors.textMuted }]}>{titel}</Text>
      {children}
    </View>
  );
}

function Feld({
  label,
  value,
  onChange,
  keyboard,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.feld}>
      <Text style={[styles.feldLabel, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard ? 'numeric' : 'default'}
        accessibilityLabel={label}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
    </View>
  );
}

function SchalterZeile({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.schalter}>
      <Text style={[styles.feldLabel, { color: colors.text }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  abschnitt: { gap: 8 },
  abschnittTitel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  karte: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  feld: { gap: 4 },
  feldLabel: { fontSize: 13 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12 },
  schalter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
});
