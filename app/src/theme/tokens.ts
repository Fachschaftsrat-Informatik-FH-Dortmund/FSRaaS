// Farbsystem der App. #FF6600 ist die Akzentfarbe (UX-F-010), nicht die
// Flächenfarbe jeder Ansicht. Hell- und Dunkelpalette teilen dieselben
// Rollennamen, damit Komponenten nur Rollen referenzieren, nie feste Hex-Werte.

export type Scheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  /** Schrift und Symbole auf Akzentfläche. Dunkel, weil Weiß auf #FF6600 nur 2,9:1 erreicht. */
  onAccent: string;
  /** Akzentfarbe als Schrift oder Symbol auf dem Grund; hell abgedunkelt für 4,5:1. */
  accentText: string;
  danger: string;
  banner: string;
  onBanner: string;
  /** Abdunklung hinter einem Pop-up (Requirement „Bestätigungsdialoge als Pop-up"). */
  scrim: string;
}

const ACCENT = '#FF6600';

export const lightColors: ThemeColors = {
  background: '#FFFFFF',
  surface: '#F1F1EF',
  text: '#161616',
  textMuted: '#5E5E5A',
  border: '#C9C9C5',
  accent: ACCENT,
  onAccent: '#161616',
  accentText: '#B84300',
  danger: '#B3261E',
  banner: '#3A3A3C',
  onBanner: '#FFFFFF',
  scrim: 'rgba(0,0,0,0.4)',
};

export const darkColors: ThemeColors = {
  background: '#000000',
  surface: '#1B1B1A',
  text: '#F3F3F0',
  textMuted: '#A3A39E',
  border: '#3A3A38',
  accent: ACCENT,
  onAccent: '#161616',
  accentText: ACCENT,
  danger: '#F2B8B5',
  banner: '#48484A',
  onBanner: '#FFFFFF',
  scrim: 'rgba(0,0,0,0.6)',
};

/**
 * Requirement „Kantige Flächen ohne Schmuck" (Capability `ux-and-theming`).
 * Flächen haben gerade Ecken; Bedienelemente sind um 2 dp gebrochen, damit die
 * Kante auf dem Display nicht ausfranst. Andere Radien nur, wo die Form selbst
 * etwas bedeutet (Auswahlpunkt) oder iOS sie für Liquid Glass vorgibt.
 */
export const RADIUS = { flaeche: 0, bedienelement: 2 } as const;

export function colorsFor(scheme: Scheme): ThemeColors {
  return scheme === 'dark' ? darkColors : lightColors;
}

/**
 * Capability `semester-ticket`: Untergrund des angezeigten Tickets. Bewusst
 * theme-unabhängig weiß wie Papier — ein Aztec- oder QR-Code auf dunklem Grund
 * scannen Kontrollgeräte schlecht, und transparente Bereiche einer PNG-Datei
 * erschienen im Dunkelmodus sonst schwarz.
 */
export const TICKET_PAPIER = '#FFFFFF';

/**
 * SCHED-F-660: feste Farbpalette für die selbsttätige Veranstaltungsfarbvergabe
 * im Stundenplan (`areas/schedule/farbe.ts`). Ein Satz kräftiger, voneinander
 * unterscheidbarer Farbtöne, der in hellem wie dunklem Erscheinungsbild als
 * Terminfläche trägt — die Textfarbe wird je Verwendung aus der Helligkeit des
 * gewählten Farbtons abgeleitet (UX-F-040), nicht aus dem Schema selbst, daher
 * genügt eine einzige Palette für beide Schemata.
 */
/**
 * Requirement „Farbwahl je Termin": Platzhalterfarbe für neu angelegte
 * Termine, solange die Farbautomatik abgeschaltet ist (`ansichtEinstellungen.ts`).
 * Theme-unabhängiger fester Wert wie die übrige Palette. Die endgültige
 * Gestalt — neutrale Fläche oder Umriss — ist eine Gestaltungsfrage
 * (design.md, offene Frage, Prüfprotokoll Aufgabe 9.2); dieser Wert ist ein
 * begründeter Zwischenstand, kein Abschluss der Frage.
 */
export const SCHEDULE_NEUTRAL = '#9E9E9E';

export const SCHEDULE_PALETTE: readonly string[] = [
  '#1E88E5', // Blau
  '#43A047', // Grün
  '#8E24AA', // Violett
  '#FB8C00', // Orange
  '#00897B', // Petrol
  '#D81B60', // Magenta
  '#6D4C41', // Braun
  '#3949AB', // Indigo
  '#7CB342', // Hellgrün
  '#F4511E', // Ziegelrot
  '#00ACC1', // Türkis
  '#5E35B1', // Lila
];
