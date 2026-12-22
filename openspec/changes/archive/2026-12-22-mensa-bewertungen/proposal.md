## Why

Roadmap-Schritt 9: Studierende sollen Gerichte bewerten und sich an den Bewertungen
anderer orientieren können. Bis heute markiert ein Stern ein Lieblingsgericht. Er
gehört zur entfallenen Anforderung MENSA-F-080 (Issue #19). Die Voraussetzung ist
da: Die Anmeldung läuft künftig über `auth.fsrfb4.de`.

## What Changes

- Das Backend speichert Bewertungen in drei Stufen, höchstens eine je Konto,
  Gericht und Kalendertag. Sie lassen sich ändern und löschen.
- Gesamt- und Tagesbewertung sind ohne Konto lesbar, gebündelt je Speiseplan-Tag.
- **BREAKING (Vertrag, bisher ohne Umsetzung):** `/gerichte/{gerichtSchluessel}/bewertungen`
  entfällt. Der Gerichtsschlüssel enthält Leer- und Sonderzeichen und steht deshalb
  im Körper statt im Pfad. Die Stufe reicht von 1 bis 3 statt „Sterne" von 1 bis 5.
- Die App zeigt die Gesamtbewertung in der Gerichtsliste und öffnet beim Antippen
  eines Gerichts eine Detailansicht mit drei Antworttasten.
- Lieblingsgerichte ergeben sich aus der eigenen besten Stufe. Der Stern entfällt,
  auf dem Gerät gemerkte Sterne werden nicht übernommen.
- Die Benachrichtigung über Lieblingsgerichte bekommt einen Schalter.
- Die Sortierungen nach eigener und nach Community-Bewertung wirken.

## Capabilities

### New Capabilities

keine

### Modified Capabilities

- `canteen-ratings`: Ändern einer Bewertung, Zurücknehmen je Gericht, Umfang der
  gerätelokalen Spiegelung, Umgang mit wartenden Bewertungen
- `backend-and-api`: gespeicherte Angaben, Kalendertag, gebündelter Abruf, eigene
  Bewertungen, Zähler je Konto

## Impact

Die Datenklassen-Übersichten in `data-and-storage` und `security-and-privacy` sowie
der Umsetzungsstand in `canteen` und `settings` werden ohne Requirement-Änderung
nachgeführt. Vertrag 0.15.0, eine neue Tabelle mit Migration, Mensa-Ansichten, Einstellungen und
Abmeldung in der App. Nicht enthalten: Freitext, Melden und Moderation (zweite
Ausbaustufe), Kontolöschung und die Markierung massenhafter Bewertungen.
