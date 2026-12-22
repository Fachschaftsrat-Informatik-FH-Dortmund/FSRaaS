import { useQuery } from '@tanstack/react-query';

import type { components } from '@/api/generated/schema';
import ausgangsbestand from '@/areas/canteen/assets/stammdaten-ausgangsbestand.json';
import { gcTime, staleTime } from '@/cache/ttl';
import { api, unwrap } from '@/net/client';

// Requirement „Ferngepflegte Liste externer Links und Downloads": aus
// `GET /stammdaten` (API-F-230), kontofrei; Rückfall auf den mitgelieferten
// Ausgangsbestand wie bei den Mensen (API-F-235).

export type Link = components['schemas']['Link'];

export function useLinks() {
  const query = useQuery<Link[]>({
    queryKey: ['stammdaten', 'links'],
    staleTime: staleTime('stammdaten'),
    gcTime: gcTime('stammdaten'),
    queryFn: async () => unwrap(await api.GET('/stammdaten')).links,
  });

  // Ein leerer Ausgangsbestand ersetzt den Fehlerzustand nicht: „keine Links"
  // wäre sonst vom fehlenden Netz nicht zu unterscheiden.
  const rueckfall = ausgangsbestand.links as Link[];
  const istAusgangsbestand = query.isError && query.data === undefined && rueckfall.length > 0;
  return { query, istAusgangsbestand, rueckfall };
}
