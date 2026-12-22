## Purpose

Ermöglicht Studierenden, Gerichte des Mensaplans zu bewerten, und anderen Studierenden, sich vor der Essensauswahl an diesen Bewertungen zu orientieren — vollständige Neuentwicklung ohne Vorbild in einer der Alt-Apps, der erste Schreibpfad und die erste nutzergenerierte Inhaltsart der neuen App. Vormals `specs/features/canteen-ratings/spec.md` (Präfix `RATE`), migriert nach ADR 0019. Owner: FSR FB4.

## Requirements

### Requirement: Bewertung eines Gerichts in drei Stufen

Das System muss der Nutzerin eine Bewertung eines einzelnen Gerichts in einer der drei Stufen schlecht, gut oder sehr gut ermöglichen. Herkunft: NEU (vormals RATE-F-010). Entschieden 2026-09-04: Statt einer feinen Sterneskala nutzt die Bewertung drei grobe Stufen nach dem Vorbild von Streaming-Diensten (Netflix) — ein Daumen nach unten für schlecht, ein Daumen nach oben für gut, zwei Daumen nach oben für sehr gut. Für Berechnungen, die einen Zahlenwert benötigen, zählen die Stufen als 1 (schlecht), 2 (gut) und 3 (sehr gut). Die Gesamtbewertung in der Übersicht zeigt die gerundete Stufe als Symbol zusammen mit der Anzahl der Bewertungen; eine Verteilung nach Stufen ist nicht gefordert.

#### Scenario: Bewertung mit höchster Stufe
- **WHEN** eine Nutzerin ein Gericht mit „sehr gut" bewertet
- **THEN** speichert das System die Bewertung mit dem Zahlenwert 3

### Requirement: Optionaler Freitext-Kommentar zur Bewertung

Das System muss der Nutzerin einen optionalen Freitext-Kommentar zu einer Bewertung ermöglichen. Herkunft: NEU (vormals RATE-F-020).

#### Scenario: Bewertung ohne Kommentar
- **WHEN** eine Nutzerin eine Bewertung ohne Freitext abgibt
- **THEN** speichert das System die Bewertung ohne Kommentar

### Requirement: Anzeige von Gesamtbewertung und Bewertungsanzahl in der Übersicht

Das System muss zu jedem Gericht die Gesamtbewertung (Durchschnittswert über alle Tage) und die Anzahl abgegebener Bewertungen in der Übersicht anzeigen. Herkunft: NEU (vormals RATE-F-030).

#### Scenario: Gericht mit bestehenden Bewertungen
- **WHEN** ein Gericht in der Übersicht dargestellt wird und bereits Bewertungen vorliegen
- **THEN** zeigt das System die Gesamtbewertung als gerundetes Symbol zusammen mit der Anzahl der Bewertungen

### Requirement: Sperre einer zweiten Bewertung am selben Tag

Wenn eine Person für ein Gericht an einem Tag bereits eine Bewertung abgegeben hat, muss das System eine weitere Bewertung derselben Person für dasselbe Gericht am selben Tag ablehnen. Herkunft: NEU (vormals RATE-F-040). Setzt die Capability `identity-and-moderation` (IDENT-F-050) technisch um; das Konto grenzt die „Person" ab.

#### Scenario: Zweite Bewertung am selben Tag
- **WHEN** eine Person für dasselbe Gericht am selben Tag bereits eine Bewertung abgegeben hat und erneut bewerten will
- **THEN** lehnt das System die zweite Bewertung ab und bietet das Bearbeiten der bestehenden Bewertung an

### Requirement: Normalisierung von Gerichtsbezeichnungen vor der Verknüpfung

Das System muss Gerichtsbezeichnungen vor der Verknüpfung mit Bewertungen normalisieren, sodass dasselbe Gericht an verschiedenen Tagen demselben Bewertungsziel zugeordnet wird. Herkunft: NEU (vormals RATE-F-050), Eingang der Normalisierung am 2026-09-22 auf die Komponentenliste der neuen Mensa-Schnittstelle umgestellt. Rohtitel der Speiseplan-Quelle sind nicht garantiert stabil formatiert. Kernregel der Normalisierung: Kleinschreibung, Vereinheitlichung von Mehrfach-Leerzeichen auf ein einzelnes, Entfernen von führendem/nachgestelltem Whitespace, Entfernen führender Tagesnummerierungen (Muster `^\d+\.\s*`). Vor der Kernregel werden Klammergruppen entfernt, die als Zusatzstoff-/Allergen-Code-Aufzählung erkennbar sind — Muster `\(\s*\d[0-9a-z,\s]*\)` (öffnende Klammer, erste Zeichen eine Ziffer, dann nur Ziffern/Kleinbuchstaben/Kommata/Leerzeichen). Klammern mit anderem Inhalt (z. B. `(scharf)`) bleiben unberührt.

