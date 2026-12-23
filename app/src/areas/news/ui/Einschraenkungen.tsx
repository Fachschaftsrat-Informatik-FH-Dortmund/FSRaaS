import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RADIUS, useTheme } from '@/theme';
import { AppSymbol, SymbolText } from '@/ui/AppSymbol';
import { Abschnittstitel, Eingabefeld, SchaltZeile } from '@/ui/Bedienelemente';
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
      <Eingabefeld
        accessibilityLabel={t(stand.erweitert ? 'news.suche.ausdruck' : 'news.suche.platzhalter')}
        placeholder={t(stand.erweitert ? 'news.suche.ausdruck' : 'news.suche.platzhalter')}
        value={stand.begriff}
        onChangeText={stand.setBegriff}
        maxLength={MAX_AUSDRUCK_LAENGE}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={fehlertext ? { borderColor: colors.danger } : undefined}
      />
      {fehlertext ? (
        <View accessibilityLiveRegion="polite">
          <SymbolText symbol="warnung" color={colors.danger}>{fehlertext}</SymbolText>
        </View>
      ) : null}

      <SchaltZeile label={t('news.suche.erweitert')} value={stand.erweitert} onValueChange={stand.setErweitert} />
      {stand.erweitert ? (
        <SchaltZeile label={t('news.suche.grossKlein')} value={stand.grossKlein} onValueChange={stand.setGrossKlein} />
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
          <Text style={[styles.aktivTitel, { color: colors.text }]}>{t('news.einschraenkung.aktiv')}</Text>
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
      <SymbolText symbol="warnung">{text}</SymbolText>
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
      <Abschnittstitel>{t('news.filter.klassifizierung')}</Abschnittstitel>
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
          <Abschnittstitel>{t('news.filter.verteiler')}</Abschnittstitel>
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
      <Abschnittstitel>{t('news.filter.zeitraum')}</Abschnittstitel>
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
      {gewaehlt ? <AppSymbol name="haken" size={14} color={colors.onAccent} /> : null}
      <Text style={[styles.markeText, { color: gewaehlt ? colors.onAccent : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bereich: { gap: 8 },
  hinweis: { fontSize: 13 },
  aktivTitel: { fontSize: 15, fontWeight: '700' },
  aktiv: { borderWidth: 1, borderRadius: RADIUS.flaeche, padding: 10, gap: 6 },
  filter: { maxHeight: 260, flexGrow: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.flaeche },
  filterInhalt: { padding: 10, gap: 8 },
  marken: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  marke: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: RADIUS.bedienelement,
    flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center',
  },
  markeText: { fontSize: 15 },
});
