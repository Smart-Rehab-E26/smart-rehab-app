import { useEffect } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/hooks/use-theme';

const NumberLabel = Animated.createAnimatedComponent(TextInput);

/** Interpolate only the readout, on the UI thread. Start at the first available sample. */
export function AngleReadout({ degrees }: { degrees: number }) {
  const theme = useTheme();
  const displayed = useSharedValue(degrees);

  useEffect(() => {
    // Linear easing keeps frequent retargets moving without spring overshoot.
    displayed.set(withTiming(degrees, { duration: 85, easing: Easing.linear }));
  }, [degrees, displayed]);

  const animatedProps = useAnimatedProps(() => {
    const text = `${Math.round(displayed.get())}°`;
    return { text, defaultValue: text };
  });

  return (
    <NumberLabel
      animatedProps={animatedProps}
      editable={false}
      focusable={false}
      pointerEvents="none"
      underlineColorAndroid="transparent"
      accessibilityRole="text"
      accessibilityLabel={`Knee angle ${Math.round(degrees)} degrees`}
      style={[styles.number, { color: theme.text }]}
    />
  );
}

const styles = StyleSheet.create({
  number: {
    width: '100%', padding: 0, margin: 0, borderWidth: 0,
    fontSize: 44, fontWeight: '800', lineHeight: 56,
    fontVariant: ['tabular-nums'], textAlign: 'center', includeFontPadding: false,
  },
});
