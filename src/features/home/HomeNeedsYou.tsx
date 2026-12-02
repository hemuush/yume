import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { softTint } from '@/components/softTint';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { NeedsYouItem } from './needsYou';
import { NEEDS_TONE } from './needsTone';
import { ACTION_ICON, ACTION_VERB } from './NeedsYouRow';
import { openNeedsYouItem } from './openNeedsYou';

/** How many of the most pressing items Home shows; the rest are one tap away under the bell. */
export const HOME_NEEDS_ROWS = 2;

/**
 * The most pressing things that need you (the bell's list, most urgent first), on Home itself so they can be acted on
 * without opening Alerts: each row says what it is and offers its one action. "See all" opens the full list, where an
 * item can also be dismissed or snoozed. Nothing needing you shows nothing.
 */
export const HomeNeedsYou = memo(function HomeNeedsYou({ items }: { items: readonly NeedsYouItem[] }) {
  if (items.length === 0) return null;
  const shown = items.slice(0, HOME_NEEDS_ROWS);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Needs you
        </Text>
        <Pressable
          onPress={() => router.push('/notifications')}
          accessibilityRole="button"
          accessibilityLabel={`See all ${items.length} things that need you`}
          hitSlop={8}
          style={withPressed(styles.seeAll)}
        >
          <Text style={styles.seeAllText}>
            {items.length > shown.length ? `See all ${items.length}` : 'See all'}
          </Text>
        </Pressable>
      </View>
      {shown.map((item, i) => {
        const tone = NEEDS_TONE[item.tone];
        const icon = ACTION_ICON[item.action] ?? tone.icon;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              haptics.tap();
              openNeedsYouItem(item);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}. ${item.detail}. ${ACTION_VERB[item.action]}`}
            style={withPressed([styles.row, i > 0 && styles.rowDivider])}
          >
            <View style={[styles.icon, { backgroundColor: softTint(tone.color, 0.16) }]}>
              <Feather name={icon} size={17} color={tone.color} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.detail, item.tone === 'urgent' && styles.detailUrgent]} numberOfLines={2}>
                {item.detail}
              </Text>
            </View>
            <View style={styles.verb}>
              <Text style={styles.verbText}>{ACTION_VERB[item.action]}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 14,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      paddingHorizontal: 14,
      paddingTop: 6,
      paddingBottom: 4,
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: theme.colors.home.secondaryText,
    },
    seeAll: { minHeight: 36, justifyContent: 'center' },
    seeAllText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.home.edge },
    icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, minWidth: 0 },
    rowTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.ink },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 12.5,
      lineHeight: 17,
      color: theme.colors.home.secondaryText,
    },
    detailUrgent: { color: theme.colors.expenseText },
    verb: {
      minHeight: 34,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.action,
      justifyContent: 'center',
    },
    verbText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
  })
);
