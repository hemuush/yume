import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import type { CategoryBreakdownItem } from '@/db/reports';
import { reportColor } from '@/lib/categoryTone';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { styles as shared } from './reports.styles';

const EVERYDAY_SHOWN = 5;
/** The two halves of the bar, from the category marks: rent's neighbour blue and the logo's coral. */
const BILLS_BLUE = '#A8B8FF';
const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/** Spending as two lists, everyday first: it is the part that can still be changed. */
export function SpendGroups({
  heading,
  bills,
  everyday,
  amounts,
  changes,
  expanded,
  onToggleExpanded,
  selectedId,
  onSelect,
  iconOf,
}: {
  heading?: ReactNode;
  bills: CategoryBreakdownItem[];
  everyday: CategoryBreakdownItem[];
  /** Each row's rounded amount, made to add up to the total above. */
  amounts: Map<string, number>;
  /** Each category's change in money against the period compared with. */
  changes?: Map<string, number>;
  expanded: boolean;
  onToggleExpanded: () => void;
  selectedId: string | null;
  onSelect: (row: CategoryBreakdownItem) => void;
  iconOf?: (id: string) => string | undefined;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const sum = (rows: CategoryBreakdownItem[]) =>
    rows.reduce((s, r) => s + (amounts.get(r.categoryId) ?? 0), 0);
  const billsTotal = sum(bills);
  const everydayTotal = sum(everyday);
  const largest = Math.max(1, ...everyday.map((r) => r.totalMinor));
  const blue = reportColor(BILLS_BLUE);
  const coral = theme.colors.coral;
  const shown = expanded ? everyday : everyday.slice(0, EVERYDAY_SHOWN);

  const row = (item: CategoryBreakdownItem, i: number, detail: boolean) => {
    const change = detail ? roundedMinor(changes?.get(item.categoryId) ?? 0) : 0;
    return (
      <Pressable
        key={item.categoryId}
        onPress={() => onSelect(item)}
        style={withPressedTint(accent, [
          s.row,
          i > 0 && s.divided,
          selectedId === item.categoryId && { backgroundColor: theme.colors.home.selected },
        ])}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}. Open breakdown`}
        accessibilityState={{ selected: selectedId === item.categoryId }}
      >
        <CategoryIcon
          name={iconOf?.(item.categoryId) ?? 'tag'}
          color={item.color}
          size={15}
          square={32}
          round
        />
        <View style={s.main}>
          <View style={s.top}>
            <Text style={s.name} numberOfLines={stacked ? 2 : 1}>
              {item.name}
            </Text>
            <Amount
              minor={amounts.get(item.categoryId) ?? 0}
              sensitive={item.isSensitive}
              style={s.amount}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            />
          </View>
          {detail && (
            <View style={s.stats}>
              <View style={s.track}>
                <GrowFill
                  animKey={`reports:expense:category:${item.categoryId}`}
                  pct={(100 * Math.max(0, item.totalMinor)) / largest}
                  style={{ height: '100%', borderRadius: 3, backgroundColor: reportColor(item.color) }}
                />
              </View>
              {change !== 0 && (
                <Text style={[s.change, change > 0 ? s.more : s.less]}>
                  <Amount minor={Math.abs(change)} sensitive={item.isSensitive} />
                  {change > 0 ? ' more' : ' less'}
                </Text>
              )}
            </View>
          )}
        </View>
        <Feather name="chevron-right" size={14} color={theme.colors.textMuted} />
      </Pressable>
    );
  };

  const title = (label: string, total: number) => (
    <View style={shared.storyHead}>
      <Text style={shared.blockTitle} accessibilityRole="header">
        {label}
      </Text>
      <Text style={shared.storyPos}>{money(total)}</Text>
    </View>
  );

  return (
    <View style={s.groups}>
      <View style={s.summary}>
        {heading}
        <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {billsTotal > 0 && <View style={[s.segment, { flex: billsTotal, backgroundColor: blue }]} />}
          {everydayTotal > 0 && <View style={[s.segment, { flex: everydayTotal, backgroundColor: coral }]} />}
        </View>
        <View style={s.legend}>
          <View style={s.key}>
            <View style={[s.swatch, { backgroundColor: blue }]} />
            <Text style={s.keyText}>Bills {money(billsTotal)}</Text>
          </View>
          <View style={s.key}>
            <View style={[s.swatch, { backgroundColor: coral }]} />
            <Text style={s.keyText}>Everyday {money(everydayTotal)}</Text>
          </View>
        </View>
      </View>
      {everyday.length > 0 && (
        <View>
          {title('Everyday', everydayTotal)}
          <View style={s.card}>
            {shown.map((item, i) => row(item, i, true))}
            {everyday.length > EVERYDAY_SHOWN && (
              <Pressable
                onPress={onToggleExpanded}
                style={withPressed([s.toggle, s.divided])}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={
                  expanded
                    ? 'Show fewer categories'
                    : `Show ${everyday.length - EVERYDAY_SHOWN} more categories`
                }
              >
                <Text style={s.link}>{expanded ? 'Show less' : `View all ${everyday.length}`}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      {bills.length > 0 && (
        <View>
          {title('Bills', billsTotal)}
          <View style={s.card}>{bills.map((item, i) => row(item, i, false))}</View>
        </View>
      )}
    </View>
  );
}

const s = themedStyles(() => {
  const card = {
    borderRadius: theme.radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.borderSoft,
    backgroundColor: theme.colors.home.surface,
  };
  return StyleSheet.create({
    groups: { gap: 14, marginBottom: 14 },
    summary: { ...card, padding: 16, gap: 10 },
    bar: { flexDirection: 'row', gap: 2, height: 14 },
    segment: { borderRadius: 4, minWidth: 3 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    keyText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    card: { ...card, paddingHorizontal: 14, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 10 },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    main: { flex: 1, minWidth: 0, gap: 6 },
    top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    track: {
      flex: 1,
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.inkHairline,
    },
    change: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
    more: { color: theme.colors.expenseText },
    less: { color: theme.colors.incomeText },
    toggle: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  });
});
