import { render, screen, fireEvent } from '@testing-library/react-native';

import { BibliothekenScreen } from './BibliothekenScreen';

jest.mock('../assets/lizenzen.json', () => ({
  texte: ['Volltext der Lizenz'],
  pakete: [
    { name: 'mit-text', lizenz: 'MIT', texte: [0] },
    { name: 'ohne-text', lizenz: 'Apache-2.0', texte: [] },
  ],
}));

describe('Übersicht der verwendeten Open-Source-Bibliotheken', () => {
  it('listet Name und Lizenz und klappt den Lizenztext auf', () => {
    render(<BibliothekenScreen />);
    expect(screen.queryByText('Volltext der Lizenz')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'mit-text, MIT' }));

    expect(screen.getByText('Volltext der Lizenz')).toBeTruthy();
  });

  it('erfindet für ein Paket ohne Lizenztext nichts', () => {
    render(<BibliothekenScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'ohne-text, Apache-2.0' }));

    expect(screen.getByText('Das Paket enthält keinen Lizenztext.')).toBeTruthy();
  });
});
