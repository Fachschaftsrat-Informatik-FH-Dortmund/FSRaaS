// Testersatz für `expo-file-system` (nur die im Bereich Semesterticket genutzte
// Teilmenge): Dateien liegen in einer Map, Schreibfehler lassen sich gezielt
// auslösen, um „Gerätespeicher voll" nachzustellen.

type Inhalt = string | Uint8Array;

export const __dateien = new Map<string, Inhalt>();
export const __stoerung = { schreiben: false };

export const Paths = {
  document: 'file:///dokumente',
  cache: {
    uri: 'file:///cache',
    list: (): File[] =>
      [...__dateien.keys()].filter((k) => k.startsWith('file:///cache/')).map((k) => new File(k)),
  },
};

function pfad(teile: (string | { uri: string })[]): string {
  return teile.map((t) => (typeof t === 'string' ? t : t.uri)).join('/');
}

export class File {
  uri: string;

  constructor(...teile: (string | { uri: string })[]) {
    this.uri = pfad(teile);
  }

  static pickFileAsync = jest.fn();

  get exists(): boolean {
    return __dateien.has(this.uri);
  }

  get size(): number {
    const v = __dateien.get(this.uri);
    if (v === undefined) return 0;
    return typeof v === 'string' ? Buffer.byteLength(v) : v.length;
  }

  create(): void {
    if (this.exists) throw new Error(`exists: ${this.uri}`);
    __dateien.set(this.uri, new Uint8Array());
  }

  write(inhalt: Inhalt): void {
    if (__stoerung.schreiben) throw new Error('ENOSPC: no space left on device');
    __dateien.set(this.uri, inhalt);
  }

  private lesen(): Inhalt {
    const v = __dateien.get(this.uri);
    if (v === undefined) throw new Error(`missing: ${this.uri}`);
    return v;
  }

  async text(): Promise<string> {
    const v = this.lesen();
    return typeof v === 'string' ? v : Buffer.from(v).toString('utf8');
  }

  async bytes(): Promise<Uint8Array> {
    const v = this.lesen();
    return typeof v === 'string' ? new Uint8Array(Buffer.from(v, 'utf8')) : v;
  }

  delete(): void {
    if (!this.exists) throw new Error(`missing: ${this.uri}`);
    __dateien.delete(this.uri);
  }

  async move(ziel: File, optionen?: { overwrite?: boolean }): Promise<void> {
    if (ziel.exists && !optionen?.overwrite) throw new Error(`exists: ${ziel.uri}`);
    __dateien.set(ziel.uri, this.lesen());
    __dateien.delete(this.uri);
    this.uri = ziel.uri;
  }
}
