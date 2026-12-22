import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';

// Testersatz für die AES-Schnittstelle von `expo-crypto` mit echtem
// AES-256-GCM aus Node: Ein Test, der hier entschlüsselt, beweist, dass
// tatsächlich verschlüsselt und authentifiziert wurde. Format wie das Original:
// combined = IV (12) ‖ Chiffrat ‖ Tag (16); Zeichenketten sind Base64.

type Binaer = string | Uint8Array;
const alsBuffer = (x: Binaer) => (typeof x === 'string' ? Buffer.from(x, 'base64') : Buffer.from(x));

export { randomUUID };

export enum AESKeySize {
  AES128 = 128,
  AES192 = 192,
  AES256 = 256,
}

export class AESEncryptionKey {
  constructor(readonly roh: Buffer) {}

  static async generate(groesse: AESKeySize = AESKeySize.AES256): Promise<AESEncryptionKey> {
    return new AESEncryptionKey(randomBytes(groesse / 8));
  }

  static async import(kodiert: string, kodierung: 'hex' | 'base64'): Promise<AESEncryptionKey> {
    return new AESEncryptionKey(Buffer.from(kodiert, kodierung));
  }

  async encoded(kodierung: 'hex' | 'base64'): Promise<string> {
    return this.roh.toString(kodierung);
  }
}

export class AESSealedData {
  constructor(readonly puffer: Buffer) {}

  static fromCombined(x: Binaer): AESSealedData {
    return new AESSealedData(alsBuffer(x));
  }

  async combined(kodierung: 'bytes' | 'base64' = 'bytes'): Promise<string | Uint8Array> {
    return kodierung === 'base64' ? this.puffer.toString('base64') : new Uint8Array(this.puffer);
  }
}

export async function aesEncryptAsync(klartext: Binaer, schluessel: AESEncryptionKey): Promise<AESSealedData> {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', schluessel.roh, iv);
  const chiffrat = Buffer.concat([c.update(alsBuffer(klartext)), c.final()]);
  return new AESSealedData(Buffer.concat([iv, chiffrat, c.getAuthTag()]));
}

export async function aesDecryptAsync(
  versiegelt: AESSealedData,
  schluessel: AESEncryptionKey,
  optionen: { output?: 'bytes' | 'base64' } = {},
): Promise<string | Uint8Array> {
  const p = versiegelt.puffer;
  const d = createDecipheriv('aes-256-gcm', schluessel.roh, p.subarray(0, 12));
  d.setAuthTag(p.subarray(p.length - 16));
  const klartext = Buffer.concat([d.update(p.subarray(12, p.length - 16)), d.final()]);
  return optionen.output === 'base64' ? klartext.toString('base64') : new Uint8Array(klartext);
}
