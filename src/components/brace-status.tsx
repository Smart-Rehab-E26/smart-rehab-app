import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useBrace, useLatestRecord, type BraceStatus } from '@/ble/brace-context';
import type { BraceFlags } from '@/ble/protocol';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';

const statusText: Record<BraceStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  disconnected: 'Disconnected',
};

const statusColor: Record<BraceStatus, string> = {
  connected: Brand.success,
  connecting: Brand.warning,
  reconnecting: Brand.warning,
  disconnected: Brand.danger,
};

export function BraceStatusDot() {
  const { status } = useBrace();
  return (
    <View style={styles.status} accessibilityLabel={`Brace ${statusText[status]}`}>
      <View style={[styles.dot, { backgroundColor: statusColor[status] }]} />
      <ThemedText type="small" themeColor="textSecondary">
        {statusText[status]}
      </ThemedText>
    </View>
  );
}

export function SensorHealth({ flags }: { flags: BraceFlags }) {
  const items = [
    { label: 'IMU 1', ok: flags.imu1Ok },
    { label: 'IMU 2', ok: flags.imu2Ok },
    { label: 'Angle', ok: flags.potOk },
  ];
  return (
    <View style={styles.health}>
      {items.map((item) => (
        <View
          key={item.label}
          style={styles.status}
          accessibilityLabel={`${item.label} sensor ${item.ok ? 'working' : 'not working'}`}>
          <View style={[styles.dot, { backgroundColor: item.ok ? Brand.success : Brand.danger }]} />
          <ThemedText type="small">{item.label}</ThemedText>
        </View>
      ))}
    </View>
  );
}

/** Profile card: brace connection state and the way into the brace screen. */
export function BraceCard() {
  const brace = useBrace();
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Smart brace</ThemedText>
      {brace.brace ? (
        <>
          <ThemedText>{brace.brace.name}</ThemedText>
          <BraceStatusDot />
          {brace.status === 'connected' && <LiveHealth />}
          <Button title="Manage brace" variant="secondary" onPress={() => router.push('/profile/brace')} />
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            No brace connected.
          </ThemedText>
          <Button title="Connect brace" onPress={() => router.push('/profile/brace')} />
        </>
      )}
    </ThemedView>
  );
}

function LiveHealth() {
  const record = useLatestRecord(500);
  return record ? <SensorHealth flags={record.flags} /> : null;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  status: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one + 2,
  },
  dot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  health: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
});
