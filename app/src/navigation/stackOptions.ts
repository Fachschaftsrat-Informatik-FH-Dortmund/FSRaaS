import { Platform } from 'react-native';

import type { ThemeColors } from '@/theme/tokens';

/**
 * Gemeinsame Stack-Optionen für verschachtelte Navigationsstapel:
 * Unter iOS bleibt die Kopfzeile ohne starren Hintergrund, damit iOS 26+ seine
 * native Liquid-Glass-Navigationsleiste mit Akzentfarbe `#FF6600` zeichnet.
 * Android und Web behalten den flachen Hintergrund aus dem Farbsystem.
 */
export function nativeStackScreenOptions({
  colors,
  reducedMotion,
}: {
  colors: ThemeColors;
  reducedMotion: boolean;
}) {
  const animation: 'none' | 'default' = reducedMotion ? 'none' : 'default'; // UX-N-030
  if (Platform.OS === 'ios') {
    return {
      animation,
      headerShadowVisible: false,
      headerTintColor: colors.accent,
      headerTitleStyle: { color: colors.text },
      contentStyle: { backgroundColor: colors.background },
    };
  }
  return {
    animation,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    contentStyle: { backgroundColor: colors.background },
  };
}

/**
 * Unterseiten zur Auswahl, Filterung oder Einstellung erscheinen unter iOS als
 * natives `formSheet` mit Anfasser (Grabber); Android/Web bleiben im Stack.
 */
export const iosSheetOptions =
  Platform.OS === 'ios'
    ? {
        presentation: 'formSheet' as const,
        sheetGrabberVisible: true,
        sheetCornerRadius: 28,
      }
    : {};
