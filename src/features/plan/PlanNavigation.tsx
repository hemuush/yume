import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

export type PlanTab = 'overview' | 'upcoming' | 'money' | 'debt';
export const PLAN_TABS: { label: string; value: PlanTab }[] = [
  { label: 'Forecast', value: 'overview' },
  { label: 'Bills', value: 'upcoming' },
];

/** The bills screen's two parts. Budgets, goals, investments and loans are their own screens. */
export function PlanNavigation({ value, onChange }: { value: PlanTab; onChange: (value: PlanTab) => void }) {
  const stacked = useStacked();
  const rows = stacked ? [PLAN_TABS] : [PLAN_TABS];
  return (
    <View accessibilityRole="tablist" style={styles.track}>
      {rows.map((row) => (
        <View key={row[0].value} style={styles.row}>
          {row.map((tab) => {
            const selected = value === tab.value;
            return (
              <Pressable
                key={tab.value}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  haptics.tap();
                  onChange(tab.value);
                }}
                style={withPressed([styles.tab, selected && styles.activeTab])}
              >
                <Text style={[styles.label, selected && styles.selected]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    track: {
      gap: 6,
    },
    row: { flexDirection: 'row', gap: 6 },
    activeTab: { backgroundColor: theme.colors.action, borderColor: theme.colors.ink },
    tab: {
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      flex: 1,
      minWidth: 0,
      minHeight: theme.accessibility.minTouchTarget,
      paddingHorizontal: 3,
      paddingVertical: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      textAlign: 'center',
      color: theme.colors.home.secondaryText,
    },
    selected: { color: theme.colors.onInk },
  })
);
