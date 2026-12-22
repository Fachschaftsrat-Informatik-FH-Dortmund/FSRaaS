## Context

Der Vertrag beschreibt Bewertungen seit der ersten Fassung, umgesetzt ist nichts.
Die Offline-Warteschlange aus dem Change `besetzt-meldungen` ist für weitere
Schreibpfade vorbereitet. `sortierung.ts` hat eine Anschlussstelle für
Bewertungen, die bisher immer `undefined` liefert.

## Goals / Non-Goals

**Goals:** Bewerten, Ändern, Zurücknehmen, Anzeigen und Sortieren von Ende zu Ende,
auch offline; Ablösung des Sterns.

**Non-Goals:** Freitext, Melden, Moderation, Fotos, Bewertung je Mensa,
Kontolöschung, Markierung massenhafter Bewertungen.

## Decisions

### Abruf je Speiseplan-Tag

`GET /mensen/{mensaId}/speiseplan/{datum}/bewertungen` liefert die Übersichten aller
bewerteten Gerichte des Tages. Eine Abfrage je Gericht ergäbe dutzende Aufrufe, alle
Schlüssel in der Adresse sprengten deren Länge. In den Speiseplan selbst gehören sie
nicht: Fällt die Datenbank aus, soll der Speiseplan weiter erscheinen.

### Eine Kennung für alles

Die Kennung einer Bewertung ist der Idempotenz-Schlüssel, den die App erzeugt. Damit
kann sie eine Bewertung ändern oder zurücknehmen, deren Übertragung noch aussteht.
Die Warteschlange hält die Reihenfolge.

### Kalendertag

Maßgeblich ist der Auslösezeitpunkt auf dem Gerät als Kalendertag in Europe/Berlin.
Ein Zeitpunkt in der Zukunft gilt als Eingangszeitpunkt. Älter als acht Tage wird
abgelehnt: Die Warteschlange verwirft Einträge nach sieben Tagen. Ein eindeutiger
Index über Konto, Gericht und Tag schließt das Rennen zweier Geräte aus.

### Zurücknehmen gilt für das Gericht

Beim Zurücknehmen entfernt das Backend die Bewertung und alle früheren desselben
Kontos für dasselbe Gericht. Sonst träte eine ältere beste Stufe wieder hervor, und
das Gericht bliebe gegen den Willen der Person Lieblingsgericht.

### Kein Anzeigename

Ohne Freitext erscheint keine einzelne Bewertung, nur Durchschnitt und Anzahl. Ein
Anzeigename wird deshalb weder gespeichert noch ausgeliefert. Die Konto-Spalte darf
leer sein, damit eine Kontolöschung Bewertungen später entkoppeln kann.

### Konto genügt

Bewerten verlangt ein Konto, nicht die Berechtigung „FB4-Angehörige": Mensa-Daten
sind nicht geschützt, und die Mensa steht allen offen.

### Wechsel des Kontos auf einem Gerät

Beim Abmelden löscht die App die Spiegelung und wartende Bewertungen. Läuft die
Sitzung nur ab, bleiben beide. Eine wartende Bewertung trägt die Kennung ihres
Kontos und wird nicht unter einem anderen Konto übertragen.

## Risks / Trade-offs

- Bei einer einzigen Bewertung zeigt die Übersicht genau diese Stufe. Wer sie abgab,
  ist nicht erkennbar.
- Eigene Authentik-Konten erleichtern Mehrfachbewertungen. Der Zähler je Konto hilft
  dagegen nicht; die Registrierungsbegrenzung liegt in Authentik.
- Gerätegebundene Sterne aus Testversionen gehen verloren. Die App ist noch nicht
  veröffentlicht.

## Migration Plan

Eine additive Tabelle. Ein Rückfall auf die vorige Fassung lässt sie ungenutzt stehen.
