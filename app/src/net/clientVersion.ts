// Requirement „Protokollierung der Client-Version" (Capability
// `backend-and-api`): Aufrufe ans eigene Backend nennen Plattform,
// Anzeigeversion und Build. Nur dorthin — `fetchWithTimeout` bleibt ohne Kopf,
// weil darüber auch Fremddienste laufen.

import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const CLIENT_VERSION_KOPF = 'X-Client-Version';

/** z. B. `android/2.0.0+17`; im Web `web/<Version der Expo-Konfiguration>`. */
export function clientVersion(): string {
  if (Platform.OS === 'web') return `web/${Constants.expoConfig?.version ?? 'unbekannt'}`;
  const version = Application.nativeApplicationVersion;
  const build = Application.nativeBuildVersion;
  if (!version) return `${Platform.OS}/unbekannt`;
  return `${Platform.OS}/${version}${build ? `+${build}` : ''}`;
}
