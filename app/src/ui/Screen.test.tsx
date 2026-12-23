import { cleanup, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ThemeProvider } from '@/theme';
import { Screen } from './Screen';

jest.mock('react-native-safe-area-context', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: (props: object) => React.createElement(View, { ...props, testID: 'rand' }) };
});

afterEach(cleanup);

const zeige = (ohneKopfzeile?: boolean) =>
  render(
    <ThemeProvider>
      <Screen ohneKopfzeile={ohneKopfzeile}>
        <Text>Inhalt</Text>
      </Screen>
    </ThemeProvider>,
  );

describe('Bildschirmtitel entsprechend dem Einstiegspunkt', () => {
  it('unter einer Kopfzeile entsteht kein zweiter Sicherheitsabstand', () => {
    zeige();
    expect(screen.getByTestId('rand').props.edges).not.toContain('top');
  });

  it('ohne Kopfzeile bleibt der Abstand zur Statusleiste', () => {
    zeige(true);
    expect(screen.getByTestId('rand').props.edges).toContain('top');
  });
});
