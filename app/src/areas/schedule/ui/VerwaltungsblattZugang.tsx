import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from "@react-native-vector-icons/ionicons";

import { useTheme } from '@/theme';
import { GlassSurface } from '@/ui/GlassSurface';
import { AppButton } from '@/ui/primitives';
import { useAnsichtEinstellungen } from '../ansichtEinstellungen';
import { useEinblendungsStand } from '../einblendungsStand';
import { useEinrichtung } from '../einrichtung';
import { useScheduleEntries } from '../planStore';

// Requirement „Ansichts- und Verwaltungsblatt in der Kopfzeile": ein einziges
// Kopfzeilen-Element bündelt die Ansichtsschalter und die beiden
// Löschaktionen. Ersetzt den Schalterkasten unter dem Plan (Requirement,
// entfällt: Schalterkasten unter dem Plan). Der Zugang zur Einrichtung ist
// bewusst nicht Teil dieses Blatts — er ist ein eigener, dauerhaft
// sichtbarer Bedienweg (`EinrichtungHeaderZugang`, Requirement „Dauerhafter
// Zugang zur Einrichtung"), der als eigenes Kopfzeilen-Symbol daneben steht.
export function VerwaltungsblattZugang() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [offen, setOffen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('schedule.verwaltungZugang')}
        onPress={() => setOffen(true)}
        style={styles.zugang}
        hitSlop={8}
      >
        <Ionicons name="settings-outline" size={22} color={colors.accent} />
      </Pressable>
      <VerwaltungsBlatt sichtbar={offen} onSchliessen={() => setOffen(false)} />
    </>
  );
}

type Loeschaktion = 'leeren' | 'zuruecksetzen' | null;

