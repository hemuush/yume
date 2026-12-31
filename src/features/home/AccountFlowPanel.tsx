import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { MAX_FONT_SCALE, Text } from '@/components/Text';
import { Skeleton } from '@/components/Skeleton';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import type { AccountFlow } from '@/db/ledger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION, timing } from '@/lib/animation';
import { themedStyles } from '@/theme/themedStyles';

/** An account's money in and out over a period: a bar for each side, what it was made of, and the net. */
export function AccountFlowPanel({
  flow,
  when,
  money,
  gapAbove,
}: {
  /** Null while it loads. */
  flow: AccountFlow | null;
  /** "this month", "during October 2026". */
  when: string;
  /** Formats an amount in the account's currency, masked when it has to be. */
  money: (minor: number) => string;
  /** Something of the card's (its bill, a button) sits above. */
  gapAbove: boolean;
}) {
  const labelWidth = useFlowLabelWidth();
  const maxFlow = Math.max(flow?.inMinor ?? 0, flow?.outMinor ?? 0);
  // What a bar was made of, said only when it adds to the amount beside it: both parts when they are mixed, the
  // transfer's name alone when it is all a transfer, and nothing for a plain "Income" or "Spent".
  const detail = (own: number, ownLabel: string, moved: number, movedLabel: string) => {
    if (moved <= 0) return '';
    return own > 0 ? `${ownLabel} ${money(own)} · ${movedLabel} ${money(moved)}` : movedLabel;
  };
  const net = flow ? flow.inMinor - flow.outMinor : 0;
  // The signed figure already says which way it went, so only an empty or a balanced period gets words.
  const netLine =
    net !== 0 ? '' : maxFlow === 0 ? `Nothing moved in or out ${when}.` : 'Everything that came in went out.';
  return (
    <>
      <Text style={[styles.label, gapAbove && styles.sectionGap]}>Money in and out</Text>
      <View style={styles.flows}>
        <FlowRow
          label="In"
          value={flow ? `+${money(flow.inMinor)}` : null}
          fraction={flow && maxFlow > 0 ? flow.inMinor / maxFlow : 0}
          ownShare={flow && flow.inMinor > 0 ? flow.incomeMinor / flow.inMinor : 1}
          detail={flow ? detail(flow.incomeMinor, 'Income', flow.transferInMinor, 'from your accounts') : ''}
          color={theme.colors.incomeText}
          fillColor={theme.colors.incomeText}
        />
        <FlowRow
          label="Out"
          value={flow ? `−${money(flow.outMinor)}` : null}
          fraction={flow && maxFlow > 0 ? flow.outMinor / maxFlow : 0}
          ownShare={flow && flow.outMinor > 0 ? flow.expenseMinor / flow.outMinor : 1}
          detail={flow ? detail(flow.expenseMinor, 'Spent', flow.transferOutMinor, 'to your accounts') : ''}
          color={theme.colors.textPrimary}
          fillColor={theme.colors.textPrimary}
        />
      </View>
      {!flow && (
        <View style={styles.netRow}>
          <Text style={[styles.netLabel, { width: labelWidth }]}>Net</Text>
          <LoadingValue label="Net" />
        </View>
      )}
      {flow && (
        <View style={styles.netRow}>
          <Text style={[styles.netLabel, { width: labelWidth }]}>Net</Text>
          <Text
            style={[
              styles.netValue,
              net > 0 && { color: theme.colors.incomeText },
              net < 0 && { color: theme.colors.expenseText },
            ]}
          >
            {net > 0 ? '+' : net < 0 ? '−' : ''}
            {money(Math.abs(net))}
          </Text>
          {!!netLine && <Text style={styles.netText}>{netLine}</Text>}
        </View>
      )}
    </>
  );
}

/** A figure's place while it is read, so the lines do not move when it lands. */
function LoadingValue({ label }: { label: string }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}, loading`}
      style={styles.loadingValue}
    >
      <Skeleton width={84} height={13} radius={4} />
    </View>
  );
}

/** The In / Out / Net label column: 30 dp at normal text, growing with it so "Out" is never split in two. */
function useFlowLabelWidth() {
  const { fontScale } = useWindowDimensions();
  return Math.round(30 * Math.min(MAX_FONT_SCALE, Math.max(1, fontScale)));
}

/**
 * One in/out line: label, amount, what it was made of, and a fine bar under it sized against the larger of the two sides.
 * Bar is full colour for real income/spending, pale for transfers between your own accounts (pass-through).
 */
function FlowRow({
  label,
  value,
  fraction,
  ownShare,
  detail,
  color,
  fillColor,
}: {
  label: string;
  /** Null while it loads. */
  value: string | null;
  fraction: number;
  /** 0–1: how much of this bar is real income/spending rather than transfers. */
  ownShare: number;
  detail: string;
  color: string;
  fillColor: string;
}) {
  const labelWidth = useFlowLabelWidth();
  const reduce = useReduceMotion();
  const grow = useSharedValue(fraction);
  useEffect(() => {
    grow.value = reduce ? fraction : withTiming(fraction, timing(MOTION.standard));
  }, [fraction, reduce, grow]);
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));

  return (
    <View>
      <View style={styles.flowRow}>
        <Text style={[styles.flowLabel, { width: labelWidth }]}>{label}</Text>
        {value === null ? (
          <LoadingValue label={label} />
        ) : (
          <Text style={[styles.flowValue, { color }]} numberOfLines={1}>
            {value}
          </Text>
        )}
      </View>
      {!!detail && <Text style={styles.flowDetail}>{detail}</Text>}
      {/* The row’s own rule is its bar. */}
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fillStyle]}>
          <View style={{ flex: ownShare, backgroundColor: fillColor }} />
          <View style={{ flex: 1 - ownShare, backgroundColor: fillColor, opacity: 0.35 }} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    label: SECTION_TITLE,
    sectionGap: { marginTop: 18 },
    flows: { gap: 6, marginTop: 4 },
    loadingValue: { marginLeft: 'auto' },
    flowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
    flowLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    track: {
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.divider,
      overflow: 'hidden',
    },
    fill: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      transformOrigin: 'left',
    },
    flowDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      paddingBottom: 6,
    },
    netRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      marginTop: 4,
    },
    netLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    netValue: {
      fontFamily: theme.font.bodyMedium,
      marginLeft: 'auto',
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    netText: {
      flexBasis: '100%',
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    flowValue: {
      fontFamily: theme.font.bodyMedium,
      flex: 1,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      textAlign: 'right',
    },
  })
);
