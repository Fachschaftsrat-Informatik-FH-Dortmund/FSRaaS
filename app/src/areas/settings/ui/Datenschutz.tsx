import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useConsent } from '@/consent/ConsentProvider';
import { readConsent, type ConsentRecord } from '@/consent/consentStore';
import { privacyPolicy } from '@/consent/privacyPolicy';
import { logError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton } from '@/ui/primitives';

// Requirement „Datenschutzerklärung und Einwilligungsstatus anzeigen".
export function Datenschutz() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { status } = useConsent();
  const [eintrag, setEintrag] = useState<ConsentRecord | null>(null);
  const [oeffnenFehlt, setOeffnenFehlt] = useState(false);

  useEffect(() => {
    readConsent().then(setEintrag).catch((error) => logError('settings.consent', error));
  }, [status]);

  const oeffnen = () => {
    setOeffnenFehlt(false);
    Linking.openURL(privacyPolicy.url).catch((error) => {
      logError('settings.openPolicy', error);
      setOeffnenFehlt(true);
    });
  };

  return (
    <View style={styles.block}>
      <Text style={[styles.text, { color: colors.text }]}>
        {eintrag?.decision === 'accepted'
          ? t('datenschutz.erteilt', {
              zeitpunkt: new Date(eintrag.decidedAt).toLocaleString(i18n.language),
              fassung: eintrag.version,
            })
          : t('datenschutz.keine')}
      </Text>
      {status === 'outdated' ? (
        <Text style={[styles.text, { color: colors.textMuted }]}>
          {t('datenschutz.veraltet', { fassung: privacyPolicy.version })}
        </Text>
      ) : null}
      <AppButton
        label={t('consent.openPolicy')}
        variant="secondary"
        accessibilityRole="link"
        onPress={oeffnen}
      />
      {oeffnenFehlt ? (
        <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors.danger }]}>
          {t('datenschutz.oeffnenFehler')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  text: { fontSize: 15 },
});
