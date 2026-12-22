import { useQuery } from '@tanstack/react-query';

import { gcTime, staleTime } from '@/cache/ttl';
import { api, unwrap } from '@/net/client';
import type { Bildausschnitt } from './ausschnitt';

// Requirement „Serverseitig gepflegter Bildausschnitt" (Capability
// `semester-ticket`): einziger Serverbezug des Bereichs, kontofrei aus
// `GET /stammdaten` (API-F-230). Das Ticket selbst geht nie ans Backend
// (Capability `backend-and-api`, „Verzicht auf serverseitige Speicherung von
// Semesterticket-Daten"). Ohne Netz und ohne Zwischenspeicher bleibt der
// Ausschnitt `undefined`; die Anzeige zeigt dann das ganze Ticket.

export function useTicketAusschnitt() {
  return useQuery({
    queryKey: ['stammdaten', 'ticketBildausschnitt'],
    staleTime: staleTime('stammdaten'),
    gcTime: gcTime('stammdaten'),
    queryFn: async (): Promise<Bildausschnitt | null> =>
      unwrap(await api.GET('/stammdaten')).ticketBildausschnitt ?? null,
  });
}
