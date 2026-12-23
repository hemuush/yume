import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { GoalRing } from '@/components/GoalRing';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { CATEGORY_COLOR_PALETTE, theme } from '@/constants/theme';
import { emptyFill } from '@/features/budgets/LevelTile';
import { homeInk } from '@/features/home/homeInk';
import { blockFill, categoryTone } from '@/lib/categoryTone';
import { shade } from '@/lib/color';
import { goalLook } from '@/lib/goalLook';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { SavingsGoal } from '@/types';
import type { ShortAccount } from './goalFigures';

/** Home's goal ring round an icon in the same colour. Decorative: the row says the share in words. */
export function IconRing({ icon, color, percent }: { icon: string; color: string; percent: number }) {
  return (
    <GoalRing percent={percent} color={shade(color, 54, -8)} size={40}>
      <CategoryGlyph name={icon} size={17} color={categoryTone(color)?.glyph ?? theme.colors.ink} />
    </GoalRing>
  );
}

/** Accounts that hold less than is set aside in them: the saved figures below count money that isn't there. */
export function ShortAccountRows({
  accounts,
  onOpen,
}: {
  accounts: { account: ShortAccount; goals: SavingsGoal[] }[];
  onOpen: (goal: SavingsGoal) => void;
}) {
  if (accounts.length === 0) return null;
  return (
    <View style={[styles.list, styles.warn]}>
      {accounts.map(({ account, goals }, i) => {
        const title = `${account.name} is ${formatMoney(account.shortMinor)} short`;
        const detail =
          goals.length === 1
            ? `${goals[0].name} isn’t fully covered`
            : `${goals.length} goals there aren’t fully covered`;
        return (
          <Pressable
            key={account.id}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${detail}`}
            onPress={() => onOpen(goals[0])}
            style={withPressed([styles.row, i > 0 && styles.divider])}
          >
            <Feather name="alert-triangle" size={18} color={theme.colors.expenseText} />
            <View style={styles.main}>
              <Text style={styles.name}>{title}</Text>
              <Text style={styles.detail}>{detail}</Text>
            </View>
            <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** The goals already reached, as slim rows under the tiles, each with Archive. */
export function ReachedGoals({
  goals,
  onOpen,
  onArchive,
}: {
  goals: SavingsGoal[];
  onOpen: (goal: SavingsGoal) => void;
  onArchive: (goal: SavingsGoal) => void;
}) {
  if (goals.length === 0) return null;
  return (
    <>
      <Text style={styles.heading}>Reached</Text>
      <View style={styles.list}>
        {goals.map((goal, i) => {
          const saved = `${formatMoney(goal.currentAmountMinor)} saved`;
          return (
            <View key={goal.id} style={[styles.row, i > 0 && styles.divider]}>
              <Pressable
                testID="goal-card"
                accessibilityRole="button"
                accessibilityLabel={`${goal.name}. ${saved}. Reached`}
                onPress={() => onOpen(goal)}
                style={withPressed(styles.open)}
              >
                <IconRing {...goalLook(goal)} percent={100} />
                <View style={styles.main}>
                  <Text style={styles.name} numberOfLines={1}>
                    {goal.name}
                  </Text>
                  <Text style={styles.detail}>{saved}</Text>
                </View>
              </Pressable>
              <ScaleButton
                accessibilityRole="button"
                accessibilityLabel={`Archive ${goal.name}`}
                hitSlop={6}
                onPress={() => onArchive(goal)}
                style={styles.chip}
              >
                <Text style={styles.chipText}>Archive</Text>
              </ScaleButton>
            </View>
          );
        })}
      </View>
    </>
  );
}

const STARTERS = [
  ['A trip', 'palm-tree', 0],
  ['Emergency fund', 'umbrella', 1],
  ['A gadget', 'laptop', 4],
  ['Something else', 'bullseye-arrow', 2],
] as const;

/** Before the first goal: four things people save for. Each opens the form with its name, icon and colour filled in. */
export function GoalStarters({
  onPick,
}: {
  onPick: (start: { name: string; icon: string; color: string }) => void;
}) {
  return (
    <View style={styles.starters}>
      <Text style={styles.startTitle} accessibilityRole="header">
        What are you saving for?
      </Text>
      <Text style={styles.detail}>Pick one to start. You can change everything later.</Text>
      {[STARTERS.slice(0, 2), STARTERS.slice(2)].map((pair) => (
        <View key={pair[0][0]} style={styles.pair}>
          {pair.map(([name, icon, seat]) => {
            const color = CATEGORY_COLOR_PALETTE[seat];
            return (
              <ScaleButton
                key={name}
                accessibilityRole="button"
                accessibilityLabel={name}
                onPress={() => onPick({ name: name === 'Something else' ? '' : name, icon, color })}
                style={[styles.starter, { backgroundColor: emptyFill(color) }]}
              >
                <View
                  style={[styles.starterLevel, { backgroundColor: blockFill(color) ?? undefined }]}
                  pointerEvents="none"
                />
                <CategoryGlyph name={icon} size={20} color={categoryTone(color)?.glyph ?? theme.colors.ink} />
                <Text style={styles.starterName}>{name}</Text>
              </ScaleButton>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 10,
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
    },
    warn: { marginBottom: 8 },
    heading: {
      marginHorizontal: SCREEN.gutter + 2,
      marginTop: 14,
      marginBottom: 6,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: homeInk.secondary,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 6 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: homeInk.divider },
    open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
    main: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 18, color: homeInk.text },
    detail: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: homeInk.secondary },
    chip: {
      minHeight: 34,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: homeInk.chip,
    },
    chipText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
    starters: { marginHorizontal: SCREEN.gutter, marginTop: 8, gap: 3.5 },
    startTitle: { fontFamily: theme.font.bodyBold, fontSize: 22, lineHeight: 27, color: homeInk.text },
    pair: { flexDirection: 'row', gap: 3.5, marginTop: 4 },
    starter: {
      flex: 1,
      minWidth: 0,
      minHeight: 92,
      padding: 12,
      gap: 10,
      borderRadius: 14,
      overflow: 'hidden',
      justifyContent: 'space-between',
    },
    starterLevel: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
    starterName: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: homeInk.text },
  })
);
