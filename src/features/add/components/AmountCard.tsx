import { ScaleButton } from '@/components/ScaleButton';
import { View } from 'react-native';
import { SoftLight } from '@/components/SoftLight';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { getCurrencySymbol } from '@/lib/money';
import { spacedSum } from '@/lib/padMath';
import { styles } from '@/features/add/add.styles';
import { ADD_TYPES, EntryType } from '@/features/add/addEntry';
import { useFontScale } from '@/hooks/useFontScale';

/**
 * The amount stays visible above the fields, the page's one large figure on its soft light. The kicker follows the type.
 */
export function AmountCard({
  type,
  amount,
  pad,
  refund = false,
  summary,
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
    onToggle: () => void;
  };
  /** "Money back" is on: the kicker says so and the figure turns the income green. */
  refund?: boolean;
  /** What Save will record ("on Food · from HDFC · today"), under the amount. */
  summary?: string;
}) {
  const { currency, expr, isSum, shownAmount, issue: amountIssue } = amount;
  const { visible: padVisible, linked: isLinked, onOpen: onOpenPad, onToggle: onTogglePad } = pad;
  const pending = type === null;
  const typeLabel = ADD_TYPES.find((option) => option.value === type)?.label;
  // Said as what happened, for the three the app can word that way.
  const sentence =
    type === 'expense'
      ? 'You spent'
      : type === 'income'
        ? 'You got'
        : type === 'transfer'
          ? 'You moved'
          : null;
  const amountLabel = sentence ?? (typeLabel ? `${typeLabel} amount` : 'Amount');
  // Only large text lets the figure wrap: on a narrow phone it stays on one line in the middle and shrinks to fit.
  const stacked = useFontScale() > 1.15;
  return (
    <View style={styles.hero}>
      <SoftLight />
      <Text style={styles.heroLabel}>{refund ? 'Money back' : amountLabel}</Text>
      <View style={[styles.amountHeader, stacked && styles.amountHeaderStacked]}>
        {!stacked && <View style={styles.amountSide} />}
        <View style={styles.amountMain}>
          <ScaleButton
            onPress={onOpenPad}
            disabled={isLinked || pending}
            style={styles.amountRow}
            accessibilityRole="button"
            accessibilityLabel={pending ? 'Amount' : `Amount, ${expr === '' ? 'empty' : shownAmount}`}
            accessibilityHint={pending || padVisible ? undefined : 'Opens the number pad'}
          >
            <Text
              style={[styles.amountText, refund && styles.income, expr === '' && styles.amountPlaceholder]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
              minimumFontScale={0.5}
            >
              {pending ? '—' : getCurrencySymbol(currency)}
              {!pending && shownAmount}
            </Text>
            {padVisible && <View style={styles.caret} />}
          </ScaleButton>
        </View>
        {!pending && !isLinked ? (
          <ScaleButton
            onPress={onTogglePad}
            style={styles.padToggle}
            accessibilityRole="button"
            accessibilityLabel={padVisible ? 'Hide pad' : 'Show number pad'}
          >
            <Feather
              name={padVisible ? 'chevron-down' : 'grid'}
              size={17}
              color={theme.colors.textSecondary}
            />
          </ScaleButton>
        ) : (
          !stacked && <View style={styles.amountSide} />
        )}
      </View>
      {isSum && <Text style={styles.expression}>{spacedSum(expr)}</Text>}
      {!!summary && <Text style={styles.summaryText}>{summary}</Text>}
      {amountIssue && (
        <Text style={[styles.hint, styles.amountError]} accessibilityLiveRegion="polite">
          {amountIssue}
        </Text>
      )}
    </View>
  );
}
