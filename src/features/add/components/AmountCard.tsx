import { ScaleButton } from '@/components/ScaleButton';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { getCurrencySymbol } from '@/lib/money';
import { styles } from '@/features/add/add.styles';
import { ADD_TYPES, EntryType, TYPE_WASH, typeWash } from '@/features/add/addEntry';
import { softTint } from '@/components/softTint';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';

/**
 * The amount stays visible above the fields. The kicker and caret follow the entry type.
 */
export function AmountCard({
  type,
  amount,
  pad,
  refund = false,
}: {
  type: EntryType | null;
  amount: {
    currency: string | undefined;
    expr: string;
    isSum: boolean;
    shownAmount: string;
    issue?: string;
  };
  pad: {
    visible: boolean;
    linked: boolean;
    onOpen: () => void;
    onToggle?: () => void;
  };
  /** "Money back" is on: the card turns the income green and says so. */
  refund?: boolean;
}) {
  const { currency, expr, isSum, shownAmount, issue: amountIssue } = amount;
  const { visible: padVisible, linked: isLinked, onOpen: onOpenPad, onToggle: onTogglePad } = pad;
  const { accent } = useAccent();
  const pending = type === null;
  const wash = pending
    ? { accent: theme.colors.textMuted }
    : refund
      ? TYPE_WASH.income
      : typeWash(type, accent);
  const typeLabel = ADD_TYPES.find((option) => option.value === type)?.label;
  const amountLabel = typeLabel ? `${typeLabel} amount` : 'Amount';
  const stacked = useStacked('early');
  return (
    <View
      style={[
        styles.heroCard,
        // While the pad is up, the card's edge takes the entry type's colour at low strength.
        padVisible && { borderColor: softTint(wash.accent, 0.35) },
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        colors={[softTint(wash.accent, 0.08), softTint(wash.accent, 0)]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.2, y: 1 }}
      />
      <View style={[styles.amountHeader, stacked && styles.amountHeaderStacked]}>
        <View style={styles.amountMain}>
          <View style={styles.heroLabelRow}>
            <View style={[styles.heroDot, { backgroundColor: wash.accent }]} />
            <Text style={styles.heroLabel}>{refund ? 'Money back' : amountLabel}</Text>
          </View>
          <ScaleButton
            onPress={onOpenPad}
            disabled={isLinked || pending}
            style={styles.amountRow}
            accessibilityRole="button"
            accessibilityLabel={pending ? 'Amount' : `Amount, ${expr === '' ? 'empty' : shownAmount}`}
            accessibilityHint={pending || padVisible ? undefined : 'Opens the number pad'}
          >
            <Text
              style={[styles.amountText, expr === '' && styles.amountPlaceholder]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            >
              {pending ? '—' : getCurrencySymbol(currency)}
              {!pending && shownAmount}
            </Text>
            {padVisible && <View style={[styles.caret, { backgroundColor: wash.accent }]} />}
          </ScaleButton>
        </View>
        {onTogglePad && !pending && !isLinked && (
          <ScaleButton
            onPress={onTogglePad}
            style={styles.padToggle}
            accessibilityRole="button"
            accessibilityLabel={padVisible ? 'Hide pad' : 'Show number pad'}
          >
            {(!stacked || !padVisible) && (
              <Text style={styles.padToggleText}>{padVisible ? 'Hide pad' : 'Show pad'}</Text>
            )}
            <Feather name={padVisible ? 'chevron-down' : 'grid'} size={15} color={theme.colors.textPrimary} />
          </ScaleButton>
        )}
      </View>
      {isSum && <Text style={styles.expression}>{expr.replace(/([+−×÷])/g, ' $1 ')}</Text>}
      {amountIssue && (
        <Text
          style={[styles.hint, amountIssue.startsWith('Enter') && styles.amountError]}
          accessibilityLiveRegion="polite"
        >
          {amountIssue}
        </Text>
      )}
    </View>
  );
}
