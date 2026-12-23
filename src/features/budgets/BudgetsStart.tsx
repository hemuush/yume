import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { CategoryIcon } from '@/components/CategoryIcon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { ListCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { categorySentence } from '@/lib/categoryLabel';
import { longMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { tileRows } from './budgetForecast';
import { LevelTile } from './LevelTile';

export interface StartItem {
  categoryId: string;
  name: string;
  parentName?: string | null;
  icon: string;
  color: string;
  limitMinor: number;
  rollover: boolean;
  /** What it came to last month, when that was over the limit and the usual month is too. */
  tight?: { lastMinor: number; usualMinor: number };
}

/** The most rows offering a higher limit; more would push the tiles off the first screen. */
const TIGHT_SHOWN = 2;

/**
 * A month with no budgets yet: last month's, or the biggest everyday costs, as full tiles to keep or leave out, and
 * one button that starts them all.
 */
export function BudgetsStart({
  items,
  periodMonth,
  fresh,
  busy,
  onStart,
}: {
  items: StartItem[];
  periodMonth: string;
  /** The budgets ran last month and only need keeping, rather than a first set. */
  fresh: boolean;
  busy: boolean;
  onStart: (items: StartItem[]) => void;
}) {
  const stacked = useStacked();
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [raised, setRaised] = useState<ReadonlySet<string>>(new Set());
  const flip = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const limitOf = (item: StartItem) =>
    item.tight && raised.has(item.categoryId) ? item.tight.usualMinor : item.limitMinor;
  const picked = items.filter((item) => !left.has(item.categoryId));
  const noun = (n: number) => `${n} ${n === 1 ? 'budget' : 'budgets'}`;
  const month = longMonth(`${periodMonth}-01`);
  const title = fresh
    ? items.length === 1
      ? 'Keep your budget?'
      : `Keep your ${items.length} budgets?`
    : items.length === 1
      ? 'Start with one?'
      : `Start with ${items.length === 2 ? 'two' : 'three'}?`;
  return (
    <View>
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={balance.card}>
        <BalanceLabel icon="wallet-outline">{fresh ? `${month} has started` : 'No budgets yet'}</BalanceLabel>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.sub}>
          {fresh
            ? 'Tap any you want to leave out this month.'
            : 'Your biggest everyday costs, at what you usually spend.'}
        </Text>
      </LinearGradient>

      {items
        .filter((item) => item.tight && !left.has(item.categoryId))
        .slice(0, TIGHT_SHOWN)
        .map((item) => {
          const up = raised.has(item.categoryId);
          const usual = formatMoney(item.tight!.usualMinor);
          return (
            <ListCard key={item.categoryId} style={styles.tight}>
              <CategoryIcon name={item.icon} color={item.color} square={32} size={16} round />
              <View style={styles.tightCopy}>
                <Text style={styles.tightName}>{categorySentence(item.name, item.parentName)}</Text>
                <Text style={styles.tightNote}>
                  {up ? `Now ${usual} a month` : `${formatMoney(item.tight!.lastMinor)} spent last month`}
                </Text>
              </View>
              <ScaleButton
                onPress={() => setRaised(flip(raised, item.categoryId))}
                disabled={busy}
                style={styles.make}
                accessibilityRole="button"
                accessibilityLabel={up ? `Undo, ${item.name}` : `Make ${item.name} ${usual} a month`}
              >
                <Text style={styles.makeText}>{up ? 'Undo' : `Make it ${usual}`}</Text>
              </ScaleButton>
            </ListCard>
          );
        })}

      <View style={styles.block}>
        {tileRows(items, stacked ? 2 : 3).map((row) => (
          <View key={row[0].categoryId} style={styles.row}>
            {row.map((item) => {
              const on = !left.has(item.categoryId);
              const amount = formatMoney(limitOf(item));
              return (
                <LevelTile
                  key={item.categoryId}
                  id={`start:${item.categoryId}`}
                  name={item.name}
                  parent={item.parentName}
                  icon={item.icon}
                  color={item.color}
                  level={on ? 1 : 0}
                  amount={amount}
                  note={on ? 'a month' : 'left out'}
                  role="checkbox"
                  state={{ checked: on, disabled: busy }}
                  onPress={() => {
                    if (!busy) setLeft(flip(left, item.categoryId));
                  }}
                  label={`${categorySentence(item.name, item.parentName)}, ${amount} a month`}
                />
              );
            })}
          </View>
        ))}
      </View>
      <PrimaryButton
        style={styles.go}
        title={
          busy
            ? 'Setting up…'
            : picked.length > 0
              ? `${fresh ? 'Keep' : 'Start'} ${noun(picked.length)}`
              : 'Pick at least one'
        }
        loading={busy}
        disabled={picked.length === 0}
        onPress={() => onStart(picked.map((item) => ({ ...item, limitMinor: limitOf(item) })))}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.4,
      color: homeInk.text,
      marginTop: 2,
    },
    sub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: homeInk.secondary },
    tight: {
      marginTop: 12,
      paddingHorizontal: 14,
      paddingVertical: 7,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 10,
    },
    tightCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
    tightName: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    tightNote: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    make: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: homeInk.chip,
    },
    makeText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.link },
    block: { gap: 3.5, marginHorizontal: SCREEN.gutter, marginTop: 12 },
    row: { flexDirection: 'row', gap: 3.5 },
    go: { marginHorizontal: SCREEN.gutter, marginTop: 14 },
  })
);
