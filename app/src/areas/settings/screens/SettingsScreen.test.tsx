/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laden die Testersatzmodule */
import { Linking, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { reloadAppAsync } from 'expo';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';

import i18n from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { readJson, clearAll } from '@/storage/kv';
import { __resetBenachrichtigungEinstellungForTest } from '@/areas/canteen/benachrichtigungEinstellung';
import { __resetPriceGroupForTest } from '@/areas/canteen/priceGroup';
import { __resetTicketHelligkeitForTest } from '@/areas/semester-ticket/helligkeitEinstellung';
import { useAuth } from '@/auth/AuthProvider';
import { ConsentProvider } from '@/consent/ConsentProvider';
import { writeConsent } from '@/consent/consentStore';
import { privacyPolicy } from '@/consent/privacyPolicy';
import { __hebeSchreibsperreAufFuerTest } from '@/storage/loeschsperre';
import { ThemeProvider, useTheme } from '@/theme';
import { SettingsScreen } from './SettingsScreen';

jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-file-system', () => require('@/areas/semester-ticket/testing/fakeFileSystem'));
jest.mock('expo-secure-store', () => require('@/areas/semester-ticket/testing/fakeSecureStore'));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));

const signOut = jest.fn(() => Promise.resolve());

beforeEach(async () => {
  __hebeSchreibsperreAufFuerTest();
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ status: 'signed-out', signOut });
  await clearAll();
  __resetPriceGroupForTest();
  __resetTicketHelligkeitForTest();
  __resetBenachrichtigungEinstellungForTest();
  await i18n.changeLanguage('de');
});

afterEach(async () => {
  await i18n.changeLanguage('de');
});

function SchemeProbe() {
  const { scheme } = useTheme();
  return <Text>probe:{scheme}</Text>;
}

