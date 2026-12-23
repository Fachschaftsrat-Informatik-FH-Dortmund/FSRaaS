## Context

Konten liegen in Authentik (ADR 0010), Bewertungen im Backend mit dem Claim `sub` als
Kontobezug. Die Spalte darf leer sein. Authentik kennt Abläufe, mit denen eine
angemeldete Person ihr eigenes Konto löscht.

## Goals / Non-Goals

**Goals:** Löschung aus der App heraus, ohne dass das Backend fremde Konten löschen kann.

**Non-Goals:** Löschung durch die Verwaltung, Löschung des Hochschulkontos,
Kontolöschung in der Weboberfläche der Verwaltung.

## Decisions

### Authentik löscht das Konto, nicht das Backend

Entschieden 2026-12-23. Das Backend ist öffentlich erreichbar. Mit einem Löschrecht
könnte ein Fehler oder ein gestohlenes Token fremde Konten treffen. Auf der Löschseite
löscht jede Person nur das Konto, mit dem sie angemeldet ist.

### Neue Anmeldung vor jedem Schritt

Die Löschseite braucht eine Sitzung im Systembrowser. Die kann abgelaufen sein oder zu
einem anderen Konto gehören. Die App meldet deshalb mit `prompt=login` neu an und
vergleicht `sub`. Bei einem anderen Konto bricht sie ab, bevor etwas verändert wird.

### Erst trennen, dann löschen

Nach der Löschung gibt es kein erneuerbares Token mehr. Scheiterte das Trennen dann,
bliebe der Kontobezug dauerhaft stehen. Umgekehrt ist ein Abbruch harmlos: Die
Bewertungen sind anonym, das Konto besteht, und der Ablauf lässt sich wiederholen.

### Nachweis der Löschung

Die Löschseite leitet nach der Löschung auf `fb4://auth?konto=geloescht` zurück. Nur
das gilt als Nachweis. Fehlt die Rückleitung, erneuert die App ihre Sitzung: Gelingt
das, besteht das Konto noch. Wird sie abgelehnt, ist das kein Beweis, denn auch eine
Abmeldung auf der Seite beendet die Sitzung; die App meldet das Ergebnis als unklar.

### Nur in der App auf iOS und Android

Der Web-Export dient der Verwaltung. Browser blockieren dort das zweite Fenster des
Ablaufs, weil es nicht unmittelbar auf einen Klick folgt.

## Risks / Trade-offs

- Ein bereits ausgestelltes Zugriffstoken gilt bis zu zehn Minuten nach der Löschung
  weiter. Ein zweites Gerät könnte in dieser Zeit noch bewerten. Der Kontobezug wäre
  dann keinem Konto mehr zuzuordnen.
- Nach einem Abbruch kann dieselbe Person ein Gericht am selben Tag erneut bewerten;
  ihre anonyme Bewertung zählt weiter mit.
- Meldet sich eine Person später erneut über die Hochschule an, entsteht ein neues
  Konto ohne Bezug zum alten.
