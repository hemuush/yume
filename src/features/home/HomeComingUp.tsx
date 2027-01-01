import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import { Collapsible } from '@/components/Collapsible';
import { Section } from '@/components/Section';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { HOME_CARD } from '@/components/screenStyles';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { dayMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import type { ExpectedRefund } from '@/db/refundTracking';
import { accountHue, accountIcon } from '@/lib/account';
import { useAccent } from '@/theme/AccentContext';
import { HOME_MARK, homeRow } from './homeRow';
import { buildComingUp, type ComingUpItem } from './comingUp';
import type { Upcoming } from './upcomingItems';
import { UpcomingRow } from './UpcomingRow';
import { HomeRefunds } from './HomeRefunds';
import { useToday } from '@/hooks/useToday';
import { themedStyles } from '@/theme/themedStyles';

function PaymentRow({
  entry,
  repeatDate,
  part,
}: {
  entry: ComingUpItem;
  /** Everything this loan or rule still owes this month, this row's payment included. */
  part?: DuePart;
  /** The row above is due the same day: its "Due in 10 days" is not said again, only the date. */
  repeatDate: boolean;
}) {
  const { item } = entry;
  const { accent } = useAccent();
  // The oldest payment may be from an earlier month, and then the rest are not all this month's.
  const late = item.sortDate.slice(0, 7) < useToday().slice(0, 7);
  const moreMinor = part ? part.totalMinor - item.amountMinor : 0;
  const extra =
    part && part.count > 1 && moreMinor > 0
      ? `+${part.count - 1} more ${late ? 'due' : 'this month'}, ${formatMoney(roundedMinor(moreMinor), item.currency)}`
      : undefined;
  return (
    <UpcomingRow
      title={item.title}
      subtitle={repeatDate ? '' : item.subtitle}
      extra={extra}
      amountMinor={item.amountMinor}
      currency={item.currency}
      sign={item.sign}
      onPress={() =>
        item.urgent && item.ruleId
          ? pushOnce({
              pathname: '/recurring',
              params: { tab: 'upcoming', upcoming: item.sortDate, rule: item.ruleId },
            })
          : pushOnce(item.route)
      }
      urgent={item.urgent}
      soon={item.pinned && !item.urgent}
      date={item.sortDate}
      actionLabel={item.pinned && item.payable ? 'Pay' : item.urgent ? 'Review' : undefined}
      payInline
      icon={item.icon ?? paymentIcon(item, accent)}
    />
  );
}

/** An EMI is drawn as the bank it goes to and a card bill as a card, each in the colour its account has elsewhere. */
function paymentIcon(item: ComingUpItem['item'], accent: string) {
  if (!item.payable) return undefined;
  const type = item.key.startsWith('loan-') ? 'bank' : 'credit_card';
  return { name: accountIcon(type), color: accountHue(type, accent) };
}

type DuePart = { count: number; totalMinor: number };

function sameDayAsPrev(list: ComingUpItem[], i: number) {
  return list[i - 1]?.item.sortDate === list[i].item.sortDate;
}

/** About the height of one payment row and its line. */
const ROW_ESTIMATE = 57;

/**
 * Home's Upcoming: only the payments due in the next 10 days (and any overdue), the most pressing first. Closed, it
 * shows the first and says what else follows; "+N more" opens the rest in place and "Show less" folds them again.
 * Budgets and goals have their own screens. Pending refunds sit under the payments.
 */
export function HomeComingUp({
  upcoming,
  today,
  onSeeAll,
  refunds = [],
  refundError = false,
  openingRefund,
  onOpenRefund,
  onRetryRefunds,
  stillToPayMinor = 0,
  stillToPayParts,
  loadFailed = false,
  onRetry,
}: {
  upcoming: Upcoming;
  today: string;
  onSeeAll: () => void;
  refunds?: ExpectedRefund[];
  refundError?: boolean;
  openingRefund?: string | null;
  onOpenRefund?: (transactionId: string) => void;
  onRetryRefunds?: () => void;
  /** Unpaid EMIs and bills left this month: the heading's summary line (0 = nothing said). */
  stillToPayMinor?: number;
  stillToPayParts?: ReadonlyMap<string, DuePart> | null;
  loadFailed?: boolean;
  onRetry?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const items = buildComingUp({ upcoming, today });
  const [first, ...rest] = items;
  const folded = !open && rest.length > 0;
  const preview = rest
    .slice(0, 2)
    .map((entry) => entry.item.title)
    .join(', ');
  // What the header's total holds beyond the rows: payments due too far off to be listed yet.
  const laterMinor =
    stillToPayParts && first
      ? stillToPayMinor -
        roundedMinor(items.reduce((sum, entry) => sum + (stillToPayParts.get(entry.key)?.totalMinor ?? 0), 0))
      : 0;
  const showRefunds = refunds.length > 0 || refundError;
  // "+2" and what is due later share one line, in short words; on its own, each keeps its long form.
  const paired = laterMinor > 0 && rest.length > 0;
  // What the folded rows come to, said only when every one of them is in this month's total.
  const restParts = rest.map((entry) => stillToPayParts?.get(entry.key)?.totalMinor);
  const restMinor = restParts.every((part) => part != null)
    ? roundedMinor(restParts.reduce<number>((sum, part) => sum + (part ?? 0), 0))
    : 0;
  // With one payment listed that is all of the total, the summary line would only repeat its row.
  const onlyRow = !!stillToPayParts && items.length === 1 && laterMinor === 0;
  // With nothing inside the window the empty row still says what comes next (soonest first, as `all` is sorted).
  const later = first
    ? undefined
    : (upcoming.all ?? (upcoming.next ? [upcoming.next] : [])).find(
        (item) => item.sign === '-' && item.amountMinor > 0
      );
  const laterLine = later
    ? `Next: ${later.title} · ${formatMoney(later.amountMinor, later.currency)} on ${dayMonth(later.sortDate)}`
    : undefined;
  return (
    <Section
      compact
      card
      title="Upcoming"
      subtitle={
        stillToPayMinor > 0 && !onlyRow
          ? `${formatMoney(stillToPayMinor)} still to pay this month`
          : undefined
      }
      onSeeAll={onSeeAll}
      actionLabel="View scheduled"
    >
      <View style={styles.sectionContent}>
        {loadFailed && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading upcoming items"
            onPress={onRetry}
            style={withPressed(styles.retry)}
          >
            <Text style={styles.retryText}>Some upcoming items couldn’t load. Retry</Text>
          </Pressable>
        )}
        {/* No layout animation on these rows: the panels among them animate their own height, frame by frame. */}
        <View>
          {first ? (
            <Animated.View key={first.key} exiting={ROW_EXIT} layout={ROW_LAYOUT}>
              <PaymentRow entry={first} repeatDate={false} part={stillToPayParts?.get(first.key)} />
            </Animated.View>
          ) : loadFailed ? null : (
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              accessibilityLabel={['Nothing due in the next 10 days', laterLine, 'Open Scheduled']
                .filter(Boolean)
                .join('. ')}
              style={withPressed(homeRow.row)}
            >
              <View style={styles.mark}>
                <Feather name="check-circle" size={20} color={theme.colors.incomeText} />
              </View>
              <View style={homeRow.copy}>
                <Text style={homeRow.title}>Nothing due in the next 10 days</Text>
                {laterLine && <Text style={homeRow.sub}>{laterLine}</Text>}
              </View>
              <Feather name="chevron-right" size={15} color={theme.colors.textMuted} />
            </Pressable>
          )}
          <Collapsible open={open && rest.length > 0} warm={warm} estimate={rest.length * ROW_ESTIMATE}>
            {() =>
              rest.map((entry, i) => (
                <View key={entry.key}>
                  <View style={homeRow.divider} />
                  <PaymentRow
                    entry={entry}
                    repeatDate={sameDayAsPrev(items, i + 1)}
                    part={stillToPayParts?.get(entry.key)}
                  />
                </View>
              ))
            }
          </Collapsible>
          {(rest.length > 0 || laterMinor > 0) && (
            <View style={paired && styles.pair}>
              {folded && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${rest.length} more coming up. Show them`}
                  accessibilityHint={preview}
                  accessibilityState={{ expanded: false }}
                  onPressIn={() => setWarm(true)}
                  onPress={() => {
                    haptics.tap();
                    setOpen(true);
                  }}
                  style={withPressed([styles.more, paired && styles.paired])}
                >
                  <Text style={styles.moreCount}>{`+${rest.length}`}</Text>
                  <Text style={styles.moreText} numberOfLines={1}>
                    {!paired ? preview || 'More payments' : restMinor > 0 ? formatMoney(restMinor) : 'more'}
                  </Text>
                  <Feather name="chevron-down" size={16} color={theme.colors.link} />
                </Pressable>
              )}
              {open && rest.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Show less"
                  accessibilityState={{ expanded: true }}
                  onPress={() => {
                    haptics.tap();
                    setOpen(false);
                  }}
                  style={withPressed([styles.more, paired && styles.paired])}
                >
                  <Text style={styles.moreText}>Show less</Text>
                  <Feather name="chevron-up" size={16} color={theme.colors.link} />
                </Pressable>
              )}
              {laterMinor > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${formatMoney(laterMinor)} more later this month. Open Scheduled`}
                  onPress={onSeeAll}
                  style={withPressed([styles.more, paired && styles.paired])}
                >
                  <Text style={styles.moreText}>
                    {paired
                      ? `${formatMoney(laterMinor)} later`
                      : `${formatMoney(laterMinor)} more later this month`}
                  </Text>
                  <Feather name="chevron-right" size={16} color={theme.colors.link} />
                </Pressable>
              )}
            </View>
          )}
          {showRefunds && (
            <View style={styles.refunds}>
              <HomeRefunds
                refunds={refunds}
                failed={refundError}
                openingId={openingRefund}
                onOpen={onOpenRefund}
                onRetry={onRetryRefunds}
              />
            </View>
          )}
        </View>
      </View>
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sectionContent: { marginHorizontal: HOME_CARD.pad },
    more: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingLeft: homeRow.link.paddingLeft,
    },
    // The two links on one line, from where the names start; large text lets the second one drop below.
    pair: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 12,
      paddingLeft: homeRow.link.paddingLeft,
    },
    paired: { paddingLeft: 0 },
    moreCount: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 18, color: theme.colors.link },
    moreText: { ...homeRow.linkText, flexShrink: 1 },
    retry: { minHeight: 48, justifyContent: 'center' },
    retryText: { color: theme.colors.link, fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 18 },
    refunds: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    mark: { width: HOME_MARK, alignItems: 'center' },
  })
);
