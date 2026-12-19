import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { saveProfile, type OperatedSide, type PatientProfile } from '@/db/repository';
import { useProfile } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { useUser } from '@/hooks/use-user';
import { defaultProfile, validateProfile } from '@/stats/treatment';

export default function EditProfileScreen() {
  const { data, loading } = useProfile();
  const userId = useUser().id;
  if (loading) return <ThemedView style={styles.flex} />;
  return <ProfileForm initial={data ?? defaultProfile(userId)} />;
}

function ProfileForm({ initial }: { initial: PatientProfile }) {
  const db = useSQLiteContext();
  const [profile, setProfile] = useState(initial);
  const [targetText, setTargetText] = useState(String(initial.targetFlexion));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (patch: Partial<PatientProfile>) => setProfile((p) => ({ ...p, ...patch }));

  async function handleSave() {
    const next = { ...profile, surgeryDate: profile.surgeryDate?.trim() || null, targetFlexion: Number(targetText) };
    const problem = validateProfile(next);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await saveProfile(db, next);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemedView style={styles.flex}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label="Recovering from">
            <Input value={profile.condition} onChangeText={(condition) => update({ condition })} />
          </Field>

          <Field label="Operated knee">
            <View style={styles.segmented}>
              {(['left', 'right'] as OperatedSide[]).map((side) => (
                <SideOption
                  key={side}
                  side={side}
                  selected={profile.operatedSide === side}
                  onPress={() => update({ operatedSide: side })}
                />
              ))}
            </View>
          </Field>

          <Field label="Surgery date (optional)" hint="YYYY-MM-DD">
            <Input
              value={profile.surgeryDate ?? ''}
              onChangeText={(surgeryDate) => update({ surgeryDate })}
              placeholder="2026-11-02"
            />
          </Field>

          <Field label="Treatment starts" hint="YYYY-MM-DD">
            <Input value={profile.treatmentStart} onChangeText={(treatmentStart) => update({ treatmentStart })} />
          </Field>

          <Field label="Treatment ends" hint="YYYY-MM-DD">
            <Input value={profile.treatmentEnd} onChangeText={(treatmentEnd) => update({ treatmentEnd })} />
          </Field>

          <Field label="Target knee bend (°)" hint="Agreed with your physiotherapist">
            <Input value={targetText} onChangeText={setTargetText} keyboardType="number-pad" />
          </Field>

          {error && (
            <ThemedText accessibilityRole="alert" style={styles.error}>
              {error}
            </ThemedText>
          )}

          <Button title={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => void handleSave()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      {children}
      {hint && (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      )}
    </View>
  );
}

function Input(props: ComponentProps<typeof TextInput>) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={props.placeholder}
      autoCorrect={false}
      placeholderTextColor={theme.textSecondary}
      style={[
        styles.input,
        { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected, color: theme.text },
      ]}
      {...props}
    />
  );
}

function SideOption({ side, selected, onPress }: { side: OperatedSide; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.option, { backgroundColor: selected ? Brand.primary : theme.backgroundElement }]}>
      <ThemedText type="smallBold" style={selected && styles.optionSelected}>
        {side === 'left' ? 'Left' : 'Right'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: Spacing.three,
    padding: Spacing.four,
  },
  field: {
    gap: Spacing.one,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
  },
  segmented: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  option: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    justifyContent: 'center',
    minHeight: 52,
  },
  optionSelected: {
    color: '#FFFFFF',
  },
  error: {
    color: Brand.danger,
  },
});
