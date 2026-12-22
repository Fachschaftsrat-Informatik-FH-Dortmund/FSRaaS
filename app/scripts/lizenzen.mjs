// Erzeugt die Lizenzliste der App (Requirement „Übersicht der verwendeten
// Open-Source-Bibliotheken") aus package-lock.json und node_modules: alle
// Einträge ohne `dev`/`devOptional`, je Paketname zusammengefasst, gleiche
// Lizenztexte einmal. Aufruf: npm run lizenzen (nach npm ci).

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const ziel = join(app, 'src', 'areas', 'settings', 'assets', 'lizenzen.json');
const lock = JSON.parse(readFileSync(join(app, 'package-lock.json'), 'utf8'));

const DATEI = /^(licen[cs]e|copying|notice)([-._].*)?$/i;

/** Lizenz- und Hinweisdateien im Paketordner; leer, wenn keine mitgeliefert ist. */
function lizenztexte(ordner) {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner)
    .filter((name) => DATEI.test(name) && !/\.(js|ts|json)$/i.test(name))
    .sort()
    .map((name) => join(ordner, name))
    .filter((pfad) => statSync(pfad).isFile())
    .map((pfad) => readFileSync(pfad, 'utf8').replace(/\r\n/g, '\n').trim())
    .filter(Boolean);
}

/** Lizenzkennung aus dem Lockfile, ersatzweise aus der package.json des Pakets. */
function kennung(eintrag, ordner) {
  if (typeof eintrag.license === 'string') return eintrag.license;
  const datei = join(ordner, 'package.json');
  if (!existsSync(datei)) return '';
  const pkg = JSON.parse(readFileSync(datei, 'utf8'));
  const roh = pkg.license ?? pkg.licenses;
  return [roh].flat().map((l) => (typeof l === 'string' ? l : l?.type)).filter(Boolean).join(', ');
}

const pakete = new Map();
for (const [pfad, eintrag] of Object.entries(lock.packages)) {
  if (!pfad || eintrag.dev || eintrag.devOptional || eintrag.link) continue;
  const name = eintrag.name ?? pfad.split('node_modules/').pop();
  const ordner = join(app, pfad);
  // Plattformpakete (`optional`) fehlen je nach Rechner — dann bleibt nur die Kennung.
  if (!existsSync(ordner) && !eintrag.optional) {
    throw new Error(`Paket fehlt in node_modules: ${pfad} — zuerst npm ci ausführen.`);
  }
  const paket = pakete.get(name) ?? { lizenzen: new Set(), texte: new Set() };
  const k = kennung(eintrag, ordner);
  if (k) paket.lizenzen.add(k);
  for (const text of lizenztexte(ordner)) paket.texte.add(text);
  pakete.set(name, paket);
}

const texte = [];
const index = new Map();
const nummer = (text) => {
  if (!index.has(text)) index.set(text, texte.push(text) - 1);
  return index.get(text);
};
const liste = [...pakete.keys()].sort().map((name) => {
  const p = pakete.get(name);
  return { name, lizenz: [...p.lizenzen].sort().join(', '), texte: [...p.texte].map(nummer) };
});

writeFileSync(ziel, `${JSON.stringify({ texte, pakete: liste }, null, 1)}\n`);
// eslint-disable-next-line no-console -- Rückmeldung eines Kommandozeilenskripts
console.log(
  `${liste.length} Pakete, ${texte.length} Lizenztexte, ${liste.filter((p) => !p.texte.length).length} ohne Text, ` +
    `${Math.round(statSync(ziel).size / 1024)} KiB`,
);
