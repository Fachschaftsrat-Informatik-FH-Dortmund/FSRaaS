## ADDED Requirements

### Requirement: Ändern der eigenen Bewertung

Das System muss der Nutzerin das Ändern der Stufe ihrer eigenen Bewertung ermöglichen, auch am selben Tag. Tag und Zeitpunkt der ursprünglichen Abgabe bleiben bestehen, die Anzahl der Bewertungen ändert sich nicht. Eine Bewertung eines anderen Kontos darf sich nicht ändern lassen. Herkunft: NEU, Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Am selben Tag umentscheiden
- **WHEN** eine Nutzerin ein heute von ihr bewertetes Gericht mit einer anderen Stufe bewertet
- **THEN** ändert das System die bestehende Bewertung, statt eine zweite anzulegen

#### Scenario: Fremde Bewertung
- **WHEN** ein Konto eine Bewertung ändern will, die ihm nicht gehört
- **THEN** lehnt das System das ab, ohne zu verraten, ob es die Bewertung gibt

#### Scenario: Am selben Tag bereits auf einem anderen Gerät bewertet
- **WHEN** eine Bewertung abgelehnt wird, weil dieselbe Person das Gericht heute schon auf einem anderen Gerät bewertet hat
- **THEN** zeigt die App das an und bietet an, die bestehende Bewertung auf die gewählte Stufe zu ändern

### Requirement: Wartende Bewertungen gehören zum Konto

Eine noch nicht übertragene Bewertung darf nur unter dem Konto übertragen werden, mit dem sie abgegeben wurde. Beim Abmelden muss das System wartende Bewertungen verwerfen. Läuft die Sitzung nur ab, müssen sie erhalten bleiben. Herkunft: NEU, Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Anderes Konto auf demselben Gerät
- **WHEN** eine wartende Bewertung übertragen werden soll und inzwischen ein anderes Konto angemeldet ist
- **THEN** überträgt das System sie nicht und zeigt sie als fehlgeschlagen an

#### Scenario: Abmelden mit wartender Bewertung
- **WHEN** sich eine Nutzerin abmeldet, während eine Bewertung auf die Übertragung wartet
- **THEN** verwirft das System diese Bewertung

## MODIFIED Requirements

### Requirement: Löschen der eigenen Bewertung

Das System muss der Nutzerin das Löschen der eigenen Bewertung ermöglichen. Das Löschen gilt für das Gericht: Es entfernt auch ihre früheren Bewertungen desselben Gerichts, damit keine ältere Stufe wieder hervortritt. Davor muss die App nachfragen und das nennen. Herkunft: NEU (vormals RATE-F-070); Wirkung auf frühere Bewertungen festgelegt im Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Eigene Bewertung löschen
- **WHEN** eine Nutzerin ihre eigene, bereits abgegebene Bewertung löschen will
- **THEN** entfernt das System die Bewertung

#### Scenario: Frühere Bewertungen desselben Gerichts
- **WHEN** eine Nutzerin die Bewertung eines Gerichts löscht, das sie schon an früheren Tagen bewertet hat
- **THEN** entfernt das System auch diese früheren Bewertungen und führt das Gericht nicht mehr als Lieblingsgericht

#### Scenario: Rückfrage vor dem Löschen
- **WHEN** eine Nutzerin das Löschen auslöst
- **THEN** fragt die App nach und nennt, dass alle eigenen Bewertungen dieses Gerichts entfernt werden

### Requirement: Gerätelokale Spiegelung der eigenen Bewertungen

Das System muss die eigenen Bewertungen der angemeldeten Person gerätelokal spiegeln, damit der Lieblingsgericht-Abgleich (Capability `canteen`, MENSA-F-100) ohne Netzzugriff möglich ist. Herkunft: NEU (vormals RATE-F-100). Entschieden 2026-09-04: Die beste Bewertungsstufe (sehr gut) gilt zugleich als Lieblingsgericht-Markierung; der zuvor eigenständige Merker im Mensaplan entfällt (Capability `canteen`, MENSA-F-080 entfallen, ersetzt durch MENSA-F-085/F-087). Gespiegelt wird ausschließlich die jeweils letzte eigene Bewertung je Gericht mit Gerichtsschlüssel, Bewertungsstufe, Kennung und Abgabezeitpunkt, nicht die fremder Personen, dazu die Stufe noch nicht übertragener eigener Bewertungen; Kennung und Zeitpunkt braucht die App, um eine Bewertung ohne vorherigen Abruf zu ändern oder zu löschen (ergänzt im Change `mensa-bewertungen`, 2026-12-22). Die Spiegelung wird bei jeder eigenen Bewertung und bei jedem erfolgreichen Abruf fortgeschrieben und bei Abmeldung gelöscht (Capability `data-and-storage`, Abschnitt 2). Beim Bewerten ist die Nutzerin darauf hinzuweisen, dass die beste Bewertungsstufe eine Benachrichtigung nach sich zieht; abschalten lässt sie sich über SET-F-170 (Capability `settings`).

#### Scenario: Lieblingsgericht ohne Netzzugriff abgleichen
- **WHEN** eine Hintergrundaufgabe den Tagesplan ohne verlässlichen Netzzugriff gegen die eigenen Bewertungen abgleicht
- **THEN** greift sie auf die gerätelokale Spiegelung zurück und findet Gerichte mit der Bewertungsstufe „sehr gut"

#### Scenario: Abmeldung löscht die Spiegelung
- **WHEN** sich eine Nutzerin abmeldet
- **THEN** löscht das System die gerätelokale Spiegelung ihrer eigenen Bewertungen

#### Scenario: Letzte Bewertung zählt
- **WHEN** eine Nutzerin ein früher mit „sehr gut" bewertetes Gericht an einem späteren Tag mit einer anderen Stufe bewertet
- **THEN** führt die Spiegelung die spätere Stufe und das Gericht ist kein Lieblingsgericht mehr
