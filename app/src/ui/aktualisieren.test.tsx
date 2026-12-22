import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { RefreshControl, ScrollView } from 'react-native';

import { ThemeProvider } from '@/theme';
import { useAktualisieren } from './aktualisieren';

let fertig: () => void;
const laden = jest.fn(() => new Promise<void>((r) => (fertig = r)));

function Probe() {
  const { refreshControl, knopf } = useAktualisieren(laden);
  return (
    <ScrollView refreshControl={refreshControl}>{knopf}</ScrollView>
  );
}

const zeige = () =>
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
const anzeiger = () => screen.UNSAFE_getByType(RefreshControl);

beforeEach(() => jest.clearAllMocks());
afterEach(() => onlineManager.setOnline(true));

describe('Manuelle Aktualisierungsgeste für abrufbare entfernte Daten', () => {
  it('zeigt den Anzeiger nach dem Ziehen, bis das Laden endet', async () => {
    zeige();
    expect(anzeiger().props.refreshing).toBe(false);

    fireEvent(anzeiger(), 'refresh');
    expect(laden).toHaveBeenCalled();
    expect(anzeiger().props.refreshing).toBe(true);

    await act(async () => fertig());
    expect(anzeiger().props.refreshing).toBe(false);
  });

  it('lädt über die sichtbare Aktion, ohne den Anzeiger der Geste zu zeigen', () => {
    zeige();
    fireEvent.press(screen.getByText('Aktualisieren'));

    expect(laden).toHaveBeenCalled();
    expect(anzeiger().props.refreshing).toBe(false);
  });

  it('lässt den Anzeiger ohne Netz aus, statt ihn endlos zu zeigen', () => {
    onlineManager.setOnline(false);
    zeige();
    fireEvent(anzeiger(), 'refresh');

    expect(anzeiger().props.refreshing).toBe(false);
  });
});