function VerwaltungsBlatt({ sichtbar, onSchliessen }: { sichtbar: boolean; onSchliessen: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const {
    einstellungen,
    loaded,
    toggleZeitachse,
    toggleSprungZuHeute,
    toggleFarbautomatik,
  } = useAnsichtEinstellungen();
  // Requirement „Einblendung nur für die laufende Sitzung": beide
  // Einblendungsschalter kommen aus dem nicht gespeicherten Sitzungsstand.
  const { stand: einblendung, toggleAlternativen, toggleAlle } = useEinblendungsStand();
  const { clear: planLeeren } = useScheduleEntries();
  const { clear: einrichtungZuruecksetzen } = useEinrichtung();
  const [aktion, setAktion] = useState<Loeschaktion>(null);

  function schliessenUndZuruecksetzen() {
    setAktion(null);
    onSchliessen();
  }

  return (
    <Modal
      visible={sichtbar}
      animationType="slide"
      transparent
      onRequestClose={schliessenUndZuruecksetzen}
    >
      <Pressable style={styles.hintergrund} onPress={schliessenUndZuruecksetzen} accessibilityLabel={t('schedule.verwaltungSchliessen')} />
      <GlassSurface
        bordered
        fallbackBackground={colors.background}
        style={[styles.blatt, Platform.OS === 'ios' && styles.blattIos]}
      >
        {Platform.OS === 'ios' ? (
          <View
            style={[styles.grabber, { backgroundColor: colors.border }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : null}
        {aktion === null ? (
          <>
            <Text style={[styles.titel, { color: colors.text }]}>{t('schedule.verwaltungTitel')}</Text>

            <SchalterZeile
              label={t('schedule.filterZeitachse')}
              wert={loaded ? einstellungen.zeitachse : true}
              onChange={toggleZeitachse}
            />
            <SchalterZeile
              label={t('schedule.verwaltungSprungZuHeute')}
              wert={loaded ? einstellungen.sprungZuHeute : true}
              onChange={toggleSprungZuHeute}
            />
            {/* Requirement „Farbwahl je Termin": Farbautomatik abschaltbar, ohne
                bereits gesetzte Farben zu verlieren (`ansichtEinstellungen.ts`). */}
            <SchalterZeile
              label={t('schedule.verwaltungFarbautomatik')}
              wert={loaded ? einstellungen.farbautomatik : true}
              onChange={toggleFarbautomatik}
            />
            {/* Requirement „Einblenden aller Veranstaltungen gewählter Module". */}
            <SchalterZeile
              label={t('schedule.verwaltungAlternativen')}
              wert={einblendung.alternativen}
              onChange={toggleAlternativen}
            />
            {/* Requirement „Einblenden nicht gewählter Veranstaltungen". */}
            <SchalterZeile
              label={t('schedule.verwaltungAlleEinblenden')}
              wert={einblendung.alle}
              onChange={toggleAlle}
            />

            <AppButton
              variant="secondary"
              label={t('schedule.pruefungen.titel')}
              onPress={() => {
                schliessenUndZuruecksetzen();
                router.push('/pruefungen');
              }}
            />
            <AppButton
              variant="secondary"
              label={t('schedule.export.titel')}
              onPress={() => {
                schliessenUndZuruecksetzen();
                router.push('/export');
              }}
            />
            <AppButton variant="secondary" label={t('schedule.planLeeren')} onPress={() => setAktion('leeren')} />
            <AppButton
              variant="secondary"
              label={t('schedule.planZuruecksetzen')}
              onPress={() => setAktion('zuruecksetzen')}
            />

            <AppButton label={t('schedule.verwaltungSchliessen')} onPress={schliessenUndZuruecksetzen} />
          </>
        ) : (
          <LoeschBestaetigung
            aktion={aktion}
            onAbbrechen={() => setAktion(null)}
            onBestaetigt={(eigeneMitentfernen) => {
              if (aktion === 'leeren') {
                planLeeren(eigeneMitentfernen);
              } else {
                planLeeren(eigeneMitentfernen);
                einrichtungZuruecksetzen();
              }
              schliessenUndZuruecksetzen();
            }}
          />
        )}
      </GlassSurface>
    </Modal>
  );
}

/**
 * Requirements „Nutzeraktion „Stundenplan leeren"" und „Nutzeraktion
 * „Stundenplan zurücksetzen"": beide fragen vor der Ausführung, ob die selbst
 * angelegten Termine mitentfernt werden sollen — vorbelegt auf „nein".
 */
function LoeschBestaetigung({
  aktion,
  onAbbrechen,
  onBestaetigt,
}: {
  aktion: 'leeren' | 'zuruecksetzen';
  onAbbrechen: () => void;
  onBestaetigt: (eigeneMitentfernen: boolean) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [eigeneMitentfernen, setEigeneMitentfernen] = useState(false);

  const istLeeren = aktion === 'leeren';

  return (
    <>
      <Text style={[styles.titel, { color: colors.text }]}>
        {istLeeren ? t('schedule.planLeeren') : t('schedule.planZuruecksetzen')}
      </Text>
      <Text style={{ color: colors.textMuted }}>
        {istLeeren ? t('schedule.planLeerenFrage') : t('schedule.planZuruecksetzenFrage')}
      </Text>
      <SchalterZeile
        label={t('schedule.planLeerenEigeneMitentfernen')}
        wert={eigeneMitentfernen}
        onChange={() => setEigeneMitentfernen((v) => !v)}
      />
      <AppButton
        variant="destructive"
        label={istLeeren ? t('schedule.planLeerenBestaetigen') : t('schedule.planZuruecksetzenBestaetigen')}
        onPress={() => onBestaetigt(eigeneMitentfernen)}
      />
      <AppButton variant="secondary" label={t('schedule.abbrechen')} onPress={onAbbrechen} />
    </>
  );
}

function SchalterZeile({ label, wert, onChange }: { label: string; wert: boolean; onChange: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.schalterZeile}>
      <Text style={[styles.schalterText, { color: colors.text }]}>{label}</Text>
      <Switch accessibilityLabel={label} value={wert} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  zugang: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  hintergrund: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  blatt: { borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20, gap: 12 },
  blattIos: { borderRadius: 28, marginHorizontal: 10, marginBottom: 12 },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 2 },
  titel: { fontSize: 17, fontWeight: '700' },
  schalterZeile: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  schalterText: { flex: 1 },
});
