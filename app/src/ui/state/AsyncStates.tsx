import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppError } from '@/errors/AppError';
import { useOnlineStatus } from '@/state/useOnlineStatus';
import { useTheme } from '@/theme';
import { SymbolText } from '@/ui/AppSymbol';
import { GlassSurface, useLiquidGlassActive } from '@/ui/GlassSurface';
import { AppButton, MessageView } from '@/ui/primitives';
import { describeAge, quelleVeraltet, shouldShowAge } from './dataAge';

// EINZIGE Grundstruktur für Lade-, Leer-, Fehler- und Offline-Zustand
// (ARCH-F-130, ARCH-N-020, UX-F-100). Jede datenabhängige Ansicht rendert ihre
// Inhalte durch diese Komponente, statt eigene Zustandsansichten zu bauen.
//
//   <AsyncStates query={q} isEmpty={(d) => d.items.length === 0}
//                emptyNextStep={t('mensa.leerHinweis')}>
//     {(data) => <Liste data={data} />}
//   </AsyncStates>

/** Minimaler Ausschnitt aus TanStack Querys UseQueryResult, den wir hier brauchen. */
export interface QueryLike<T> {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isStale: boolean;
  error: unknown;
  dataUpdatedAt: number;
  refetch: () => unknown;
}

export interface AsyncStatesProps<T> {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
  /** Prüft, ob die geladenen Daten fachlich leer sind. */
  isEmpty?: (data: T) => boolean;
  /**
   * Nächster sinnvoller Schritt zur Behebung des Leerzustands — Pflicht, weil
   * ein Leerzustand ohne Handlungsweg unzulässig ist (UX-F-110).
   */
  emptyNextStep: string;
  emptyTitle?: string;
  /**
   * Sichtbarer Bedienweg zum genannten nächsten Schritt (UX-F-110: „mit
   * Handlungsweg"), z. B. ein Knopf zur fehlenden Einrichtung. Optional, weil
   * der nächste Schritt manchmal bereits am selben Bildschirm bedienbar ist
   * (z. B. ein Filter-Schalter direkt darüber) und keinen eigenen Knopf braucht.
   */
  emptyAction?: ReactNode;
  /**
   * Von der Quelle selbst gemeldeter Stand der angezeigten Daten, sofern die
   * Datenart einen führt. Ist er älter als sein Höchstalter, zeigt die
   * Grundstruktur den Altershinweis **auch bei bestehender Netzverbindung**
   * (Capability `data-and-storage`, Requirement „Altershinweis bei veralteten
   * Daten der Mensa-Schnittstelle"). Der Offline-Fall (DATA-F-090) bleibt
   * unverändert und hat Vorrang, weil er die umfassendere Aussage trägt.
   */
  quelleStand?: {
    zeitpunkt: string | null | undefined;
    maxAlterMs: number;
    /**
     * i18n-Schlüssel des Hinweistexts. Ohne Angabe der bisherige Text zur
     * Mensa-Schnittstelle; der Raum-Bereich nennt seinen Raumplan-Stand.
     */
    hinweis?: string;
  };
}

export function AsyncStates<T>({
  query,
  children,
  isEmpty,
  emptyNextStep,
  emptyTitle,
  emptyAction,
  quelleStand,
}: AsyncStatesProps<T>) {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  const hasData = query.data !== undefined;

  // 1. Laden — nur wenn noch nichts angezeigt werden kann.
  if (query.isPending && !hasData) {
    return <MessageView busy title={t('states.loading')} />;
  }

  // 2. Fehler ohne verwendbaren Zwischenspeicher.
  if (query.isError && !hasData) {
    const err = AppError.from(query.error);
    const offline = !online || err.kind === 'offline';
    return (
      <MessageView
        symbol={offline ? 'offline' : 'warnung'}
        title={offline ? t('states.offlineTitle') : t('states.errorTitle')}
        body={offline ? t('states.offlineBody') : t(err.message)}
        action={
          err.retryable ? (
            <AppButton label={t('common.retry')} onPress={() => query.refetch()} />
          ) : undefined
        }
      />
    );
  }

  // Übergangszustand: weder Fehler noch als „lädt" markiert, aber noch keine
  // Daten — als Ladezustand behandeln, statt isEmpty auf undefined aufzurufen.
  if (!hasData) {
    return <MessageView busy title={t('states.loading')} />;
  }

  const data = query.data as T;

  // Altershinweis: bei veraltetem Offline-Stand (DATA-F-090) und, unabhängig
  // davon, wenn die Quelle selbst einen überalterten Stand meldet (Requirements
  // „Altershinweis bei veralteten Daten der Mensa-Schnittstelle" und „Alter
  // eines veralteten Raumplan-Stands anzeigen"). Der Offline-Hinweis geht vor:
  // er nennt zugleich den Grund, aus dem gerade nicht nachgeladen werden kann.
  // Er gilt auch für den Leerzustand: „Gerade läuft nichts" aus einem Wochen
  // alten Stand wäre ohne ihn nicht von der Wahrheit zu unterscheiden.
  const showAge = shouldShowAge({ isOffline: !online, isStale: query.isStale, hasData });
  const quelleAlt =
    !showAge &&
    quelleVeraltet({
      quelleStand: quelleStand?.zeitpunkt,
      maxAlterMs: quelleStand?.maxAlterMs ?? 0,
    });
  const altersHinweis = showAge ? (
    <DataAgeBanner updatedAt={query.dataUpdatedAt} grund="offline" />
  ) : quelleAlt ? (
    <DataAgeBanner updatedAt={Date.parse(quelleStand!.zeitpunkt!)} grund="quelle" hinweis={quelleStand!.hinweis} />
  ) : null;

  // 3. Leer — mit Handlungsweg (UX-F-110).
  if (isEmpty?.(data)) {
    const leer = (
      <MessageView
        title={emptyTitle ?? t('states.emptyTitle')}
        body={emptyNextStep}
        action={emptyAction}
      />
    );
    if (!altersHinweis) return leer;
    return (
      <View style={styles.fill}>
        {altersHinweis}
        {leer}
      </View>
    );
  }

  // 4. Daten.
  return (
    <View style={styles.fill}>
      {altersHinweis}
      {children(data)}
    </View>
  );
}

function DataAgeBanner({
  updatedAt,
  grund,
  hinweis,
}: {
  updatedAt: number;
  /** `offline` = kein Netzzugriff, `quelle` = die Quelle meldet einen alten Stand. */
  grund: 'offline' | 'quelle';
  hinweis?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const glass = useLiquidGlassActive();
  const age = describeAge(updatedAt);
  return (
    <GlassSurface
      fallbackBackground={colors.banner}
      style={[styles.ageBanner, glass && styles.ageBannerIos]}
      accessibilityRole="text"
    >
      <SymbolText symbol={grund === 'offline' ? 'offline' : 'uhrzeit'} color={glass ? colors.text : colors.onBanner}>
        {grund === 'offline' ? t('dataAge.offlineHint') : t(hinweis ?? 'dataAge.quelleHinweis')} ·{' '}
        {t('dataAge.prefix')} {t(age.key, { count: age.count })}
      </SymbolText>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ageBanner: { paddingVertical: 6, paddingHorizontal: 12 },
  ageBannerIos: { borderRadius: 14, marginHorizontal: 16, marginBottom: 8 },
});