Die Mensa-Schnittstelle liefert die Bezeichnung nicht mehr als eine Zeichenkette, sondern in ihre Komponenten zerlegt. Eingang der Normalisierung ist deshalb die mit ` | ` zusammengefügte Komponentenliste, nicht das Feld mit der ersten Komponente allein: die zusammengefügte Form entspricht dem Rohtitel der abgelösten Quelle zeichengenau und hält den Schlüssel über die Quellenablösung hinweg gleich, sodass bestehende Bewertungen, Lieblingsgerichte und Fotos ihren Gerichten zugeordnet bleiben und kein Umschreiben nötig wird.

Das Entfernen der Code-Klammern bleibt auch dann erforderlich, wenn die Quelle angibt, die Codes bereits entfernt zu haben: bei einer Prüfung am 2026-09-22 trugen 5 von 73 englischsprachigen Komponentenzeilen sie weiterhin, darunter den in der Legende der Quelle nicht vorhandenen Code `281`. Fehlt zu einem Gericht die englische Fassung — am selben Tag bei 10 von 73 Gerichten —, tritt die deutsche an ihre Stelle, statt die Bezeichnung leer zu lassen.

#### Scenario: Gleiches Gericht mit unterschiedlichen Zusatzstoff-Codes
- **WHEN** derselbe Rohtitel an zwei Tagen mit unterschiedlichen Zusatzstoff-Codes in Klammern geliefert wird (z. B. `"… (20a,28)"` und `"… (20a)"`)
- **THEN** normalisiert das System beide Titel auf dasselbe Bewertungsziel

#### Scenario: Mehrteiliges Gericht aus Komponenten
- **WHEN** die Quelle ein Gericht in mehrere Komponenten zerlegt liefert
- **THEN** bildet das System den Schlüssel aus allen Komponenten, nicht aus der ersten allein, und erhält damit denselben Schlüssel wie vor der Quellenablösung

#### Scenario: Restliche Code-Klammern in der Quelle
- **WHEN** eine Komponentenzeile entgegen der Zusage der Quelle noch eine Code-Klammer enthält
- **THEN** entfernt das System sie vor der Bildung des Schlüssels

### Requirement: Melden eines Bewertungskommentars

Das System muss der Nutzerin das Melden eines Bewertungskommentars ermöglichen. Herkunft: NEU (vormals RATE-F-060).

#### Scenario: Unangemessener Kommentar
- **WHEN** eine Nutzerin einen Kommentar als unangemessen einstuft
- **THEN** kann sie ihn melden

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

### Requirement: Detailansicht mit tagesaktueller Durchschnittsbewertung

Wenn die Nutzerin ein Gericht antippt, muss das System eine Detailansicht mit der auf den aktuellen Tag beschränkten Durchschnittsbewertung zusätzlich zur Gesamtbewertung anzeigen. Herkunft: NEU (vormals RATE-F-080). Dieselbe normalisierte Gerichtsbezeichnung kann an verschiedenen Tagen unterschiedlich zubereitet und entsprechend unterschiedlich bewertet werden. Die tagesaktuelle Durchschnittsbewertung ergibt sich durch Filterung der vorhandenen Bewertungen auf den aktuellen Tag — kein zusätzliches Datenfeld nötig.

#### Scenario: Gericht mit abweichender Tagesbewertung
- **WHEN** ein Gericht heute anders bewertet wurde als im Gesamtdurchschnitt über alle Tage
- **THEN** zeigt die Detailansicht beide Werte getrennt

### Requirement: Eingabe der eigenen Bewertung ausschließlich in der Detailansicht

