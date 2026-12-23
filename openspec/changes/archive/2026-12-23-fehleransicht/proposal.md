## Why

Scheitert eine Ansicht beim Aufbau, etwa an unerwarteten Daten, bleibt heute die ganze App leer. Aufgefallen beim Durchspielen der Verwaltung am 2026-12-23.

## What Changes

- Statt eines leeren Bildschirms erscheint in der betroffenen Ansicht ein Hinweis mit „Erneut versuchen". Kopfzeile und Tab-Leiste bleiben bedienbar.
- Scheitert die App außerhalb einer Ansicht, erscheint der Hinweis über den ganzen Bildschirm.
- Der Fehler wird protokolliert.

## Capabilities

### Modified Capabilities

- `app-shell`: neues Requirement „Auffangansicht bei einem Fehler in einer Ansicht".

## Impact

`app/src/errors/Fehleransicht.tsx`, `app/app/_layout.tsx`, `app/app/(tabs)/_layout.tsx`, Übersetzungen
