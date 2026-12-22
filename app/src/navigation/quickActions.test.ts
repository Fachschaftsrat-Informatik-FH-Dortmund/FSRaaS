import { quickActionTargets } from './quickActions';
import { navAreas } from './navMap';

// SHELL-F-040: OS-Schnellzugriffe auf mindestens Stundenplan und Semesterticket.
// Die native Registrierung selbst ist geräteabhängig (Prüfprotokoll); hier wird
// die Ziel-Zuordnung geprüft.

describe('SHELL-F-040 Betriebssystem-Schnellzugriffe auf Stundenplan und Semesterticket', () => {
  it('bietet einen Schnellzugriff auf den Stundenplan', () => {
    const schedule = quickActionTargets.find((t) => t.id === 'schedule');
    expect(schedule?.href).toBe('/');
    expect(schedule?.titleKey).toBe('nav.schedule');
  });

  it('bietet einen Schnellzugriff auf das Semesterticket', () => {
    const ticket = quickActionTargets.find((t) => t.id === 'ticket');
    expect(ticket?.href).toBe('/more/ticket');
    expect(ticket?.titleKey).toBe('more.ticket');
  });

  it('jeder Schnellzugriff zeigt auf eine tatsächlich vorhandene Route', () => {
    const hrefs = new Set(navAreas.map((a) => a.href));
    for (const target of quickActionTargets) {
      expect(hrefs.has(target.href)).toBe(true);
    }
  });
});

describe('Betriebssystem-Schnellzugriff auf die Ticketansicht', () => {
  it('öffnet direkt die Ticketansicht unter „Mehr", deren Route die Ticketansicht ausliefert', () => {
    const ticket = quickActionTargets.find((t) => t.id === 'ticket');
    expect(ticket?.href).toBe('/more/ticket');
    // Route-Datei app/(tabs)/more/ticket.tsx ist ein reiner Re-Export (SHELL-F-050).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const route = require('../../app/(tabs)/more/ticket') as { default: unknown };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { TicketScreen } = require('@/areas/semester-ticket/screens/TicketScreen') as { TicketScreen: unknown };
    expect(route.default).toBe(TicketScreen);
  });
});
