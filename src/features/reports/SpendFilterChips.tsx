import { View, StyleSheet } from 'react-native';
import { Chip } from '@/components/Chip';
import { themedStyles } from '@/theme/themedStyles';
import type { SpendFilter } from './whatChanged';

type Flow = 'expense' | 'income';

/** What changed: all spending, or only the everyday part or the bills. */
export function SpendFilterChips({
  value,
  onChange,
}: {
  value: SpendFilter;
  onChange: (value: SpendFilter) => void;
}) {
  return (
    <ChipRow
      options={[
        { label: 'All', value: 'all' },
        { label: 'Everyday', value: 'everyday' },
        { label: 'Bills', value: 'bills' },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

/**
 * What Breakdown adds up, as one row of choices: all spending, its everyday part, its bills, or the income. An account's
 * spending has no such parts, so by account there are only the two.
 */
export function BreakdownChips({
  flow,
  filter,
  byAccount,
  onFlow,
  onFilter,
}: {
  flow: Flow;
  filter: SpendFilter;
  byAccount: boolean;
  onFlow: (flow: Flow) => void;
  onFilter: (filter: SpendFilter) => void;
}) {
  return (
    <ChipRow<SpendFilter | 'income'>
      options={[
        { label: 'Spending', value: 'all' },
        ...(byAccount
          ? []
          : [
              { label: 'Everyday', value: 'everyday' as const },
              { label: 'Bills', value: 'bills' as const },
            ]),
        { label: 'Income', value: 'income' },
      ]}
      value={flow === 'income' ? 'income' : byAccount ? 'all' : filter}
      onChange={(next) => {
        onFlow(next === 'income' ? 'income' : 'expense');
        if (next !== 'income') onFilter(next);
      }}
    />
  );
}

function ChipRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.row}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} active={value === o.value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  // Six between them, so Breakdown's four still share one line on a 360 wide phone.
  StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 8 } })
);
