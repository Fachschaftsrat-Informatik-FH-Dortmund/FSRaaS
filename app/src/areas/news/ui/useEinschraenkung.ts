import { useEffect, useMemo, useState } from 'react';

import { logError } from '@/errors/AppError';
import { ordnen, type AngepinnteMeldung } from '../angepinnt';
import type { Meldung } from '../api';
import {
  anzahlMerkmale,
  ausdruckSuchen,
  ausdruckUebersetzen,
  einfachSuchen,
  filtern,
  KEIN_FILTER,
  verteilerWerte,
  type Auswertung,
  type Filter,
} from '../suche';

// Zustand von Filter und Suche (flüchtig, nur für die laufende Sitzung) und
// seine Anwendung auf angepinnte und übrige Meldungen.

interface Ergebnis extends Auswertung {
  re: unknown;
  bestand: readonly Meldung[];
}

export function useEinschraenkung(meldungen: readonly Meldung[], pins: readonly AngepinnteMeldung[]) {
  const [filter, setFilter] = useState<Filter>(KEIN_FILTER);
  const [begriff, setBegriffRoh] = useState('');
  const [erweitert, setErweitertRoh] = useState(false);
  const [grossKlein, setGrossKlein] = useState(false);
  const [letzterGueltiger, setLetzterGueltiger] = useState('');
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [fehlgeschlagen, setFehlgeschlagen] = useState<unknown>(null);

  const geordnet = useMemo(() => ordnen(meldungen, pins), [meldungen, pins]);
  // Von einer zurückgezogenen Meldung ist nur der Titel sichtbar, also auch nur er durchsuchbar.
  const bestand = useMemo(
    () => [
      ...geordnet.angepinnt.map((p) => (p.zurueckgezogen ? { ...p.meldung, text: '' } : p.meldung)),
      ...geordnet.uebrige,
    ],
    [geordnet],
  );
  const gefiltert = useMemo(() => filtern(bestand, filter, new Date()), [bestand, filter]);

  const eingabe = useMemo(
    () => (erweitert && begriff !== '' ? ausdruckUebersetzen(begriff, grossKlein) : null),
    [erweitert, begriff, grossKlein],
  );
  // Bei fehlerhafter Eingabe gilt der letzte gültige Ausdruck weiter.
  if (eingabe?.art === 'gueltig' && letzterGueltiger !== begriff) setLetzterGueltiger(begriff);
  const wirksam = eingabe === null ? '' : eingabe.art === 'gueltig' ? begriff : letzterGueltiger;
  const re = useMemo(() => {
    if (wirksam === '') return null;
    const ausdruck = ausdruckUebersetzen(wirksam, grossKlein);
    return ausdruck.art === 'gueltig' ? ausdruck.re : null;
  }, [wirksam, grossKlein]);

  useEffect(() => {
    if (!re) return;
    const abbruch = new AbortController();
    ausdruckSuchen(gefiltert, re, { signal: abbruch.signal })
      .then((auswertung) => {
        if (!auswertung || abbruch.signal.aborted) return;
        setErgebnis({ ...auswertung, re, bestand: gefiltert });
        setFehlgeschlagen(null);
      })
      .catch((error) => {
        logError('news.suche', error);
        if (!abbruch.signal.aborted) setFehlgeschlagen(re);
      });
    return () => abbruch.abort();
  }, [re, gefiltert]);

  const sichtbar = useMemo(() => {
    if (!erweitert) return new Set(einfachSuchen(gefiltert, begriff).map((m) => m.id));
    // Bis zum ersten Ergebnis bleibt die Liste stehen; `laeuft` kennzeichnet das.
    const treffer = re ? ergebnis?.treffer : undefined;
    return new Set(gefiltert.filter((m) => !treffer || treffer.has(m.id)).map((m) => m.id));
  }, [erweitert, gefiltert, begriff, re, ergebnis]);

  const angepinnt = useMemo(
    () => geordnet.angepinnt.filter((p) => sichtbar.has(p.meldung.id)),
    [geordnet, sichtbar],
  );
  const uebrige = useMemo(() => geordnet.uebrige.filter((m) => sichtbar.has(m.id)), [geordnet, sichtbar]);

  const fehler = re !== null && fehlgeschlagen === re;
  const aktuell = ergebnis !== null && ergebnis.re === re && ergebnis.bestand === gefiltert;
  const laeuft = re !== null && !aktuell && !fehler;

  // Gewählte Werte bleiben angeboten, auch wenn sie aus dem Bestand verschwinden.
  const verteiler = useMemo(
    () => [...new Set([...verteilerWerte(bestand), ...filter.verteiler])],
    [bestand, filter.verteiler],
  );
  const merkmale = anzahlMerkmale(filter);
  const suchtAktiv = erweitert ? begriff !== '' : begriff.trim() !== '';

  /** Verwirft den Stand der erweiterten Suche, damit nichts Altes wieder auftaucht. */
  const verwerfen = () => {
    setLetzterGueltiger('');
    setErgebnis(null);
  };

  return {
    filter,
    setFilter,
    verteiler,
    merkmale,
    begriff,
    setBegriff: (neu: string) => {
      setBegriffRoh(neu);
      if (neu === '') verwerfen();
    },
    erweitert,
    setErweitert: (an: boolean) => {
      setErweitertRoh(an);
      verwerfen();
    },
    grossKlein,
    setGrossKlein,
    eingabefehler: eingabe && eingabe.art !== 'gueltig' ? eingabe : null,
    aktiv: merkmale > 0 || suchtAktiv,
    laeuft,
    // Gehört zu den angezeigten Treffern, auch solange ein neuer Ausdruck noch läuft.
    abgebrochen: re !== null && (ergebnis?.abgebrochen ?? false),
    fehlgeschlagen: fehler,
    angepinnt,
    uebrige,
    zuruecksetzen: () => {
      setFilter(KEIN_FILTER);
      setBegriffRoh('');
      setErweitertRoh(false);
      setGrossKlein(false);
      verwerfen();
    },
  };
}

export type Einschraenkung = ReturnType<typeof useEinschraenkung>;
