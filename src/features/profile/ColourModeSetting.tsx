import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { PALETTES, type Palette } from '@/theme/palette';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** A tiny page in a scheme’s own colours: a heading, a line and the coral action. */
function Preview({ palette }: { palette: Palette }) {
  return (
    <View style={[styles.page, { backgroundColor: palette.background }]}>
      <View style={[styles.heading, { backgroundColor: palette.textPrimary }]} />
      <View style={[styles.line, { backgroundColor: palette.textMuted }]} />
      <View style={[styles.action, { backgroundColor: theme.colors.coral }]} />
    </View>
  );
}

/** The colour mode, chosen from three pictures: the phone’s own (half and half), light and dark. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Colour mode">
      <Text style={styles.title}>Colour mode</Text>
      <View style={styles.row}>
        {OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label} colour mode`}
              accessibilityState={{ selected, checked: selected }}
              style={withPressed(styles.option)}
            >
              <View style={[styles.frame, selected && styles.frameSelected]}>
                {option.value === 'system' ? (
                  <LinearGradient
                    colors={[PALETTES.light.background, PALETTES.dark.background]}
                    locations={[0.5, 0.5]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0.3 }}
                    style={styles.page}
                  >
                    <View style={[styles.heading, { backgroundColor: PALETTES.light.textMuted }]} />
                    <View style={[styles.line, { backgroundColor: PALETTES.light.textMuted }]} />
                    <View style={[styles.action, { backgroundColor: theme.colors.coral }]} />
                  </LinearGradient>
                ) : (
                  <Preview palette={PALETTES[option.value]} />
                )}
              </View>
              <Text style={[styles.label, selected && styles.labelSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 6 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
      paddingHorizontal: 14,
      paddingTop: 8,
    },
    option: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
    frame: {
      alignSelf: 'stretch',
      borderRadius: 14,
      borderWidth: 2,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    frameSelected: { borderColor: theme.colors.link },
    page: { height: 34, paddingVertical: 6, paddingHorizontal: 8, gap: 3 },
    heading: { width: '60%', height: 4, borderRadius: 2 },
    line: { width: '85%', height: 4, borderRadius: 2, opacity: 0.45 },
    action: { width: 22, height: 4, borderRadius: 2 },
    label: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textPrimary },
    labelSelected: { fontFamily: theme.font.bodyBold },
  })
);
