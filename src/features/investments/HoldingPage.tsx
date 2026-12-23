import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { ListCard } from '@/components/SummaryCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { listValuations, type Valuation } from '@/db/valuations';
import { CONTENT_ENTER } from '@/lib/animation';
import { dayMonthMaybeYear, dayMonthYear } from '@/lib/dateLabels';
import { ageLabel, INVESTMENT_KIND_LABEL } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import type { Holding, SeriesPoint, Sip } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import type { HoldingTone } from './holdingTone';
import { PartTitle } from './PartTitle';
import { WorthChart } from './WorthChart';

const FIRST_VALUES = 4;

/**
 * The picked holding, in place of the list: its own chart, its three actions, what there is to know about it, and the
 * values typed in for it. Its entries and account settings stay one tap away in its account sheet.
 */
export const HoldingPage = memo(function HoldingPage({
  holding,
  tone,
  series,
  sip,
  history,
  masked,
  onUpdate,
  onInvest,
  onWithdraw,
  onEditValue,
  onSip,
  onEditAccount,
  onDetails,
}: {
  holding: Holding;
  tone?: HoldingTone;
  series: SeriesPoint[];
  /** The next SIP into it, if there is one. */
  sip: Sip | null;
  /** The page's value history: when it changes, the values here are read again. */
  history: object;
  masked: boolean;
  onUpdate: () => void;
  onInvest: () => void;
  onWithdraw: () => void;
  onEditValue: (valuation: Valuation) => void;
  onSip: () => void;
  onEditAccount: () => void;
  onDetails: () => void;
}) {
  const { id, account } = holding;
  const inv = account.investment;
  const [values, setValues] = useState<{ id: string; list: Valuation[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let live = true;
    listValuations(id)
      .then((list) => live && setValues({ id, list }))
      .catch(() => live && setValues({ id, list: null }));
    return () => {
      live = false;
    };
  }, [id, history, attempt]);
  const read = values?.id === id ? values : null;
  const list = read?.list ?? [];
  const money = (minor: number) => formatMaskableMoney(minor, { currency: account.currency, masked });

  const facts: { label: string; value: string; onPress?: () => void }[] = [
    {
      label: 'Next SIP',
      value: sip ? `${money(sip.rule.amountMinor)}, ${dayMonthMaybeYear(sip.rule.nextRunDate)}` : 'Add a SIP',
      onPress: onSip,
    },
    ...(inv?.maturityDate ? [{ label: 'Matures', value: dayMonthYear(inv.maturityDate) }] : []),
    ...(account.openingBalanceMinor > 0
      ? [
          {
            label: 'Investing since',
            value: inv?.investedSince ? dayMonthYear(inv.investedSince) : 'Add the date',
            onPress: onEditAccount,
          },
        ]
      : []),
    ...(holding.kind ? [{ label: 'Kind', value: INVESTMENT_KIND_LABEL[holding.kind] }] : []),
    {
      label: 'Value',
      value:
        holding.ageDays == null
          ? 'None yet'
          : holding.estimate
            ? `Estimated at ${holding.estimate.rateBp / 100}% a year`
            : ageLabel(holding.ageDays),
    },
  ];
  const shown = showAll ? list : list.slice(0, FIRST_VALUES);

  return (
    <Animated.View key={id} entering={CONTENT_ENTER}>
      <View style={styles.actions}>
        <PrimaryButton compact title="Update value" onPress={onUpdate} style={styles.action} />
        <PrimaryButton compact title="Invest" variant="secondary" onPress={onInvest} style={styles.action} />
        <PrimaryButton
          compact
          title="Withdraw"
          variant="secondary"
          onPress={onWithdraw}
          style={styles.action}
        />
      </View>
      <WorthChart
        points={series}
        color={tone?.line ?? theme.colors.link}
        currency={account.currency}
        masked={masked}
      />
      <ListCard style={styles.card}>
        <View style={styles.facts}>
          {facts.map((fact) => {
            const body = (
              <>
                <Text style={styles.factLabel}>{fact.label}</Text>
                <Text style={[styles.value, !!fact.onPress && styles.link]}>{fact.value}</Text>
              </>
            );
            return fact.onPress ? (
              <Pressable
                key={fact.label}
                onPress={fact.onPress}
                style={withPressed(styles.fact)}
                accessibilityRole="button"
                accessibilityLabel={`${fact.label}: ${fact.value}`}
              >
                {body}
              </Pressable>
            ) : (
              <View key={fact.label} style={styles.fact} accessible>
                {body}
              </View>
            );
          })}
        </View>
        <Pressable
          onPress={onDetails}
          style={withPressed([styles.row, styles.divider])}
          accessibilityRole="button"
          accessibilityLabel={`${holding.name}: entries and account details`}
        >
          <Text style={[styles.label, styles.link]}>Entries and account details</Text>
          <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
        </Pressable>
      </ListCard>
      {read && read.list === null && (
        <View style={styles.failed}>
          <Text style={styles.label}>Couldn’t load the values you entered.</Text>
          <PrimaryButton compact title="Retry" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      )}
      {list.length > 0 && (
        <>
          <PartTitle title="Values you entered" />
          <ListCard style={styles.list}>
            {shown.map((value, i) => {
              const before = list[i + 1];
              // What it moved by itself since the value before, leaving out money put in or taken out between them.
              const moved = before ? value.gainMinor - before.gainMinor : value.gainMinor;
              const date = dayMonthYear(value.date);
              return (
                <Pressable
                  key={value.id}
                  onPress={() => onEditValue(value)}
                  style={withPressed([styles.row, i > 0 && styles.divider])}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit the value from ${date}, ${money(value.valueMinor)}`}
                >
                  <Text style={styles.label}>{date}</Text>
                  <Text style={styles.worth}>{money(value.valueMinor)}</Text>
                  <Text
                    style={[
                      styles.moved,
                      !masked && moved > 0 && styles.up,
                      !masked && moved < 0 && styles.down,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {masked ? '••••' : `${moved > 0 ? '+' : moved < 0 ? '−' : ''}${money(Math.abs(moved))}`}
                  </Text>
                </Pressable>
              );
            })}
            {list.length > shown.length && (
              <Pressable
                onPress={() => setShowAll(true)}
                style={withPressed([styles.row, styles.divider, styles.more])}
                accessibilityRole="button"
              >
                <Text style={[styles.value, styles.link]}>{`Show all ${list.length}`}</Text>
              </Pressable>
            )}
          </ListCard>
        </>
      )}
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
    },
    action: { flexGrow: 1, flexBasis: 100, minWidth: 0, minHeight: 44, paddingHorizontal: 8 },
    card: { marginTop: 8, borderRadius: 14 },
    list: { borderRadius: 14 },
    facts: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingVertical: 6 },
    fact: { flexGrow: 1, flexBasis: '46%', minHeight: 46, justifyContent: 'center', gap: 1, paddingRight: 8 },
    factLabel: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    label: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
    link: { fontFamily: theme.font.bodyMedium, color: theme.colors.link },
    worth: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    moved: {
      width: 84,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      textAlign: 'right',
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    up: { color: theme.colors.incomeText },
    down: { color: theme.colors.expenseText },
    failed: { gap: 8, marginHorizontal: SCREEN.gutter, marginTop: 12, alignItems: 'flex-start' },
    more: { justifyContent: 'center' },
  })
);
