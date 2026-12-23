import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { MeterRow } from '@/components/MeterList';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { categorySentence } from '@/lib/categoryLabel';
import { themedStyles } from '@/theme/themedStyles';
import type { BudgetProgress } from '@/db/budgets';
import { budgetForecast } from './budgetForecast';
import { monthDayInfo } from './monthDayInfo';
import { useToday } from './useToday';

/**
 * One budget as a row: what is left or over, a bar of what is spent with today marked on it, and the spent figure
 * against the limit. Under it on the right, "Cover" when another budget can help, else when it runs out or the share
 * spent.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  showParent,
  divider,
  cover,
  onOpen,
  onMore,
  onCover,
}: {
  progress: BudgetProgress;
  showParent?: boolean;
  divider?: boolean;
  /** Another budget can cover this one. */
  cover?: boolean;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onCover?: (id: string) => void;
}) {
  const today = useToday();
  const forecast = budgetForecast(progress, today);
  const over = forecast.state === 'over';
  const low = forecast.state === 'low';
  const figure = formatMoney(Math.abs(progress.remainingMinor));
  const limit = progress.effectiveLimitMinor;
  const spent = limit > 0 ? progress.spentMinor / limit : 0;
  const lasts = !low
    ? null
    : forecast.nearlyOut
      ? 'nearly out'
      : forecast.lastsUntil
        ? `till ${dayMonth(forecast.lastsUntil)}`
        : 'used up';
  const { day, daysInMonth } = monthDayInfo(today);
  const current = progress.budget.periodMonth === today.slice(0, 7);
  const name =
    showParent && progress.parentName
      ? `${progress.categoryName} · ${progress.parentName}`
      : progress.categoryName;
  const full = categorySentence(progress.categoryName, progress.parentName);
  const label = [
    full,
    `${figure} ${over ? 'over budget' : 'left'}`,
    `${formatMoney(progress.spentMinor)} of ${formatMoney(limit)} spent`,
    ...(lasts ? [lasts.replace(/^till/, 'lasts till')] : []),
  ].join(', ');
  return (
    <MeterRow
      icon={progress.categoryIcon}
      color={progress.categoryColor}
      name={name}
      value={`${figure} ${over ? 'over' : 'left'}`}
      level={spent}
      fill={over ? theme.colors.expense : low ? theme.colors.warnInk : theme.colors.incomeText}
      mark={current && !over ? day / daysInMonth : undefined}
      sub={`${formatMoney(progress.spentMinor)} of ${formatMoney(limit)}`}
      under={cover ? undefined : (lasts ?? `${Math.round(spent * 100)}%`)}
      underTone={over ? 'bad' : low ? 'warn' : 'plain'}
      divider={divider}
      trailing={
        cover && onCover ? (
          <ScaleButton
            onPress={() => onCover(progress.budget.id)}
            style={styles.cover}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Cover ${full} from another budget`}
          >
            <Text style={styles.coverText}>Cover</Text>
          </ScaleButton>
        ) : undefined
      }
      label={label}
      hint="Press and hold for more options"
      onPress={() => onOpen(progress.budget.id)}
      onLongPress={() => onMore(progress)}
    />
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    cover: {
      minHeight: 32,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.selected,
    },
    coverText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
  })
);
