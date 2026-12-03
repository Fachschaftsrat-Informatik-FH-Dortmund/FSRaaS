import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { AppButton } from '@/ui/primitives';
import { normalisiereKennung } from '../uebersicht';

// Requirements „Referenzraum-Eingabe" und „Referenzraum entfernen". Übernommen
// wird erst beim Absenden, damit halbe Kennungen keine „keine Daten"-Meldung
// auslösen. Der Wert wird nicht gespeichert: Der Standort wechselt.

export function ReferenzraumEingabe({
  referenz,
  onSetzen,
  onEntfernen,
}: {
  referenz: string | null;
  onSetzen: (roomId: string) => void;
  onEntfernen: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [eingabe, setEingabe] = useState('');
  const kennung = normalisiereKennung(eingabe);
  const absenden = () => {
    if (!kennung) return;
    setEingabe('');
    onSetzen(kennung);
  };

  if (referenz !== null) {
    return (
      <View style={styles.reihe}>
        <Text style={[styles.aktiv, { color: colors.text }]}>
          {t('raum.naehe.aktiv', { roomId: referenz })}
        </Text>
        <AppButton variant="secondary" label={t('raum.naehe.entfernen')} onPress={onEntfernen} />
      </View>
    );
  }

  return (
    <View style={styles.reihe}>
      <TextInput
        value={eingabe}
        onChangeText={setEingabe}
        onSubmitEditing={absenden}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        placeholder={t('raum.naehe.platzhalter')}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('raum.naehe.eingabeLabel')}
        style={[styles.eingabe, { color: colors.text, borderColor: colors.border }]}
      />
      <AppButton variant="secondary" label={t('raum.naehe.suchen')} disabled={!kennung} onPress={absenden} />
    </View>
  );
}

const styles = StyleSheet.create({
  reihe: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eingabe: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  aktiv: { flex: 1, fontSize: 15, fontWeight: '600' },
});
