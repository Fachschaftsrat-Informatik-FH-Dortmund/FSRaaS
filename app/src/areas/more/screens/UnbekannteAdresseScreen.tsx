import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';

// Requirement „Hinweis bei unbekannter Adresse" (Capability `app-shell`):
// ersetzt die englische Standardseite des Routers.
export function UnbekannteAdresseScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen ohneKopfzeile>
      <MessageView
        symbol="links"
        title={t('unbekannteAdresse.titel')}
        body={t('unbekannteAdresse.text')}
        action={<AppButton label={t('unbekannteAdresse.zurApp')} onPress={() => router.replace('/')} />}
      />
    </Screen>
  );
}
