import { useRef } from 'react';
import {
  AccessibilityInfo, Modal, Platform, StyleSheet, Text, View, findNodeHandle,
} from 'react-native';

import { RADIUS, useTheme } from '@/theme';
import { GlassSurface, useLiquidGlassActive } from './GlassSurface';
import { AppButton } from './primitives';
import { useReducedMotion } from './reducedMotion';

// Requirement „Bestätigungsdialoge als Pop-up" (Capability `ux-and-theming`):
// Jede Rückfrage, die vor einer Aktion eine Entscheidung verlangt, erscheint
// über der Ansicht — nie als Abschnitt im Seiteninhalt. Gestaltung und
// Begründung: openspec/changes/archive/2026-12-22-bestaetigung-als-popup/design.md.
//
// Die Primitive enthält keine eigene Zeichenkette; Frage und Beschriftungen
// übergibt die aufrufende Ansicht aus ihren i18n-Schlüsseln.

export type ConfirmDialogAction = {
  label: string;
  onPress: () => void;
  /** Wie {@link AppButton}; eine zerstörende Aktion ist `destructive`, nie `primary`. */
  variant?: 'primary' | 'secondary' | 'destructive';
};

export function ConfirmDialog({
  visible,
  title,
  message,
  actions,
  onDismiss,
}: {
  visible: boolean;
  title?: string;
  message: string;
  /** In der angezeigten Reihenfolge, untereinander. */
  actions: ConfirmDialogAction[];
  /**
   * Schließen ohne Antwort (Zurück-Taste, Escape). Die Ansicht behandelt es als
   * Abbruch. Ein Tipp auf den Hintergrund schließt bewusst nicht (design.md,
   * Entscheidung 3).
   */
  onDismiss: () => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const glas = useLiquidGlassActive();
  const kopfRef = useRef<Text>(null);

  // Vorlesefokus auf die Frage (bzw. den Titel), sobald der Dialog steht
  // (design.md, Entscheidung 5). Im Web führt `Modal` den Fokus selbst.
  function fokusSetzen() {
    if (Platform.OS === 'web') return;
    const tag = kopfRef.current ? findNodeHandle(kopfRef.current) : null;
    if (tag !== null) AccessibilityInfo.setAccessibilityFocus(tag);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={onDismiss}
      onShow={fokusSetzen}
      statusBarTranslucent
    >
      {/*
        Der Hintergrund fängt Berührungen ab, damit der auslösende Bedienweg
        während der Rückfrage nicht erneut auslösbar ist; er ist für den
        Vorleser ausgeblendet.
      */}
      <View
        testID="confirm-dialog-backdrop"
        style={[styles.hintergrund, { backgroundColor: colors.scrim }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        onStartShouldSetResponder={() => true}
      />
      <View style={styles.mitte} pointerEvents="box-none">
        <GlassSurface
          testID="confirm-dialog"
          bordered
          accessibilityViewIsModal
          style={[styles.karte, glas && styles.karteIos]}
        >
          {title ? (
            <Text ref={kopfRef} accessibilityRole="header" style={[styles.titel, { color: colors.text }]}>
              {title}
            </Text>
          ) : null}
          <Text
            ref={title ? undefined : kopfRef}
            accessibilityRole={title ? undefined : 'header'}
            style={[title ? styles.frage : styles.titel, { color: colors.text }]}
          >
            {message}
          </Text>
          <View style={styles.aktionen}>
            {actions.map((aktion) => (
              <AppButton
                key={aktion.label}
                label={aktion.label}
                variant={aktion.variant ?? 'secondary'}
                onPress={aktion.onPress}
              />
            ))}
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  hintergrund: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  mitte: { flex: 1, justifyContent: 'center', padding: 24 },
  karte: {
    borderRadius: RADIUS.flaeche,
    padding: 20,
    gap: 12,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  karteIos: { borderRadius: 28 },
  titel: { fontSize: 18, fontWeight: '700' },
  frage: { fontSize: 16 },
  aktionen: { gap: 10, marginTop: 4 },
});
