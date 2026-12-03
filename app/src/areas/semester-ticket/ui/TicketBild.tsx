import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Image, PanResponder, StyleSheet, View,
  type GestureResponderEvent, type LayoutChangeEvent,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { TICKET_PAPIER } from '@/theme/tokens';
import type { Darstellung } from '../ausschnitt';
import { AppButton } from '@/ui/primitives';
import { AUSGANG, begrenzeVerschiebung, begrenzeZoom, doppeltipp, zoomSchritt, type Ansicht } from '../zoom';

// Requirement „Zoom- und verschiebbare Ticketanzeige" und Anzeige des
// Ausschnitts (Capability `semester-ticket`, design.md Entscheidungen 4 und 6).
//
// Das gespeicherte Bild ist immer die ganze Seite. Ein Ausschnitt entsteht
// durch einen Rahmen mit `overflow: hidden`, in dem das Bild so groß und so
// verschoben liegt, dass genau der Ausschnitt den Rahmen füllt. Zoom und
// Verschieben wirken als Transformation auf diesen Rahmen; die Grenzen kommen
// aus zoom.ts. Gesten über den PanResponder von React Native: Zwei Finger
// zoomen, ein Finger verschiebt, Doppeltipp schaltet zwischen 1 und 2,5.
// Dieselben Schritte gibt es als Schaltflächen, ohne Geste (Capability
// `ux-and-theming`). Die Ansicht setzt ein neuer `key` zurück.

const DOPPELTIPP_MS = 300;
const TIPP_RADIUS = 10;

function abstand(e: GestureResponderEvent): number | null {
  const [a, b] = e.nativeEvent.touches;
  if (!a || !b) return null;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

export function TicketBild({
  bildUri,
  breitePx,
  hoehePx,
  darstellung,
  beschreibung,
}: {
  bildUri: string;
  breitePx: number;
  hoehePx: number;
  darstellung: Darstellung;
  beschreibung: string;
}) {
  const { t } = useTranslation();
  const [bereich, setBereich] = useState({ breite: 0, hoehe: 0 });
  const [ansicht, onAnsicht] = useState<Ansicht>(AUSGANG);

  // Sichtbarer Teil in Anteilen der Seite.
  const teil =
    darstellung.modus === 'ausschnitt'
      ? darstellung
      : { x: 0, y: 0, breite: 1, hoehe: 1 };
  const verhaeltnis = (teil.breite * breitePx) / (teil.hoehe * hoehePx);

  // Rahmen so groß wie möglich innerhalb des Bereichs, Seitenverhältnis gewahrt.
  const rahmenB = Math.min(bereich.breite, bereich.hoehe * verhaeltnis);
  const rahmenH = verhaeltnis > 0 ? rahmenB / verhaeltnis : 0;
  const bildB = rahmenB / teil.breite;
  const bildH = rahmenH / teil.hoehe;
  const rahmen = { breite: rahmenB, hoehe: rahmenH };

  // Laufender Gestenzustand außerhalb des Renderzyklus.
  const geste = useRef({ start: ansicht, startAbstand: 0, letzterTipp: 0, bewegt: false });
  const aktuell = useRef({ ansicht, rahmen });
  useLayoutEffect(() => {
    aktuell.current = { ansicht, rahmen: { breite: rahmenB, hoehe: rahmenH } };
  }, [ansicht, rahmenB, rahmenH]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          geste.current.start = aktuell.current.ansicht;
          geste.current.startAbstand = abstand(e) ?? 0;
          geste.current.bewegt = false;
        },
        onPanResponderMove: (e, g) => {
          const { rahmen: r } = aktuell.current;
          const setzen = onAnsicht;
          const d = abstand(e);
          if (d !== null) {
            if (geste.current.startAbstand === 0) {
              // Zweiter Finger kam erst während der Geste hinzu.
              geste.current.startAbstand = d;
              geste.current.start = aktuell.current.ansicht;
              return;
            }
            geste.current.bewegt = true;
            const zoom = begrenzeZoom((geste.current.start.zoom * d) / geste.current.startAbstand);
            setzen(begrenzeVerschiebung({ ...geste.current.start, zoom }, r));
            return;
          }
          if (Math.hypot(g.dx, g.dy) > TIPP_RADIUS) geste.current.bewegt = true;
          const s = geste.current.start;
          if (s.zoom > 1) setzen(begrenzeVerschiebung({ zoom: s.zoom, x: s.x + g.dx, y: s.y + g.dy }, r));
        },
        onPanResponderRelease: (e) => {
          if (geste.current.bewegt) return;
          const jetzt = Date.now();
          if (jetzt - geste.current.letzterTipp < DOPPELTIPP_MS) {
            geste.current.letzterTipp = 0;
            const { rahmen: r, ansicht: a } = aktuell.current;
            const setzen = onAnsicht;
            const tipp = { x: e.nativeEvent.locationX - r.breite / 2, y: e.nativeEvent.locationY - r.hoehe / 2 };
            setzen(doppeltipp(a, tipp, r));
          } else {
            geste.current.letzterTipp = jetzt;
          }
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );

  return (
    <View style={styles.huelle}>
      <View
        testID="ticket-bereich"
        style={styles.bereich}
        onLayout={(e: LayoutChangeEvent) =>
          setBereich({ breite: e.nativeEvent.layout.width, hoehe: e.nativeEvent.layout.height })
        }
      >
        <View
          testID="ticket-rahmen"
          accessible
          accessibilityRole="image"
          accessibilityLabel={beschreibung}
          style={[
            styles.rahmen,
            {
              width: rahmenB,
              height: rahmenH,
              transform: [{ translateX: ansicht.x }, { translateY: ansicht.y }, { scale: ansicht.zoom }],
            },
          ]}
          {...responder.panHandlers}
        >
          <Image
            testID="ticket-bild"
            source={{ uri: bildUri }}
            resizeMode="stretch"
            style={{
              position: 'absolute',
              width: bildB,
              height: bildH,
              left: -teil.x * bildB,
              top: -teil.y * bildH,
            }}
          />
        </View>
      </View>

      <View style={styles.zoomLeiste}>
        <AppButton
          label={t('ticket.verkleinern')}
          variant="secondary"
          onPress={() => onAnsicht((a) => zoomSchritt(a, 'raus', rahmen))}
        />
        <AppButton label={t('ticket.zoomZuruecksetzen')} variant="secondary" onPress={() => onAnsicht(AUSGANG)} />
        <AppButton
          label={t('ticket.vergroessern')}
          variant="secondary"
          onPress={() => onAnsicht((a) => zoomSchritt(a, 'rein', rahmen))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  huelle: { flex: 1, gap: 10 },
  zoomLeiste: { flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  bereich: {
    flex: 1,
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rahmen: { overflow: 'hidden', backgroundColor: TICKET_PAPIER },
});
