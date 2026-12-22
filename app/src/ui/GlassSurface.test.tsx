import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';
import { render, screen, waitFor } from '@testing-library/react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';

import { clearAll, writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { darkColors, lightColors } from '@/theme/tokens';
import { GlassSurface } from './GlassSurface';

const mockGlassAvailable = isLiquidGlassAvailable as jest.Mock;
const mockReduceTransparency = AccessibilityInfo.isReduceTransparencyEnabled as jest.Mock;

beforeEach(async () => {
  await clearAll();
  jest.replaceProperty(Platform, 'OS', 'ios');
  mockGlassAvailable.mockReturnValue(true);
  mockReduceTransparency.mockResolvedValue(false);
});

describe('Plattformübliche iOS-Oberfläche mit Liquid Glass', () => {
  it('nutzt auf iOS mit verfügbarer Schnittstelle natives GlassView im wirksamen Farbschema', async () => {
    await writeJson('appearanceMode', 'dark');
    render(
      <ThemeProvider>
        <GlassSurface interactive bordered testID="glas">
          <Text>Inhalt</Text>
        </GlassSurface>
      </ThemeProvider>,
    );

    await waitFor(() => {
      const glass = screen.UNSAFE_getByType(GlassView);
      expect(glass.props.colorScheme).toBe('dark');
      expect(glass.props.isInteractive).toBe(true);
      expect(glass.props.glassEffectStyle).toBe('regular');
    });
  });

  it('fällt bei aktivierter Einstellung „Transparenz reduzieren" auf eine opake Fläche zurück', async () => {
    mockReduceTransparency.mockResolvedValue(true);
    render(
      <GlassSurface bordered testID="glas">
        <Text>Inhalt</Text>
      </GlassSurface>,
    );

    await waitFor(() => {
      expect(screen.UNSAFE_queryByType(GlassView)).toBeNull();
    });
    const view = screen.getByTestId('glas');
    expect(StyleSheet.flatten(view.props.style)).toMatchObject({
      backgroundColor: lightColors.surface,
      borderColor: lightColors.border,
    });
  });

  it('fällt auf Android oder ohne Liquid-Glass-Unterstützung auf opake Flächen zurück', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockGlassAvailable.mockReturnValue(false);
    render(
      <GlassSurface testID="glas">
        <Text>Inhalt</Text>
      </GlassSurface>,
    );

    expect(screen.UNSAFE_queryByType(GlassView)).toBeNull();
    const view = screen.getByTestId('glas');
    expect(view.type).toBe('View');
    expect(StyleSheet.flatten(view.props.style)).toMatchObject({
      backgroundColor: lightColors.surface,
    });
  });

  it('nutzt im dunklen Modus ohne Liquid Glass die dunkle Oberflächenfarbe', async () => {
    mockGlassAvailable.mockReturnValue(false);
    await writeJson('appearanceMode', 'dark');
    render(
      <ThemeProvider>
        <GlassSurface testID="glas">
          <Text>Inhalt</Text>
        </GlassSurface>
      </ThemeProvider>,
    );

    await waitFor(() => {
      const view = screen.getByTestId('glas');
      expect(StyleSheet.flatten(view.props.style)).toMatchObject({
        backgroundColor: darkColors.surface,
      });
    });
  });
});
