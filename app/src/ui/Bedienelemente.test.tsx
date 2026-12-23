import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { lightColors, ThemeProvider } from '@/theme';
import { Eingabefeld, SchaltZeile } from './Bedienelemente';

afterEach(cleanup);

describe('Ganze Zeile eines Schalters bedienbar', () => {
  it('ein Tipp auf die Beschriftung schaltet um, vorgelesen wird nur der Schalter', () => {
    const umschalten = jest.fn();
    render(
      <ThemeProvider>
        <SchaltZeile label="Hauptmensa" value={false} onValueChange={umschalten} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByText('Hauptmensa'));
    expect(umschalten).toHaveBeenCalledWith(true);
    expect(screen.getAllByLabelText('Hauptmensa')).toHaveLength(1);
  });

  it('eine gesperrte Zeile reagiert nicht', () => {
    const umschalten = jest.fn();
    render(
      <ThemeProvider>
        <SchaltZeile label="Hauptmensa" value={false} onValueChange={umschalten} disabled />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByText('Hauptmensa'));
    expect(umschalten).not.toHaveBeenCalled();
  });
});

describe('Eingabehinweise von Eingaben unterscheidbar', () => {
  it('Platzhalter ist gedämpft, der Wert in Textfarbe', () => {
    render(
      <ThemeProvider>
        <Eingabefeld accessibilityLabel="Gruppe" placeholder="C8" />
      </ThemeProvider>,
    );
    const feld = screen.getByLabelText('Gruppe');
    expect(feld.props.placeholderTextColor).toBe(lightColors.textMuted);
    expect(feld).toHaveStyle({ color: lightColors.text });
  });
});
