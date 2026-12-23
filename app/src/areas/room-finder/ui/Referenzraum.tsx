import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { Eingabefeld } from '@/ui/Bedienelemente';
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
      <Eingabefeld
        value={eingabe}
        onChangeText={setEingabe}
        onSubmitEditing={absenden}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        placeholder={t('raum.naehe.platzhalter')}
        accessibilityLabel={t('raum.naehe.eingabeLabel')}
        style={styles.eingabe}
      />
      <AppButton variant="secondary" label={t('raum.naehe.suchen')} disabled={!kennung} onPress={absenden} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Auf schmalen Geräten bricht der Knopf unter das Feld um.
  reihe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  eingabe: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
  aktiv: { flex: 1, fontSize: 15, fontWeight: '600' },
});
