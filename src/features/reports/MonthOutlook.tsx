import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { reportColor } from '@/lib/categoryTone';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import type { Outlook } from './outlook';

/** The amber of the groceries mark: the everyday part of the bar. */
const EVERYDAY_AMBER = '#FFC24D';
const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/** The head of a running month: what it is on track to keep, and where this month's income goes. */
export function MonthOutlook({
  outlook,
  onIncome,
  onSpent,
}: {
  outlook: Outlook;
  onIncome: () => void;
  onSpent: () => void;
}) {
  const {
    incomeMinor,
    spentMinor,
    stillDueMinor,
    everydayRestMinor,
    everydayPerDayMinor,
    daysLeft,
    leftMinor,
    monthEnd,
  } = outlook;
  const short = leftMinor < 0;
  const keptSoFar = roundedMinor(incomeMinor) - roundedMinor(spentMinor);
  const colors = theme.colors;
  const days = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
  const parts: {
    key: string;
    label: string;
    value: string;
    minor: number;
    color: string;
    open?: { label: string; press: () => void };
  }[] = [
    {
      key: 'spent',
      label: 'Spent so far',
      value: money(spentMinor),
      minor: spentMinor,
      color: colors.coral,
      open: { label: 'Explore spending', press: onSpent },
    },
    {
      key: 'due',
      label: 'Bills still due',
      value: money(stillDueMinor),
      minor: stillDueMinor,
      color: colors.accent,
      open: { label: 'Open recurring bills', press: () => router.push('/recurring') },
    },
    {
      key: 'everyday',
      label: daysLeft > 0 ? `Everyday, ${days} at ${money(everydayPerDayMinor)}` : 'Everyday',
      value: '≈' + money(everydayRestMinor),
      minor: everydayRestMinor,
      color: reportColor(EVERYDAY_AMBER),
    },
    ...(short
      ? []
      : [
          {
            key: 'left',
            label: 'Left to keep',
            value: '≈' + money(leftMinor),
            minor: leftMinor,
            color: colors.slice.saved,
          },
        ]),
  ];
  return (
    <View>
      <View style={s.top}>
        <Text style={s.kicker}>
          {short ? 'On track to overspend' : 'On track to keep'}, by {dayMonth(monthEnd)}
        </Text>
        <ScaleButton
          style={s.income}
          accessibilityRole="button"
          accessibilityLabel="Explore income"
          accessibilityValue={{ text: money(incomeMinor) }}
          onPress={onIncome}
          hitSlop={6}
        >
          <Text style={s.incomeText}>of {money(incomeMinor)}</Text>
          <Feather name="chevron-right" size={14} color={colors.link} />
        </ScaleButton>
      </View>
      <Text
        style={[s.hero, { color: short ? colors.expenseText : colors.incomeText }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        ≈{money(Math.abs(leftMinor))}
      </Text>
      <Text style={s.sub}>
        {keptSoFar < 0 ? `${money(-keptSoFar)} over income so far` : `${money(keptSoFar)} kept so far`}
        {daysLeft > 0 ? ` · ${days} to go` : ''}
      </Text>
      <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {parts.map((p) =>
          p.minor > 0 ? (
            <View key={p.key} style={[s.segment, { flex: p.minor, backgroundColor: p.color }]} />
          ) : null
        )}
      </View>
      <View style={s.legend}>
        {parts
          .filter((p) => p.key !== 'left')
          .map((p) => {
            const cell = (
              <View style={s.cell}>
                <View style={s.cellHead}>
                  <View style={[s.swatch, { backgroundColor: p.color }]} />
                  <Text style={s.label} numberOfLines={1}>
                    {p.key === 'spent' ? 'Spent' : p.key === 'due' ? 'Bills due' : 'Everyday'}
                  </Text>
                  {p.open && <Feather name="chevron-right" size={13} color={colors.textMuted} />}
                </View>
                <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>
                  {p.value}
                </Text>
                <Text style={s.note} numberOfLines={1}>
                  {p.key === 'spent'
                    ? 'so far'
                    : p.key === 'due'
                      ? 'still to pay'
                      : `${money(everydayPerDayMinor)} a day`}
                </Text>
              </View>
            );
            return p.open ? (
              <ScaleButton
                key={p.key}
                style={s.column}
                accessibilityRole="button"
                accessibilityLabel={p.open.label}
                accessibilityValue={{ text: p.value }}
                onPress={p.open.press}
              >
                {cell}
              </ScaleButton>
            ) : (
              <View key={p.key} style={s.column} accessible accessibilityLabel={`${p.label}, ${p.value}`}>
                {cell}
              </View>
            );
          })}
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 7,
    },
    kicker: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    hero: {
      fontSize: 34,
      letterSpacing: -1.2,
      fontFamily: theme.font.bodyBold,
      fontVariant: ['tabular-nums'],
    },
    sub: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    income: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
    incomeText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    bar: { flexDirection: 'row', gap: 2, height: 10, marginTop: 8, marginBottom: 8 },
    segment: { borderRadius: 3, minWidth: 3 },
    legend: { flexDirection: 'row', backgroundColor: theme.colors.home.surface, borderRadius: 14 },
    column: { flex: 1, minWidth: 0 },
    cell: { paddingHorizontal: 10, paddingVertical: 7, gap: 1, minHeight: 48 },
    cellHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    swatch: { width: 8, height: 8, borderRadius: 2 },
    label: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
  })
);