Das System muss die Eingabe einer eigenen Bewertung ausschließlich in der Detailansicht ermöglichen, nicht unmittelbar in der Gerichtsliste des Mensaplans. Herkunft: NEU (vormals RATE-F-085). Drei große, eindeutig beschriftete Antworttasten benötigen mehr Platz als das einzeilige Symbol-plus-Anzahl der Übersicht verträgt, ohne die Gerichtsliste zu überladen. Die Detailansicht ist dieselbe, die beim Antippen eines Fotos geöffnet wird, sobald Fotos umgesetzt sind (Capability `canteen-photos`, FOTO-F-030). Die Übersicht bleibt reine Anzeige ohne Eingabemöglichkeit.

#### Scenario: Bewertungsversuch in der Übersicht
- **WHEN** die Gerichtsliste des Mensaplans dargestellt wird
- **THEN** bietet sie keine Eingabemöglichkeit für eine eigene Bewertung; die drei Antworttasten erscheinen ausschließlich in der Detailansicht

### Requirement: Kontofreies Lesen, Konto nur beim Schreibpfad

Das System muss das Lesen von Bewertungen ohne Konto ermöglichen und ein Konto ausschließlich beim Verfassen, Bearbeiten oder Löschen einer eigenen Bewertung verlangen. Herkunft: NEU (vormals RATE-F-090). Entschieden 2026-08-25 (`specs/decisions/0004-identitaet-und-anmeldung.md`): Vor dieser Entscheidung genügte für jede Bewertung ein reines, gerätegebundenes Pseudonym, auch zum Verfassen. Ersetzt durch eine Kontopflicht ausschließlich für den Schreibpfad — Lesen bleibt uneingeschränkt kontofrei. Ein Konto ist nicht gerätegebunden, damit ist die Einmal-pro-Tag-Sperre nicht durch Gerätewechsel umgehbar.

#### Scenario: Bewertungen ohne Anmeldung lesen
- **WHEN** eine nicht angemeldete Nutzerin die Bewertungen eines Gerichts ansieht
- **THEN** zeigt das System sie ihr, ohne eine Anmeldung zu verlangen

#### Scenario: Verfassen erfordert Anmeldung
- **WHEN** eine nicht angemeldete Nutzerin eine eigene Bewertung abgeben will
- **THEN** fordert das System eine Anmeldung an, bevor die Bewertung gespeichert wird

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

### Requirement: Automatisierter Test der Gerichtsnormalisierung

Das System muss die Normalisierung von Gerichtsbezeichnungen automatisiert testen. Herkunft: NEU (vormals RATE-N-010).

#### Scenario: Test gegen die Normalisierungsregel
- **WHEN** die Normalisierungsfunktion mit den in der Capability `quality-and-testing` geführten Beispieltiteln aufgerufen wird
- **THEN** liefert sie für alle Beispiele das erwartete, gemeinsame Bewertungsziel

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

## Scope / Nicht-Scope

### Scope

- Bewertung eines Gerichts in einer von drei Stufen (schlecht, gut, sehr gut, nach dem Vorbild von Streaming-Diensten wie Netflix), optionaler Freitext-Kommentar — Verfassen erfordert ein Konto (siehe Capability `identity-and-moderation`, Abschnitt 2, `specs/decisions/0004-identitaet-und-anmeldung.md`).
- Lesen von Bewertungen und der Gesamtbewertung ohne Konto, für jede Nutzerin.
- Anzeige der Gesamtbewertung (Durchschnitt über alle Tage) und der Anzahl abgegebener Bewertungen je Gericht in der Übersicht (Mensaplan).
- Detailansicht je Gericht mit zusätzlicher, auf den aktuellen Tag beschränkter Durchschnittsbewertung, da sich dieselbe Gerichtsbezeichnung je nach Zubereitungstag unterscheiden kann.
- Melden und Moderation missbräuchlicher Kommentare.
- Gerätelokale Spiegelung der eigenen Bewertungen, damit der Lieblingsgericht-Abgleich des Mensaplans ohne Netzzugriff arbeiten kann.
- Einstiegspunkt ausschließlich innerhalb des Mensaplans je Gericht, kein eigener Navigationspunkt in der App-weiten Navigationsstruktur (siehe Capability `architecture`, ARCH-F-090).

### Nicht-Scope

