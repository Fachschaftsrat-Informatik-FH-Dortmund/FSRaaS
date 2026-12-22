import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { AppButton, SegmentedControl } from '@/ui/primitives';
import { KLASSIFIZIERUNGEN, MAX_AUSDRUCK_LAENGE, ZEITRAEUME } from '../suche';
import type { Einschraenkung } from './useEinschraenkung';

// Bedienelemente über der Meldungsliste: Suchfeld, Filter, erweiterter Modus
// und die Kennzeichnung aktiver Einschränkungen (Change `news-filter-und-suche`).

export function Einschraenkungen({ stand, hatMehr }: { stand: Einschraenkung; hatMehr: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [filterOffen, setFilterOffen] = useState(false);
  const { eingabefehler } = stand;
  const fehlertext = eingabefehler
    ? eingabefehler.art === 'syntaxfehler'
      ? t('news.suche.syntaxfehler', { grund: eingabefehler.grund })
      : t(eingabefehler.art === 'zu-aufwendig' ? 'news.suche.zuAufwendig' : 'news.suche.nichtUnterstuetzt')
    : null;

  return (
    <View style={styles.bereich}>
      <TextInput
        accessibilityLabel={t(stand.erweitert ? 'news.suche.ausdruck' : 'news.suche.platzhalter')}
        placeholder={t(stand.erweitert ? 'news.suche.ausdruck' : 'news.suche.platzhalter')}
        placeholderTextColor={colors.textMuted}
        value={stand.begriff}
        onChangeText={stand.setBegriff}
        maxLength={MAX_AUSDRUCK_LAENGE}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.feld, { borderColor: fehlertext ? colors.danger : colors.border, color: colors.text }]}
      />
      {fehlertext ? (
        <Text style={[styles.hinweis, { color: colors.danger }]} accessibilityLiveRegion="polite">
          ⚠ {fehlertext}
        </Text>
      ) : null}

      <Schalter label={t('news.suche.erweitert')} wert={stand.erweitert} onChange={stand.setErweitert} />
      {stand.erweitert ? (
        <Schalter label={t('news.suche.grossKlein')} wert={stand.grossKlein} onChange={stand.setGrossKlein} />
      ) : null}

      <AppButton
        label={
          stand.merkmale > 0
            ? t('news.filter.knopfAktiv', { anzahl: stand.merkmale })
            : t('news.filter.knopf')
        }
        variant="secondary"
        accessibilityState={{ expanded: filterOffen }}
        onPress={() => setFilterOffen((offen) => !offen)}
      />
      {filterOffen ? <Filterfeld stand={stand} /> : null}

      {stand.laeuft ? (
        <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('news.suche.laeuft')}</Text>
      ) : null}
      {stand.abgebrochen ? <Warnung text={t('news.suche.abgebrochen')} /> : null}
      {stand.fehlgeschlagen ? <Warnung text={t('news.suche.fehlgeschlagen')} /> : null}

      {stand.aktiv ? (
        <View style={[styles.aktiv, { borderColor: colors.accent }]} accessibilityLiveRegion="polite">
          <Text style={[styles.hinweis, { color: colors.text }]}>● {t('news.einschraenkung.aktiv')}</Text>
          {hatMehr ? (
            <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('news.einschraenkung.nurGeladen')}</Text>
          ) : null}
          <AppButton label={t('news.einschraenkung.aufheben')} variant="secondary" onPress={stand.zuruecksetzen} />
        </View>
      ) : null}
    </View>
  );
}

function Warnung({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.aktiv, { borderColor: colors.danger }]} accessibilityLiveRegion="polite">
      <Text style={[styles.hinweis, { color: colors.text }]}>⚠ {text}</Text>
    </View>
  );
}

function Schalter({ label, wert, onChange }: { label: string; wert: boolean; onChange: (wert: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.schalter}>
      <Text style={[styles.schalterText, { color: colors.text }]}>{label}</Text>
      <Switch
        value={wert}
        onValueChange={onChange}
        accessibilityLabel={label}
        accessibilityState={{ checked: wert }}
      />
    </View>
  );
}

const umgeschaltet = <T,>(liste: T[], wert: T) =>
  liste.includes(wert) ? liste.filter((w) => w !== wert) : [...liste, wert];

function Filterfeld({ stand }: { stand: Einschraenkung }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { filter, setFilter } = stand;
  return (
    <ScrollView
      style={[styles.filter, { borderColor: colors.border }]}
      contentContainerStyle={styles.filterInhalt}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.titel, { color: colors.textMuted }]}>{t('news.filter.klassifizierung')}</Text>
      <View style={styles.marken}>
        {KLASSIFIZIERUNGEN.map((k) => (
          <Marke
            key={k}
            label={t(`news.klassifizierung.${k}`)}
            gewaehlt={filter.klassifizierungen.includes(k)}
            onPress={() => setFilter({ ...filter, klassifizierungen: umgeschaltet(filter.klassifizierungen, k) })}
          />
        ))}
      </View>
      {stand.verteiler.length > 0 ? (
        <>
          <Text style={[styles.titel, { color: colors.textMuted }]}>{t('news.filter.verteiler')}</Text>
          <View style={styles.marken}>
            {stand.verteiler.map((v) => (
              <Marke
                key={v}
                label={v}
                gewaehlt={filter.verteiler.includes(v)}
                onPress={() => setFilter({ ...filter, verteiler: umgeschaltet(filter.verteiler, v) })}
              />
            ))}
          </View>
        </>
      ) : null}
      <Text style={[styles.titel, { color: colors.textMuted }]}>{t('news.filter.zeitraum')}</Text>
      <SegmentedControl
        label={t('news.filter.zeitraum')}
        options={ZEITRAEUME.map((z) => ({ value: z, label: t(`news.filter.zeitraumWert.${z}`) }))}
        value={filter.zeitraum}
        onChange={(zeitraum) => setFilter({ ...filter, zeitraum })}
      />
    </ScrollView>
  );
}

/** Ankreuzbare Marke der Mehrfachauswahl; Auswahl nicht nur über Farbe erkennbar. */
function Marke({ label, gewaehlt, onPress }: { label: string; gewaehlt: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: gewaehlt }}
      onPress={onPress}
      style={[
        styles.marke,
        { borderColor: colors.border },
        gewaehlt && { backgroundColor: colors.accent, borderColor: colors.accent },
      ]}
    >
      <Text style={[styles.markeText, { color: gewaehlt ? colors.onAccent : colors.text }]}>
        {gewaehlt ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bereich: { gap: 8 },
  feld: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  hinweis: { fontSize: 13 },
  schalter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  schalterText: { fontSize: 15, flex: 1 },
  aktiv: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  filter: { maxHeight: 260, flexGrow: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10 },
  filterInhalt: { padding: 10, gap: 8 },
  titel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  marken: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  marke: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  markeText: { fontSize: 15 },
});
