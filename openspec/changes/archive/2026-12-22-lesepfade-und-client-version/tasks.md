## 1. Vertrag

- [x] 1.1 `ETag`, `If-None-Match`, `304`, `429`, `X-Client-Version`. Prüfen:
  `tools/contract-codegen`, `npm run typecheck`.

## 2. Backend

- [x] 2.1 Ratenbegrenzung der Lesepfade. Prüfen: `LesepfadeTests.cs`.
- [x] 2.2 `ETag` und `304`. Prüfen: `LesepfadeTests.cs`.
- [x] 2.3 Protokollzeile mit Client-Version. Prüfen: `LesepfadeTests.cs`.

## 3. App

- [x] 3.1 Kopf `X-Client-Version`. Prüfen: `clientVersion.test.ts`.
- [x] 3.2 Hinweis beim ersten Start. Prüfen: `ConsentGate.test.tsx`,
  `parity.test.ts`.

## 4. Anforderungsbestand

- [x] 4.1 Spec-Deltas. Prüfen: `spec-check`, `openspec validate`.