function Harness() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <LanguageProvider>
          <ConsentProvider>
            <SchemeProbe />
            <SettingsScreen />
          </ConsentProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('SET-F-020 Wahl zwischen hellem, dunklem und systemabhängigem Erscheinungsbild', () => {
  it('bietet genau die drei Optionen an', () => {
    render(<Harness />);
    expect(screen.getByRole('radio', { name: 'System' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Hell' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Dunkel' })).toBeTruthy();
  });

  it('wirkt sofort und wird persistent gespeichert', async () => {
    render(<Harness />);
    expect(screen.getByText('probe:light')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Dunkel' }));

    await waitFor(() => expect(screen.getByText('probe:dark')).toBeTruthy());
    expect(await readJson('appearanceMode', 'system')).toBe('dark');
  });
});

describe('SET-F-160 Wahl der Startansicht inklusive „zuletzt genutzt"', () => {
  it('bietet die vier Tab-Bereiche und „zuletzt genutzt" an und speichert die Wahl', async () => {
    render(<Harness />);
    expect(screen.getByRole('radio', { name: 'Zuletzt genutzt' })).toBeTruthy();
    for (const name of ['Stundenplan', 'Mensaplan', 'News', 'Raumsuche']) {
      expect(screen.getByRole('radio', { name })).toBeTruthy();
    }

    fireEvent.press(screen.getByRole('radio', { name: 'News' }));
    await waitFor(async () => expect(await readJson('startView', 'schedule')).toBe('news'));
  });
});

describe('SET-F-180 / SET-F-190 Wahl der eigenen Preisgruppe, Voreinstellung Studierende', () => {
  it('bietet die drei Gruppen an, ist auf Studierende voreingestellt und speichert die Wahl', async () => {
    render(<Harness />);
    for (const name of ['Studierende', 'Mitarbeitende', 'Gäste']) {
      expect(screen.getByRole('radio', { name })).toBeTruthy();
    }
    expect(screen.getByRole('radio', { name: 'Studierende' }).props.accessibilityState.selected).toBe(
      true,
    );

    fireEvent.press(screen.getByRole('radio', { name: 'Mitarbeitende' }));
    await waitFor(async () => expect(await readJson('priceGroup', 'student')).toBe('staff'));
  });
});

describe('SET-F-100 Wahl der Oberflächensprache zwischen Deutsch und Englisch', () => {
  it('wechselt die angezeigte Sprache ohne Neustart und speichert die Wahl', async () => {
    render(<Harness />);
    expect(screen.getByText('Erscheinungsbild')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Englisch' }));

    await waitFor(() => expect(screen.getByText('Appearance')).toBeTruthy());
    expect(screen.queryByText('Erscheinungsbild')).toBeNull();
    expect(await readJson('uiLanguage', 'system')).toBe('en');
  });
});

describe('Erhöhte Bildschirmhelligkeit in der Ticketansicht', () => {
  it('ist voreingestellt an und speichert das Abschalten sofort', async () => {
    render(<Harness />);
    const schalter = screen.getByLabelText('Bildschirmhelligkeit in der Ticketansicht erhöhen');
    await waitFor(() => expect(schalter.props.value).toBe(true));

    fireEvent(schalter, 'valueChange', false);

    await waitFor(async () => expect(await readJson('ticketBrightness', true)).toBe(false));
    expect(screen.getByLabelText('Bildschirmhelligkeit in der Ticketansicht erhöhen').props.value).toBe(false);
  });
});

describe('Benachrichtigung über verfügbare Lieblingsgerichte ein-/ausschalten', () => {
  const NAME = 'Hinweis, wenn ein Lieblingsgericht angeboten wird';

  it('ist eingeschaltet voreingestellt und behält das Ausschalten', async () => {
    render(<Harness />);
    expect(screen.getByLabelText(NAME).props.value).toBe(true);

    fireEvent(screen.getByLabelText(NAME), 'valueChange', false);

    expect(screen.getByLabelText(NAME).props.value).toBe(false);
    await waitFor(async () => expect(await readJson('favoriteDishNotification', 'an')).toBe('aus'));
  });

  it('zeigt nach dem Neustart den gespeicherten Stand', async () => {
    await AsyncStorage.setItem('fb4:favoriteDishNotification', '"aus"');
    render(<Harness />);
    await waitFor(() => expect(screen.getByLabelText(NAME).props.value).toBe(false));
  });
});

describe('Version und Build-Nummer aus dem Build', () => {
  it('zeigt die Werte des installierten Builds', () => {
    render(<Harness />);
    expect(screen.getByText('Version: 0.2.0')).toBeTruthy();
    expect(screen.getByText('Build-Nummer: 4')).toBeTruthy();
  });

  it('sagt „nicht verfügbar", wenn kein installierter Build die Werte liefert', () => {
    const application = jest.requireMock('expo-application');
    const vorher = { ...application };
    application.nativeApplicationVersion = null;
    application.nativeBuildVersion = null;
    try {
      render(<Harness />);
      expect(screen.getByText('Version: nicht verfügbar')).toBeTruthy();
      expect(screen.getByText('Build-Nummer: nicht verfügbar')).toBeTruthy();
    } finally {
      Object.assign(application, vorher);
    }
  });
});

describe('Datenschutzerklärung und Einwilligungsstatus anzeigen', () => {
  it('zeigt Zeitpunkt und Fassung der erteilten Einwilligung', async () => {
    await writeConsent('accepted');
    render(<Harness />);
    expect(await screen.findByText(new RegExp(`^Einwilligung erteilt am .+, Fassung ${privacyPolicy.version}$`))).toBeTruthy();
  });

  it('sagt ohne Einwilligung, dass keine erteilt wurde, und verweist auf die Erklärung', async () => {
    const oeffnen = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<Harness />);
    expect(screen.getByText('Du hast keine Einwilligung erteilt.')).toBeTruthy();

    fireEvent.press(screen.getByRole('link', { name: 'Datenschutzerklärung öffnen' }));

    expect(oeffnen).toHaveBeenCalledWith(privacyPolicy.url);
    oeffnen.mockRestore();
  });
});

describe('Alle lokalen Daten löschen', () => {
  const ausloesen = () =>
    fireEvent.press(screen.getByRole('button', { name: 'Alle lokalen Daten löschen' }));

  it('nennt in der Rückfrage den Verlust und lässt beim Abbrechen alles stehen', async () => {
    await writeConsent('accepted');
    render(<Harness />);
    ausloesen();
    for (const teil of [/Stundenplan/, /• Semesterticket/, /angepinnte News/, /Anmeldung/]) {
      expect(screen.getByText(new RegExp(`Auf diesem Gerät gehen verloren[\\s\\S]*${teil.source}`))).toBeTruthy();
    }

    fireEvent.press(screen.getByRole('button', { name: 'Abbrechen' }));

    expect(await readJson('privacyPolicyConsent', null)).not.toBeNull();
    expect(reloadAppAsync).not.toHaveBeenCalled();
  });

  it('löscht nach Bestätigung, meldet ab und startet neu', async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: 'signed-in', signOut });
    await writeConsent('accepted');
    render(<Harness />);
    ausloesen();

    fireEvent.press(screen.getByRole('button', { name: 'Alles löschen' }));

    await waitFor(() => expect(reloadAppAsync).toHaveBeenCalled());
    expect(signOut).toHaveBeenCalled();
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('nennt den gescheiterten Teil, startet nicht selbst neu und bietet Wiederholen an', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (AsyncStorage.multiRemove as jest.Mock).mockRejectedValueOnce(new Error('voll'));
    await writeConsent('accepted');
    render(<Harness />);
    ausloesen();

    fireEvent.press(screen.getByRole('button', { name: 'Alles löschen' }));

    expect(await screen.findByText(/Nicht alles wurde gelöscht[\s\S]*übrige[n]? App-Daten/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'App neu starten' })).toBeTruthy();
    expect(reloadAppAsync).not.toHaveBeenCalled();
  });
});

describe('Ganze Zeile eines Schalters bedienbar', () => {
  it('ein Tipp auf die Beschriftung legt den Schalter um', () => {
    render(<Harness />);
    const beschriftung = i18n.t('settings.ticketBrightness');
    const vorher = screen.getByLabelText(beschriftung).props.value;

    fireEvent.press(screen.getByText(beschriftung));

    expect(screen.getByLabelText(beschriftung).props.value).toBe(!vorher);
  });
});
