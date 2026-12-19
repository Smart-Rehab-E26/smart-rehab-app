import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand } from '@/constants/theme';

export function VoiceToggle({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Switch
        accessibilityLabel="Count reps aloud"
        value={enabled}
        onValueChange={onChange}
        trackColor={{ true: Brand.primary }}
        thumbColor="#FFFFFF"
      />
      <ThemedText type="smallBold">Count aloud</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
});
