import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Application from 'expo-application';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { languagePreferences, type LanguagePreference } from '@/i18n/languagePreference';
import { logError } from '@/errors/AppError';
import {
  readStartView, writeStartView, startViewOptions, type StartView,
} from '@/navigation/startView';
import { useBenachrichtigungEinstellung } from '@/areas/canteen/benachrichtigungEinstellung';
import { richteAbgleichFuerBestandEin } from '@/areas/canteen/registerBackgroundTask';
import { usePriceGroup, priceGroups, type PriceGroup } from '@/areas/canteen/priceGroup';
import { useHelligkeitEinstellung } from '@/areas/semester-ticket/helligkeitEinstellung';
import { useAppearanceMode, useTheme, appearanceModes, type AppearanceMode } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { Abschnittstitel, SchaltZeile } from '@/ui/Bedienelemente';
import { RadioList, SegmentedControl } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { DatenLoeschen } from '../ui/DatenLoeschen';
import { Datenschutz } from '../ui/Datenschutz';
import { KontoLoeschen } from '../ui/KontoLoeschen';

// Einstellungen — Teilumfang von Roadmap-Schritt 2: Erscheinungsbild (SET-F-020),
// Oberflächensprache (SET-F-100/110) und Startansicht (SET-F-160); mit Schritt 8
// die Ticket-Helligkeit (SET-F-050). Alle wirken sofort, ohne separaten
// Speichern-Schritt. Darunter Datenschutz, Angaben zur App und „Alle lokalen
// Daten löschen" und die Kontolöschung.
export function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { mode, setMode } = useAppearanceMode();
  const { preference, setPreference } = useLanguage();
  const { group, setGroup } = usePriceGroup();
  const { erhoehen: ticketHell, setErhoehen: setTicketHell } = useHelligkeitEinstellung();
  const { ein: lieblingsHinweis, setEin: setLieblingsHinweis } = useBenachrichtigungEinstellung();
  const [hinweisGesperrt, setHinweisGesperrt] = useState(false);
  const schalteLieblingsHinweis = async (ein: boolean) => {
    setHinweisGesperrt(false);
    try {
      await setLieblingsHinweis(ein);
      if (ein) setHinweisGesperrt(!(await richteAbgleichFuerBestandEin({ fragen: true })));
    } catch (error) {
      logError('settings.lieblingsHinweis', error);
    }
  };
  const [startView, setStartView] = useState<StartView>('schedule');
  useEffect(() => {
    readStartView().then(setStartView).catch((error) => logError('settings.startView', error));
  }, []);
  const changeStartView = (next: StartView) => {
    setStartView(next);
    writeStartView(next).catch((error) => logError('settings.startView.save', error));
  };

  const startViewLabel = (value: StartView) =>
    value === 'last' ? t('settings.startViewLast') : t(`nav.${value}`);

  return (
    <Screen scroll>
      <View style={styles.group}>
        <Abschnittstitel>{t('settings.appearanceLabel')}</Abschnittstitel>
        <SegmentedControl<AppearanceMode>
          label={t('settings.appearanceLabel')}
          value={mode}
          onChange={setMode}
          options={appearanceModes.map((m) => ({ value: m, label: t(`appearance.${m}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('settings.languageLabel')}</Abschnittstitel>
        <SegmentedControl<LanguagePreference>
          label={t('settings.languageLabel')}
          value={preference}
          onChange={setPreference}
          options={languagePreferences.map((p) => ({ value: p, label: t(`language.${p}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('settings.startViewLabel')}</Abschnittstitel>
        <RadioList<StartView>
          label={t('settings.startViewLabel')}
          value={startView}
          onChange={changeStartView}
          options={startViewOptions.map((v) => ({ value: v, label: startViewLabel(v) }))}
        />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('settings.priceGroupLabel')}</Abschnittstitel>
        <SegmentedControl<PriceGroup>
          label={t('settings.priceGroupLabel')}
          value={group}
          onChange={setGroup}
          options={priceGroups.map((p) => ({ value: p, label: t(`priceGroup.${p}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('nav.canteen')}</Abschnittstitel>
        <NavZeile label={t('settings.canteenSelection')} onPress={() => router.push('/canteen/auswahl')} />
        <SchaltZeile
          label={t('settings.favoriteDishNotification')}
          value={lieblingsHinweis}
          onValueChange={(ein) => void schalteLieblingsHinweis(ein)}
        />
        {hinweisGesperrt ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>
            {t('settings.favoriteDishNotificationBlocked')}
          </Text>
        ) : null}
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('settings.ticketLabel')}</Abschnittstitel>
        <SchaltZeile label={t('settings.ticketBrightness')} value={ticketHell} onValueChange={setTicketHell} />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('datenschutz.titel')}</Abschnittstitel>
        <Datenschutz />
      </View>

      <View style={styles.group}>
        <Abschnittstitel>{t('settings.appLabel')}</Abschnittstitel>
        {/* Aus dem installierten Build, nie aus dem JavaScript-Paket. */}
        <Text style={[styles.rowText, { color: colors.text }]}>
          {t('settings.version', { version: Application.nativeApplicationVersion ?? t('settings.nichtVerfuegbar') })}
        </Text>
        <Text style={[styles.rowText, { color: colors.text }]}>
          {t('settings.build', { build: Application.nativeBuildVersion ?? t('settings.nichtVerfuegbar') })}
        </Text>
        <NavZeile label={t('bibliotheken.titel')} onPress={() => router.push('/more/bibliotheken')} />
      </View>

      <DatenLoeschen />
      <KontoLoeschen />
    </Screen>
  );
}

function NavZeile({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.border }]}
    >
      <Text style={[styles.rowText, styles.rowLabel, { color: colors.text }]}>{label}</Text>
      <AppSymbol name="weiter" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1 },
  rowText: { fontSize: 16, fontVariant: ['tabular-nums'] },
  rowLabel: { flex: 1, paddingVertical: 10 },
});
