import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ModalSheet } from '@/components/ModalSheet';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { moveBudgetLimit, type BudgetProgress } from '@/db/budgets';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { categorySentence } from '@/lib/categoryLabel';
import { categoryTone } from '@/lib/categoryTone';
import { longMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { budgetForecast, giversFor, moneyStep, needMinor } from './budgetForecast';
import { LevelTile } from './LevelTile';
import { styles as shared } from './budgets.styles';

export interface CoverMove {
  fromId: string;
  toId: string;
  amountMinor: number;
  fromName: string;
  toName: string;
}

/**
 * Covers one budget from another: the two as tiles showing what each would hold after it, the amount in round steps
 * (starting at what is needed), and the budgets with something to spare to take it from.
 */
export function CoverBudgetSheet({
  progress,
  budgets,
  today,
  onClose,
  onMoved,
}: {
  progress: BudgetProgress;
  budgets: BudgetProgress[];
  today: string;
  onClose: () => void;
  onMoved: (move: CoverMove) => void | Promise<void>;
}) {
  // The two budgets as they were when the sheet opened, so a save cannot shift them under it.
  const [givers] = useState(() => giversFor(progress, budgets, today));
  const [need] = useState(() => needMinor({ progress, forecast: budgetForecast(progress, today) }));
  const [fromId, setFromId] = useState(givers[0]?.progress.budget.id);
  const [wanted, setWanted] = useState(need);
  const { run, pending, saved, error } = useSheetMutation();
  const giver = givers.find((g) => g.progress.budget.id === fromId) ?? givers[0];
  if (!giver) return null;
  const step = Math.min(moneyStep(need), giver.maxMinor);
  const amount = Math.max(step, Math.min(wanted, giver.maxMinor));
  const from = giver.progress;
  const fromLeft = from.remainingMinor - amount;
  const toLeft = progress.remainingMinor + amount;
  const share = (left: number, limit: number) => (limit > 0 ? Math.max(0, Math.min(1, left / limit)) : 0);
  const fromName = categorySentence(from.categoryName, from.parentName);
  const toName = categorySentence(progress.categoryName, progress.parentName);
  const locked = pending || saved;
  const tile = (b: BudgetProgress, left: number, limit: number) => {
    const figure = formatMoney(Math.abs(left));
    const unit = left < 0 ? 'over' : 'left';
    return (
      <LevelTile
        id={`cover:${b.budget.id}`}
        name={b.categoryName}
        icon={b.categoryIcon}
        color={b.categoryColor}
        level={share(left, limit)}
        amount={figure}
        unit={unit}
        note="after this"
        tone={left < 0 ? 'over' : 'ok'}
        big
        label={`${categorySentence(b.categoryName, b.parentName)}, ${figure} ${unit} after this`}
      />
    );
  };
  return (
    <ModalSheet
      visible
      dismissible={!pending}
      title={`Cover ${progress.categoryName}`}
      onClose={onClose}
      footer={
        <View style={f.footerCol}>
          {error && <Text style={shared.errorText}>{error}</Text>}
          <PrimaryButton
            title={pending ? 'Moving…' : `Move ${formatMoney(amount)}`}
            loading={pending}
            disabled={locked}
            onPress={() => {
              const move = {
                fromId: from.budget.id,
                toId: progress.budget.id,
                amountMinor: amount,
                fromName,
                toName,
              };
              void run(
                () => moveBudgetLimit(move.fromId, move.toId, move.amountMinor),
                () => onMoved(move)
              );
            }}
          />
          <Text style={styles.hint}>
            For {longMonth(`${progress.budget.periodMonth}-01`)} only. Your total stays the same.
          </Text>
        </View>
      }
    >
      <View style={styles.pair}>
        {tile(from, fromLeft, from.effectiveLimitMinor - amount)}
        {tile(progress, toLeft, progress.effectiveLimitMinor + amount)}
      </View>
      <View style={styles.stepper}>
        <Step
          icon="minus"
          label="Less"
          disabled={locked || amount <= step}
          onPress={() => setWanted(Math.max(step, amount - step))}
        />
        <Text style={styles.amount} accessibilityLiveRegion="polite">
          {formatMoney(amount)}
        </Text>
        <Step
          icon="plus"
          label="More"
          disabled={locked || amount >= giver.maxMinor}
          onPress={() => setWanted(Math.min(giver.maxMinor, amount + step))}
        />
      </View>
      {givers.length > 1 && (
        <>
          <Text style={styles.from}>Take it from</Text>
          <View style={styles.chips}>
            {givers.map(({ progress: g }) => (
              <Chip
                key={g.budget.id}
                label={categorySentence(g.categoryName, g.parentName)}
                icon={g.categoryIcon}
                iconColor={categoryTone(g.categoryColor)?.fill}
                active={g.budget.id === from.budget.id}
                onPress={() => {
                  if (!locked) {
                    setFromId(g.budget.id);
                    setWanted(need);
                  }
                }}
              />
            ))}
          </View>
        </>
      )}
    </ModalSheet>
  );
}

function Step({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <ScaleButton
      onPress={onPress}
      disabled={disabled}
      style={[styles.step, disabled && styles.off]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Feather name={icon} size={20} color={theme.colors.ink} />
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pair: { flexDirection: 'row', gap: 3.5 },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 18,
      marginTop: 14,
      marginBottom: 14,
    },
    step: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    off: { opacity: theme.opacity.limit },
    amount: {
      minWidth: 130,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      letterSpacing: -0.6,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    from: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginBottom: 8,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
