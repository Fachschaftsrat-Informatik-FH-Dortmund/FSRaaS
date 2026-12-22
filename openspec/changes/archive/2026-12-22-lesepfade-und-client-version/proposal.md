## Why

Vier bestehende Requirements sind nicht umgesetzt:

- Die kontofreien Lese-Endpunkte sind ungebremst.
- Leseantworten tragen weder `ETag` noch `Cache-Control`; jeder Abruf überträgt
  die volle Nutzlast.
- Das Backend protokolliert keine Client-Version, und die App sendet keine.
- Beim ersten Start fehlt der Hinweis, dass Stundenplan und Semesterticket neu
  anzulegen sind.

## What Changes

- Eigene, sehr großzügige Ratenbegrenzung der kontofreien Lese-Endpunkte.
- `ETag` und `Cache-Control: no-cache` an deren Antworten, `304` bei
  passendem `If-None-Match`.
- Kopf `X-Client-Version`; je Aufruf eine Protokollzeile.
- Abweisbarer Hinweis beim allerersten Start.
- Vertrag `api-contract.yaml` 0.13.0.

### Nicht-Ziele

- Auswertung der Protokolle und Abschaltung alter Schnittstellenversionen.
- Ratenbegrenzung oder Cache-Header für Verwaltung, `/admin` und `/health`.
- Serverkonfiguration.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `backend-and-api`: Ratenbegrenzung der Lesepfade, Cache-Header,
  Protokollierung der Client-Version.
- `data-and-storage`: Hinweis auf Neuanlage beim ersten Start.
