import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from "@react-native-vector-icons/ionicons";

import { RADIUS, useTheme } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { SchaltZeile } from '@/ui/Bedienelemente';
import { GlassSurface, useLiquidGlassActive } from '@/ui/GlassSurface';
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
        <Ionicons name="settings-sharp" size={22} color={colors.accentText} />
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
  const glas = useLiquidGlassActive();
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
      <Pressable style={[styles.hintergrund, { backgroundColor: colors.scrim }]} onPress={schliessenUndZuruecksetzen} accessibilityLabel={t('schedule.verwaltungSchliessen')} />
      <GlassSurface
        bordered
        fallbackBackground={colors.background}
        style={[styles.blatt, glas && styles.blattIos]}
      >
        {glas ? (
          <View
            style={[styles.grabberIos, { backgroundColor: colors.border }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : null}
        {aktion === null ? (
          <>
            <Text style={[styles.titel, { color: colors.text }]}>{t('schedule.verwaltungTitel')}</Text>

            <View>
              <SchaltZeile
                label={t('schedule.filterZeitachse')}
                value={loaded ? einstellungen.zeitachse : true}
                onValueChange={toggleZeitachse}
              />
              <SchaltZeile
                label={t('schedule.verwaltungSprungZuHeute')}
                value={loaded ? einstellungen.sprungZuHeute : true}
                onValueChange={toggleSprungZuHeute}
              />
              {/* Requirement „Farbwahl je Termin": Farbautomatik abschaltbar, ohne
                  bereits gesetzte Farben zu verlieren (`ansichtEinstellungen.ts`). */}
              <SchaltZeile
                label={t('schedule.verwaltungFarbautomatik')}
                value={loaded ? einstellungen.farbautomatik : true}
                onValueChange={toggleFarbautomatik}
              />
              {/* Requirement „Einblenden aller Veranstaltungen gewählter Module". */}
              <SchaltZeile
                label={t('schedule.verwaltungAlternativen')}
                value={einblendung.alternativen}
                onValueChange={toggleAlternativen}
              />
              {/* Requirement „Einblenden nicht gewählter Veranstaltungen". */}
              <SchaltZeile
                label={t('schedule.verwaltungAlleEinblenden')}
                value={einblendung.alle}
                onValueChange={toggleAlle}
              />
            </View>

            <View>
              <AktionsZeile
                label={t('schedule.pruefungen.titel')}
                onPress={() => {
                  schliessenUndZuruecksetzen();
                  router.push('/pruefungen');
                }}
              />
              <AktionsZeile
                label={t('schedule.export.titel')}
                onPress={() => {
                  schliessenUndZuruecksetzen();
                  router.push('/export');
                }}
              />
              <AktionsZeile zerstoerend label={t('schedule.planLeeren')} onPress={() => setAktion('leeren')} />
              <AktionsZeile
                zerstoerend
                label={t('schedule.planZuruecksetzen')}
                onPress={() => setAktion('zuruecksetzen')}
              />
            </View>

            <AppButton variant="secondary" label={t('schedule.verwaltungSchliessen')} onPress={schliessenUndZuruecksetzen} />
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
      <SchaltZeile
        label={t('schedule.planLeerenEigeneMitentfernen')}
        value={eigeneMitentfernen}
        onValueChange={setEigeneMitentfernen}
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

function AktionsZeile({ label, onPress, zerstoerend }: { label: string; onPress: () => void; zerstoerend?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.aktionsZeile, { borderBottomColor: colors.border }]}
    >
      <Text style={[styles.aktionsText, { color: zerstoerend ? colors.danger : colors.text }]}>{label}</Text>
      {zerstoerend ? null : <AppSymbol name="weiter" color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  zugang: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  hintergrund: { flex: 1 },
  blatt: { borderTopLeftRadius: RADIUS.flaeche, borderTopRightRadius: RADIUS.flaeche, padding: 20, gap: 12 },
  blattIos: { borderRadius: 28, marginHorizontal: 10, marginBottom: 12 },
  grabberIos: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 2 },
  titel: { fontSize: 17, fontWeight: '700' },
  aktionsZeile: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1 },
  aktionsText: { flex: 1, fontSize: 16 },
});
