import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useBrace, useLatestRecord } from '@/ble/brace-context';
import { BraceStatusDot, SensorHealth } from '@/components/brace-status';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function BraceScreen() {
  const brace = useBrace();
  const theme = useTheme();
  const connected = brace.status === 'connected';

  return (
    <ThemedView style={styles.flex}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {brace.brace && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{brace.brace.name}</ThemedText>
                <BraceStatusDot />
              </View>
            </View>
            {brace.info && (
              <ThemedText type="small" themeColor="textSecondary">
                Firmware {brace.info.firmware} · data format v{brace.info.formatVersion} · {brace.info.sampleRateHz} Hz
              </ThemedText>
            )}
            {connected && <LivePreview />}
            {brace.syncError && (
              <ThemedText accessibilityRole="alert" style={styles.error}>{brace.syncError}</ThemedText>
            )}
            <View style={styles.buttons}>
              {connected || brace.status === 'reconnecting' || brace.status === 'connecting' ? (
                <Button title="Disconnect" variant="secondary" style={styles.flex} onPress={() => void brace.disconnect()} />
              ) : (
                <Button
                  title="Reconnect"
                  style={styles.flex}
                  onPress={() =>
                    brace.brace!.kind === 'ble'
                      ? void brace.connect({ id: brace.brace!.id, name: brace.brace!.name, rssi: null })
                      : void brace.startSimulator(brace.brace!.kind)
                  }
                />
              )}
              <Button title="Forget" variant="secondary" style={styles.flex} onPress={() => void brace.forget()} />
            </View>
          </ThemedView>
        )}

        {brace.error && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText accessibilityRole="alert" style={styles.error}>
              {brace.error}
            </ThemedText>
            {brace.error.includes('Settings') && (
              <Button title="Open settings" variant="secondary" onPress={() => void Linking.openSettings()} />
            )}
          </ThemedView>
        )}

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">Find your brace</ThemedText>
          {brace.bluetoothAvailable ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Switch the brace on and keep it close to your phone.
              </ThemedText>
              <Button
                title={brace.scanning ? 'Searching…' : 'Search for brace'}
                disabled={brace.scanning}
                onPress={() => void brace.scan()}
              />
              {brace.found.map((device) => (
                <Pressable
                  key={device.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Connect to ${device.name}`}
                  onPress={() => void brace.connect(device)}
                  style={({ pressed }) => [
                    styles.device,
                    { backgroundColor: theme.backgroundSelected },
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{device.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {signalLabel(device.rssi)}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" style={{ color: Brand.primary }}>
                    Connect
                  </ThemedText>
                </Pressable>
              ))}
              {!brace.scanning && brace.found.length === 0 && (
                <ThemedText type="small" themeColor="textSecondary">
                  No brace found yet.
                </ThemedText>
              )}
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {Platform.OS === 'web'
                ? 'Bluetooth is not available in the browser. Use the demo brace below.'
                : 'Bluetooth needs a development build of the app (it does not work in Expo Go). Use the demo brace below.'}
            </ThemedText>
          )}
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">Demo brace</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Try the app without hardware. The replay plays back data recorded from the real brace.
          </ThemedText>
          <View style={styles.buttons}>
            <Button
              title="Simulated"
              variant="secondary"
              style={styles.flex}
              onPress={() => void brace.startSimulator('simulated')}
            />
            <Button
              title="Replay"
              variant="secondary"
              style={styles.flex}
              onPress={() => void brace.startSimulator('replay')}
            />
          </View>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

function LivePreview() {
  const record = useLatestRecord(100);
  if (!record) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Waiting for data…
      </ThemedText>
    );
  }
  return (
    <View style={styles.preview}>
      <ThemedText style={styles.angle} accessibilityLabel={`Knee angle ${Math.round(record.potAngle)} degrees`}>
        {Math.round(record.potAngle)}°
      </ThemedText>
      <SensorHealth flags={record.flags} />
    </View>
  );
}

function signalLabel(rssi: number | null) {
  if (rssi === null) return 'Signal unknown';
  if (rssi > -60) return 'Strong signal';
  if (rssi > -80) return 'Good signal';
  return 'Weak signal, move closer';
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: Spacing.three,
    padding: Spacing.four,
  },
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  device: {
    alignItems: 'center',
    borderRadius: 12,
    flexDirection: 'row',
    minHeight: 56,
    paddingHorizontal: Spacing.three,
  },
  pressed: {
    opacity: 0.7,
  },
  preview: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  angle: {
    fontSize: 40,
    fontWeight: '800',
    lineHeight: 48,
  },
  error: {
    color: Brand.danger,
  },
});
