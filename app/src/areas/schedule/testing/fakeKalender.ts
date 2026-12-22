// Testersatz für `expo-calendar`: Einträge liegen in einer Map. Wie auf iOS
// entfernt `delete` ohne `futureEvents` nur das erste Vorkommen einer Serie.

import { Platform } from 'react-native';

interface Eintrag {
  id: string;
  kalenderId: string;
  daten: Record<string, unknown>;
}

export const __eintraege = new Map<string, Eintrag>();
export const __stand = {
  erlaubt: true,
  kalender: [] as { id: string; title: string; allowsModifications: boolean; source?: { name: string } }[],
  /** Das wievielte `createEvent` scheitert; 0 = keines. */
  anlegenScheitertBei: 0,
  loeschenScheitert: false,
  aendernScheitert: false,
};
let naechste = 1;
let angelegt = 0;

export function __zuruecksetzen(): void {
  __eintraege.clear();
  Object.assign(__stand, {
    erlaubt: true,
    kalender: [
      { id: 'k1', title: 'Privat', allowsModifications: true, source: { name: 'konto@example.org' } },
      { id: 'k2', title: 'Uni', allowsModifications: true, source: { name: 'Uni' } },
      { id: 'k3', title: 'Feiertage', allowsModifications: false },
    ],
    anlegenScheitertBei: 0,
    loeschenScheitert: false,
    aendernScheitert: false,
  });
  naechste = 1;
  angelegt = 0;
}

export const EntityTypes = { EVENT: 'event', REMINDER: 'reminder' };
export const Frequency = { WEEKLY: 'weekly' };
export const requestCalendarPermissions = jest.fn(async () => ({ granted: __stand.erlaubt }));
export const getCalendars = jest.fn(async (_typ?: string) => __stand.kalender);

export class ExpoCalendarEvent {
  constructor(
    readonly id: string,
    private readonly alle = false,
  ) {}

  static get = jest.fn(async (id: string) => {
    if (!__eintraege.has(id)) throw new Error('not found');
    return new ExpoCalendarEvent(id);
  });

  private get daten() {
    return __eintraege.get(this.id)!.daten;
  }
  get title() {
    return this.daten.title;
  }
  get location() {
    return this.daten.location ?? null;
  }
  get startDate() {
    return (this.daten.startDate as Date).toISOString();
  }

  getOccurrenceSync({ futureEvents = false }: { futureEvents?: boolean } = {}) {
    return new ExpoCalendarEvent(this.id, futureEvents);
  }

  async update(daten: Record<string, unknown>) {
    if (__stand.aendernScheitert) throw new Error('update failed');
    Object.assign(this.daten, daten);
  }

  async delete() {
    if (__stand.loeschenScheitert) throw new Error('delete failed');
    if (this.daten.recurrenceRule && !this.alle) return;
    __eintraege.delete(this.id);
  }
}

export class ExpoCalendar {
  constructor(readonly id: string) {}

  static get = jest.fn(async (id: string) => new ExpoCalendar(id));

  async createEvent(daten: Record<string, unknown>) {
    if (++angelegt === __stand.anlegenScheitertBei) throw new Error('create failed');
    const regel = daten.recurrenceRule as { occurrence?: number } | undefined;
    if (Platform.OS === 'android' && regel?.occurrence) {
      throw new Error('Android: begrenzte Serie ohne DURATION verliert spätere Wochen');
    }
    const id = String(naechste++);
    __eintraege.set(id, { id, kalenderId: this.id, daten });
    return new ExpoCalendarEvent(id);
  }
}