- Bewertung der Mensa als Ganzes (Ambiente, Service) — Scope ist ausschließlich das einzelne Gericht.
- Separate Bewertung je Mensa-Standort für dasselbe Gericht — als Idee erkannt (Entschieden 2026-08-25, aber bewusst nicht in diesem Umfang; siehe Abschnitt „Offene Fragen".
- Konto-Erstellung/-Verwaltung selbst (Anmeldeweg, SSO-Anbindung) — Capability `identity-and-moderation`, Capability `integrations` (INT-012).
- Die Lieblingsgericht-Funktion und ihre Benachrichtigung selbst — Capability `canteen`, MENSA-F-085 bis F-110. Diese Capability liefert dafür nur die Höchstbewertung und deren lokale Spiegelung (RATE-F-100).
- Fotos zu Gerichten — Capability `canteen-photos`; ein Foto ist ein eigener Beitrag, keine Bewertung, auch wenn beide dieselbe Detailansicht teilen (RATE-F-080).

## Nutzergeschichten

- Als Studierende möchte ich ein Gericht mit einem einfachen Daumen-Urteil einschätzen, damit andere von meiner Einschätzung profitieren, ohne dass ich über eine feine Punktzahl nachdenken muss.
- Als Studierende möchte ich vor der Essensauswahl sehen, wie andere ein Gericht bewertet haben.
- Als Studierende möchte ich in einer Detailansicht sehen, wie das Gericht speziell heute bewertet wurde, da sich die Zubereitung von Tag zu Tag unterscheiden kann.
- Als Studierende möchte ich einen unangemessenen Kommentar melden können.

## Datenmodell

Bewertung (umgesetzt mit Roadmap-Schritt 9): Kennung (vom Gerät erzeugt, zugleich Idempotenz-Schlüssel), Konto-Referenz (siehe Capability `identity-and-moderation`), Gericht-Referenz (normalisierter Titel), Bewertungsstufe (schlecht = 1, gut = 2, sehr gut = 3), Zeitpunkt und der daraus abgeleitete Kalendertag. Der Kalendertag dient sowohl der Einmal-pro-Tag-Sperre als auch der tagesaktuellen Durchschnittsbewertung — kein Feld für die Standortzuordnung, siehe Abschnitt „Nicht-Scope". Mit der zweiten Ausbaustufe kommen Kommentar (optional), öffentlich angezeigtes Pseudonym (vom Konto entkoppelbar) und Moderationsstatus (sichtbar/gemeldet/entfernt) hinzu; bis dahin erscheint nirgends eine einzelne Bewertung. Rollen- und Moderationsmodell: Capability `identity-and-moderation`. Verarbeitungsverzeichnis-Eintrag: Capability `security-and-privacy`, Abschnitt 3.

Eigene Bewertungen, gerätelokale Spiegelung: je Gericht die letzte eigene Bewertung mit Gericht-Referenz (normalisierter Titel), Bewertungsstufe, Kennung und Zeitpunkt — kein Kommentar, kein Pseudonym, nichts von fremden Bewertungen. Dazu die Kennung des Kontos, zu dem sie gehört, und die Stufe noch nicht übertragener eigener Bewertungen. Sie ist ein Zwischenspeicher der eigenen serverseitigen Bewertungen, keine zweite führende Quelle: Bei Abweichung gilt der Serverstand.

## Externe Schnittstellen

Schreibpfad ausschließlich über das eigene Backend INT-008 (siehe Capability `architecture`, ARCH-F-030). Konto-Anmeldung nutzt INT-012 (Authentik), siehe Capability `integrations` und `specs/decisions/0010-authentik-als-identitaetsanbieter.md`. Keine weiteren externen Schnittstellen.

## UI-Flows & Zustände

| Zustand | Verhalten |
|---|---|
| Laden | Ladeanzeige beim Abrufen bestehender Bewertungen |
| Leer | Hinweis „noch keine Bewertungen — sei die/der Erste" |
| Fehler | Fehlermeldung mit Wiederholen-Option beim Laden; beim Absenden: Hinweis, dass die Bewertung in der Warteschlange verbleibt (siehe Abschnitt „Offline-Verhalten") |
| Offline | Absenden landet in der lokalen Offline-Warteschlange, siehe Abschnitt „Offline-Verhalten" |
| Übersicht (Mensaplan) | Gesamtbewertung als ein Symbol entsprechend der gerundeten Bewertungsstufe, zusammen mit der Anzahl abgegebener Bewertungen; keine Eingabemöglichkeit |
| Detailansicht geöffnet | Drei Antworttasten (schlecht, gut, sehr gut) zur eigenen Bewertung, zusätzlich Gesamt- und Tagesbewertung; dieselbe Ansicht wie beim Antippen eines Fotos (Capability `canteen-photos`, FOTO-F-030) |
| Beste Bewertungsstufe (sehr gut) gewählt | Hinweis, dass das Gericht damit als Lieblingsgericht gilt und eine Benachrichtigung auslösen kann (Capability `canteen`, MENSA-F-085), mit Verweis auf den Schalter SET-F-170 |

## Offline-Verhalten

Wenn eine Bewertung ohne Netzwerkverbindung abgesendet wird, reiht die App sie gemäß Capability `architecture` (ARCH-F-120) und Capability `data-and-storage` (DATA-F-100) in die lokale Offline-Warteschlange ein und überträgt sie bei wiederhergestellter Verbindung automatisch. Idempotenz bei erneuter Übertragung sichert Capability `backend-and-api` (API-F-140).

## Fehlerfälle

| Fall | Reaktion |
|---|---|
| Doppelte Bewertung desselben Gerichts am selben Tag | Ablehnung mit Hinweis auf die bereits bestehende eigene Bewertung, Angebot zum Bearbeiten statt Neuanlage |
| Gemeldeter Kommentar | Verbleibt sichtbar bis zur Moderationsprüfung (siehe Capability `identity-and-moderation`, IDENT-F-090) |
| Massenhafte Bewertungen von derselben Quelle in kurzer Zeit | Zur Prüfung markiert, siehe Capability `identity-and-moderation`, IDENT-F-060 |
| Kein Beleg einer Bewertung für den aktuellen Tag beim Öffnen der Detailansicht | Tagesaktuelle Bewertung als „noch keine Bewertung heute" kennzeichnen statt einer irreführenden Bewertungsstufe |

## Akzeptanzkriterien

- Eine zweite Bewertung derselben Person für dasselbe Gericht am selben Tag wird abgelehnt.
- Ein gemeldeter Kommentar bleibt bis zur Moderationsentscheidung sichtbar.
- Eine offline abgesendete Bewertung wird nach Wiederherstellung der Verbindung genau einmal gezählt.
- Nach einer Bewertung mit der besten Stufe (sehr gut) liegt das Gericht in der gerätelokalen Spiegelung vor und bleibt es nach einem Neustart der App ohne Netzzugriff.
- Die Gerichtsliste des Mensaplans zeigt zu jedem Gericht ausschließlich das Symbol der Gesamtbewertung und die Anzahl, aber keine Eingabemöglichkeit; die drei Antworttasten erscheinen ausschließlich in der Detailansicht.
- Die Detailansicht eines Gerichts zeigt korrekt sowohl die Gesamtbewertung als auch die tagesaktuelle Bewertung; existieren für den aktuellen Tag noch keine Bewertungen, zeigt die Detailansicht dies erkennbar an statt einer irreführenden Null-Bewertung.

## Bewusst nicht übernommenes Altverhalten

Nicht zutreffend — keine der beiden Alt-Apps bietet Bewertungen. Bestätigt für die Android-Alt-App am 2026-08-25 nach Vorliegen ihres Quellcodes.

## Offene Fragen

- Speicherdauer/Löschverhalten von Bewertungen nach Kontolöschung — bereits in Capability `identity-and-moderation` (IDENT-F-120/130) geregelt, hier nur referenziert.
- Freitext-Kommentare und Meldeweg sind der zweiten Ausbaustufe zugeordnet, gemeinsam mit der Moderationsoberfläche — ohne sie wären die Moderationspflichten aus Capability `identity-and-moderation` (IDENT-F-090 bis F-110, IDENT-N-010) nicht erfüllbar. Siehe `specs/decisions/0012-zuschnitt-der-ersten-ausbaustufe.md` und `specs/product/roadmap.md`.
- Standortbezogene Bewertung (dasselbe Gericht unterschiedlich je Mensa-Standort bewertet): am 2026-08-25 als mögliche künftige Erweiterung benannt, aber ausdrücklich nicht in diesem Umfang zu implementieren. Bei künftiger Aufnahme: eigenes Requirement und Datenmodell-Erweiterung (Mensa-Referenz je Bewertung) nötig, kein Nachtrag zur Detailansicht.
