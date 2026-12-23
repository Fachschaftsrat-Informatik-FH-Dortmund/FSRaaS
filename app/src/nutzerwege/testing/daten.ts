// Erfundene Antworten des Backends für die durchgespielten Nutzerwege.

const standAlter = { abgerufenAm: new Date().toISOString(), alterSekunden: 60, quelleErreichbar: true };

const termin = (
  courseId: string, name: string, courseType: string, studentSet: string,
  weekday: string, timeBegin: string, timeEnd: string, roomId: string,
) => ({ courseId, name, courseType, studentSet, weekday, timeBegin, timeEnd, roomId, lecturerName: 'Muster', grade: '1' });

const gericht = (schluessel: string, bezeichnung: string, preisStudierende: number) => ({
  schluessel, bezeichnung, preisStudierende,
  kategorie: 'Menü', komponenten: [bezeichnung], preisMitarbeitende: 7, preisGaeste: 8,
  zusatzstoffe: [], allergene: [], co2Klasse: 'A', kennzeichnungen: ['Vegan'],
});

export const RAUM = { roomId: 'Z.0.01', groesse: 'gross', ekeyZugaenglich: true };

export const ANTWORTEN = {
  '/stammdaten': { mensen: [], raeume: [], links: [] },
  '/mensen': [
    { id: 'Mensa', name: 'Hauptmensa', quelleId: '341', standardAuswahl: true, reihenfolge: 10, speiseplanUrl: null },
    { id: 'Sued', name: 'Mensa Süd', quelleId: '342', standardAuswahl: false, reihenfolge: 20, speiseplanUrl: null },
  ],
  '/mensen/verzeichnisse': { kennzeichnungen: [], zusatzstoffe: [], allergene: [] },
  '/mensen/[^/]+/oeffnungszeiten': { tage: [], schliesstage: [], standAlter },
  '/mensen/[^/]+/speiseplan/[^/]+/bewertungen': [],
  '/mensen/[^/]+/speiseplan/[^/]+': {
    gerichte: [gericht('linseneintopf', 'Linseneintopf', 2.5)], standAlter, naechsteOeffnung: null,
  },
  '/bewertungen': [],
  '/meldungen': { meldungen: [], zurueckgezogen: [], naechsterCursor: null },
  '/raeume': [RAUM],
  '/raeume/laufwege': [],
  '/raeume/uebersicht': { raeume: [{ ...RAUM, zustand: 'frei', aktuellerTermin: null, naechsterTermin: null, besetztMeldungen: 0 }], standAlter },
  '/raeume/[^/]+/belegung': { termine: [], standAlter },
  '/raumplan/termine': { termine: [], standAlter },
  '/stundenplan/studiengaenge': {
    studiengaenge: [{ kurzname: 'BEISPIEL', name: 'Beispielstudiengang Informatik', fachsemester: ['1'] }], standAlter,
  },
  '/stundenplan/studiengaenge/[^/]+/termine': {
    termine: [
      termin('90001', 'Programmieren', 'V', 'A-H', 'Mon', '1015', '1145', 'Z.0.01'),
      termin('90001', 'Programmieren', 'P', 'A-D', 'Tue', '0830', '1000', 'Z.1.01'),
    ], standAlter,
  },
  '/stundenplan/pruefungsplan/stand': { geaendertAm: '2026-12-01T00:00:00+01:00' },
  '/stundenplan/pruefungsplan': {
    pruefungen: [], standAlter,
    vollstaendigkeit: { quelle: 'raumplan', vollstaendig: false, abdeckungAnteil: 0.5, abdeckungGemessenAm: '2026-12-01' },
  },
};
