import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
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
  const ios = Platform.OS === 'ios';
  const labelStyle = [styles.label, { color: ios ? colors.textMuted : colors.text }, ios && styles.labelIos];
  const rowStyle = [
    styles.row,
    ios ? [styles.rowIos, { backgroundColor: colors.surface }] : { borderColor: colors.border },
  ];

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
        <Text style={labelStyle}>{t('settings.appearanceLabel')}</Text>
        <SegmentedControl<AppearanceMode>
          label={t('settings.appearanceLabel')}
          value={mode}
          onChange={setMode}
          options={appearanceModes.map((m) => ({ value: m, label: t(`appearance.${m}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('settings.languageLabel')}</Text>
        <SegmentedControl<LanguagePreference>
          label={t('settings.languageLabel')}
          value={preference}
          onChange={setPreference}
          options={languagePreferences.map((p) => ({ value: p, label: t(`language.${p}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('settings.startViewLabel')}</Text>
        <View style={ios ? [styles.card, { backgroundColor: colors.surface }] : undefined}>
          <RadioList<StartView>
            label={t('settings.startViewLabel')}
            value={startView}
            onChange={changeStartView}
            options={startViewOptions.map((v) => ({ value: v, label: startViewLabel(v) }))}
          />
        </View>
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('settings.priceGroupLabel')}</Text>
        <SegmentedControl<PriceGroup>
          label={t('settings.priceGroupLabel')}
          value={group}
          onChange={setGroup}
          options={priceGroups.map((p) => ({ value: p, label: t(`priceGroup.${p}`) }))}
        />
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('nav.canteen')}</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('settings.canteenSelection')}
          onPress={() => router.push('/canteen/auswahl')}
          style={rowStyle}
        >
          <Text style={[styles.rowText, { color: colors.text }]}>{t('settings.canteenSelection')}</Text>
          <Text style={[styles.rowText, { color: colors.textMuted }]}>›</Text>
        </Pressable>
        <View style={rowStyle}>
          <Text style={[styles.rowText, styles.rowLabel, { color: colors.text }]}>
            {t('settings.favoriteDishNotification')}
          </Text>
          <Switch
            value={lieblingsHinweis}
            onValueChange={(ein) => void schalteLieblingsHinweis(ein)}
            accessibilityLabel={t('settings.favoriteDishNotification')}
          />
        </View>
        {hinweisGesperrt ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>
            {t('settings.favoriteDishNotificationBlocked')}
          </Text>
        ) : null}
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('settings.ticketLabel')}</Text>
        <View style={rowStyle}>
          <Text style={[styles.rowText, styles.rowLabel, { color: colors.text }]}>{t('settings.ticketBrightness')}</Text>
          <Switch
            value={ticketHell}
            onValueChange={setTicketHell}
            accessibilityLabel={t('settings.ticketBrightness')}
          />
        </View>
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('datenschutz.titel')}</Text>
        <Datenschutz />
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('settings.appLabel')}</Text>
        {/* Aus dem installierten Build, nie aus dem JavaScript-Paket. */}
        <Text style={[styles.rowText, { color: colors.text }]}>
          {t('settings.version', { version: Application.nativeApplicationVersion ?? t('settings.nichtVerfuegbar') })}
        </Text>
        <Text style={[styles.rowText, { color: colors.text }]}>
          {t('settings.build', { build: Application.nativeBuildVersion ?? t('settings.nichtVerfuegbar') })}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('bibliotheken.titel')}
          onPress={() => router.push('/more/bibliotheken')}
          style={rowStyle}
        >
          <Text style={[styles.rowText, { color: colors.text }]}>{t('bibliotheken.titel')}</Text>
          <Text style={[styles.rowText, { color: colors.textMuted }]}>›</Text>
        </Pressable>
      </View>

      <DatenLoeschen />
      <KontoLoeschen />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  labelIos: { paddingLeft: 4 },
  card: { borderRadius: 16, paddingHorizontal: 14, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  rowIos: { borderWidth: 0, borderRadius: 14, paddingHorizontal: 14 },
  rowText: { fontSize: 16 },
  rowLabel: { flex: 1, paddingVertical: 10 },
});
