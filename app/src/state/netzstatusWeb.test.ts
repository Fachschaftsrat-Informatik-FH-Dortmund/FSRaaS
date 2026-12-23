// Die Erreichbarkeitsprüfung der Bibliothek bleibt echt, ersetzt ist nur `fetch`.
import type { NetInfoConfiguration } from '@react-native-community/netinfo';
import { Platform } from 'react-native';

const { default: webVorgaben } = jest.requireActual<{ default: NetInfoConfiguration }>(
  '@react-native-community/netinfo/src/internal/defaultConfiguration.web',
);
const { default: Erreichbarkeit } = jest.requireActual<{
  default: new (
    c: NetInfoConfiguration,
    melde: (erreichbar: boolean | null | undefined) => void,
  ) => { update: (s: object) => void; tearDown: () => void };
}>('@react-native-community/netinfo/src/internal/internetReachability');

/** Lädt queryClient für die Plattform und liefert dessen Aufrufe von NetInfo.configure. */
function einstellungen(os: typeof Platform.OS): Partial<NetInfoConfiguration>[] {
  const configure = jest.fn();
  jest.isolateModules(() => {
    jest.doMock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: { configure, addEventListener: () => () => {} },
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('react-native') as typeof import('react-native')).Platform.OS = os;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./queryClient');
  });
  return configure.mock.calls.map(([c]) => c as Partial<NetInfoConfiguration>);
}

describe('Netzstatus im Web unter einem Unterpfad', () => {
  const vorherBasis = process.env.EXPO_BASE_URL;
  const vorherOs = Platform.OS;

  beforeEach(() => {
    process.env.EXPO_BASE_URL = '/admin';
  });

  afterEach(() => {
    if (vorherBasis === undefined) delete process.env.EXPO_BASE_URL;
    else process.env.EXPO_BASE_URL = vorherBasis;
    Platform.OS = vorherOs;
    jest.restoreAllMocks();
  });

  it('gilt als verbunden, obwohl die Wurzel des Hosts 404 liefert', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (ziel) => ({ status: ziel === '/admin/' ? 200 : 404 }) as Response);
    const gemeldet: unknown[] = [];
    const pruefung = new Erreichbarkeit(Object.assign({}, webVorgaben, ...einstellungen('web')), (e) =>
      gemeldet.push(e),
    );
    try {
      pruefung.update({ isConnected: true });
      await new Promise((fertig) => setTimeout(fertig, 0));
    } finally {
      pruefung.tearDown();
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(gemeldet).toEqual([null, true]);
  });

  it('lässt die Prüfung in der App unverändert', () => {
    expect(einstellungen('android')).toEqual([]);
  });
});
