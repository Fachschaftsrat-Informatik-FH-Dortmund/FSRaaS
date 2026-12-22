## Why

Der News-Tab zeigt seit dem Change `news-redaktion` eine chronologische Liste,
aber keinen Weg, darin etwas wiederzufinden. Filter, Suche und erweiterte Suche
gehören laut Roadmap zur ersten Ausbaustufe (Schritt 7) und wurden als eigener
Folge-Change zurückgestellt (Issue #156), weil der erweiterte Suchmodus eine
Entscheidung zu Ausdrucks-Engine und ReDoS-Schutz brauchte.

## What Changes

- Filter der Meldungsliste nach Klassifizierung, Quelle/Verteiler und
  Veröffentlichungszeitraum (alle, letzte 7, 30 oder 90 Tage), kombinierbar.
- Suche über Titel, Text und Verteiler ohne Beachtung der Groß-/Kleinschreibung.
- Erweiterter Suchmodus mit regulärem Ausdruck (RE2JS), wahlweise mit
  Beachtung der Groß-/Kleinschreibung. Fehlerhafte, nicht unterstützte und zu
  aufwendige Ausdrücke werden am Feld gekennzeichnet.
- Kennzeichnung aktiver Einschränkungen mit gemeinsamem Rücksetzweg, Hinweis
  auf den nur geladenen Bestand, eigener Zustand „Keine Treffer".
- Alles geräteseitig auf dem geladenen Bestand, nur für die laufende Sitzung.
  Vertrag und Backend bleiben unverändert.

### Nicht-Ziele

- Positiv- und Sperrliste für Benachrichtigungen samt Ausdrucksregeln (zweite
  Ausbaustufe).
- Serverseitige Suche und dauerhaft gespeicherte Filter.
- Filter „nur angepinnte" (offene Frage der Capability `news`).

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `news`:
  - „Laufzeitbegrenzung der Ausdrucksauswertung" um die entschiedene Engine und
    die Obergrenze ergänzt.
  - Neues Requirement „Hinweis auf nicht unterstützte Ausdrucksbestandteile".

Die übrigen Requirements zu Filter und Suche setzt dieser Change unverändert um.

## Impact

- `app/src/areas/news/`: `suche.ts` (reine Logik), `ui/useEinschraenkung.ts`,
  `ui/Einschraenkungen.tsx`, `screens/NewsScreen.tsx`.
- `app/src/i18n/de.json`, `en.json`.
- Neue Abhängigkeit `re2js` 2.12.0 (MIT, reines JavaScript, ohne weitere
  Abhängigkeiten).
- `openspec/specs/news/spec.md`: Offene Frage zur Engine entfällt.
