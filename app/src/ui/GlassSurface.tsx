import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View, type ViewProps } from 'react-native';
import { GlassView, isLiquidGlassAvailable, type GlassStyle } from 'expo-glass-effect';

import { logError } from '@/errors/AppError';
import { useTheme } from '@/theme';

function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch((error) => logError('a11y.reduceTransparency', error));

    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return reduced;
}

export interface GlassSurfaceProps extends ViewProps {
  /** Glas-Variante unter iOS 26+. Standard ist `regular`. */
  glassStyle?: Exclude<GlassStyle, 'none'>;
  /** Berührbare Steuerelemente erhalten unter iOS die interaktive Glas-Reaktion. */
  interactive?: boolean;
  /** Optionale Einfärbung des Glases (sparsam für Akzente nutzen). */
  tintColor?: string;
  /** Hintergrundfarbe im opaken Rückfall (Standard: `colors.surface`). */
  fallbackBackground?: string;
  /** Zeigt im opaken Rückfall einen Rahmen (`colors.border`). */
  bordered?: boolean;
}

/** Liefert `true`, sobald natives Liquid Glass auf iOS tatsächlich aktiv ist. */
export function useLiquidGlassActive(): boolean {
  const reduceTransparency = useReduceTransparency();
  return Platform.OS === 'ios' && isLiquidGlassAvailable() && !reduceTransparency;
}

/**
 * Zentrale Fläche für Bedien-Chrome (Requirement „Plattformübliche iOS-Oberfläche
 * mit Liquid Glass"): nutzt auf iOS 26+ natives Liquid Glass (`GlassView`) und
 * fällt bei „Transparenz reduzieren", älterem iOS, Android und Web auf eine
 * opake Fläche aus dem Farbsystem zurück.
 */
export function GlassSurface({
  children,
  style,
  glassStyle = 'regular',
  interactive = false,
  tintColor,
  fallbackBackground,
  bordered = false,
  ...rest
}: GlassSurfaceProps) {
  const { scheme, colors } = useTheme();
  const useGlass = useLiquidGlassActive();

  if (useGlass) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        isInteractive={interactive}
        tintColor={tintColor}
        colorScheme={scheme}
        style={style}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        { backgroundColor: fallbackBackground ?? colors.surface },
        bordered && { borderWidth: 1, borderColor: colors.border },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
