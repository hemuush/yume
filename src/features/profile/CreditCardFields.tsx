import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { FieldError } from '@/components/FieldError';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * A credit card's own fields (new and edit account): its limit, then the statement and due days, then the minimum due,
 * a share of the bill and the least it can be. Everything here can stay empty: no days means no bill tracking, and
 * neither minimum means the card shows none.
 */
export function CreditCardFields({
  limit,
  onLimit,
  statementDay,
  onStatementDay,
  dueDay,
  onDueDay,
  minDuePct,
  onMinDuePct,
  minDueFloor,
  onMinDueFloor,
  errorAt,
}: {
  limit: string;
  onLimit: (v: string) => void;
  statementDay: string;
  onStatementDay: (v: string) => void;
  dueDay: string;
  onDueDay: (v: string) => void;
  minDuePct: string;
  onMinDuePct: (v: string) => void;
  minDueFloor: string;
  onMinDueFloor: (v: string) => void;
  errorAt: (field: 'limit' | 'statement' | 'minDue' | 'minDueFloor') => string | null;
}) {
  return (
    <>
      <AmountField
        label="Credit limit"
        error={errorAt('limit')}
        value={limit}
        onChangeText={onLimit}
        placeholder="e.g. 100000"
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <AmountField
            decimal={false}
            label="Statement day"
            value={statementDay}
            onChangeText={onStatementDay}
            placeholder="e.g. 5"
            maxLength={2}
          />
        </View>
        <View style={styles.half}>
          <AmountField
            decimal={false}
            label="Bill due day"
            value={dueDay}
            onChangeText={onDueDay}
            placeholder="e.g. 25"
            maxLength={2}
          />
        </View>
      </View>
      <FieldError message={errorAt('statement')} />
      <Text style={styles.hint}>Both are on your card statement. Leave empty to skip bill tracking.</Text>
      <View style={styles.row}>
        <View style={styles.half}>
          <AmountField
            label="Minimum due (%)"
            error={errorAt('minDue')}
            value={minDuePct}
            onChangeText={onMinDuePct}
            placeholder="e.g. 5"
            maxLength={5}
          />
        </View>
        <View style={styles.half}>
          <AmountField
            label="At least"
            error={errorAt('minDueFloor')}
            value={minDueFloor}
            onChangeText={onMinDueFloor}
            placeholder="e.g. 200"
          />
        </View>
      </View>
      <Text style={styles.hint}>From your card’s terms, often about 5%. Leave empty to skip.</Text>
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 8 },
    half: { flex: 1 },
    // Sits under the fields and keeps the form's 14 gap before whatever follows.
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      marginTop: -6,
      marginBottom: theme.space.group,
    },
  })
);
