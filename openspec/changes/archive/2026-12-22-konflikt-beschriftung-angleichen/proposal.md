## Why

Nach dem Gerätetest vom 2026-09-09 (Issue #68) wurde die Beschriftung der
Kennzeichnung auf „Konflikt" geändert und im Requirement „Bewusste Übernahme
trotz Konflikt" festgehalten. Das Requirement „Konflikthinweis bei
überschneidenden Terminen", die Zustandstabelle und die Akzeptanzkriterien
verlangen dagegen weiter „angenommener Konflikt". Der Bestand widerspricht sich.

## What Changes

- Die verbliebenen Stellen nennen die Kennzeichnung „Konflikt", wie es die App
  seit September zeigt.
- Kein Verhalten ändert sich.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Requirement „Konflikthinweis bei überschneidenden Terminen".

## Impact

- `openspec/specs/schedule/spec.md`; kein Code.
