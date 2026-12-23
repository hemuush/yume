import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ListCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { addValuations } from '@/db/valuations';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useStacked } from '@/hooks/useStacked';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { ageLabel } from '@/lib/investment';
import { formatMaskableMoney, toMinor } from '@/lib/money';
import { plural } from '@/lib/plural';
import type { Holding } from '@/lib/portfolio';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { HoldingTile } from './HoldingRow';
import type { HoldingTone } from './holdingTone';

/** The ones that need a value first, then the ones only you can value, then the ones Yume estimates. */
const orderOf = (holdings: Holding[]) =>
  [...holdings].sort(
    (a, b) =>
      Number(b.due) - Number(a.due) ||
      Number(!!a.estimate) - Number(!!b.estimate) ||
      b.valueMinor - a.valueMinor
  );

/**
 * Every holding's value on one form: fill in the ones that changed and save once. All the values are for today and are
 * saved together, each the same value update its own sheet makes.
 */
export function UpdateValuesSheet({
  visible,
  holdings,
  tones,
  today,
  onClose,
  onChanged,
}: {
  visible: boolean;
  holdings: Holding[];
  tones: Map<string, HoldingTone>;
  today: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ordered = useMemo(() => orderOf(holdings), [holdings]);
  const filled = ordered.filter((h) => typed[h.id]?.trim());

  const close = () => {
    setTyped({});
    setError(null);
    onClose();
  };
  const save = useSaveOnce(async () => {
    if (filled.length === 0) {
      close();
      return;
    }
    setError(null);
    const values = filled.map((h) => ({ holding: h, valueMinor: toMinor(parseFloat(typed[h.id])) }));
    const wrong = values.find((v) => !Number.isFinite(v.valueMinor) || v.valueMinor < 0);
    if (wrong) {
      setError(`Enter what ${wrong.holding.name} is worth`);
      return;
    }
    setSaving(true);
    try {
      await addValuations(
        today,
        values.map((v) => ({ accountId: v.holding.id, valueMinor: v.valueMinor }))
      );
      haptics.confirm();
      close();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  return (
    <ModalSheet
      dismissible={!saving}
      visible={visible}
      title="Update values"
      onClose={close}
      footer={
        <View style={f.footerCol}>
          {error && <Text style={styles.error}>{error}</Text>}
          <PrimaryButton
            loading={saving}
            disabled={saving}
            title={saving ? 'Saving…' : filled.length ? `Save ${plural(filled.length, 'value')}` : 'Done'}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <Text style={styles.hint}>Fill in the ones that changed, then save once.</Text>
      <ListCard style={styles.card}>
        {ordered.map((holding, i) => {
          const ready = !!typed[holding.id]?.trim();
          return (
            <View
              key={holding.id}
              style={[styles.row, i > 0 && styles.divider, stacked && styles.rowStacked]}
            >
              <View style={styles.who}>
                <HoldingTile holding={holding} tone={tones.get(holding.id)} />
                <View style={styles.copy}>
                  <Text style={styles.name}>{holding.name}</Text>
                  <Text style={[styles.age, ready ? styles.ready : holding.due && styles.due]}>
                    {ready
                      ? 'Ready to save'
                      : holding.estimate
                        ? `Estimated at ${holding.estimate.rateBp / 100}%`
                        : holding.ageDays == null
                          ? 'No value yet'
                          : ageLabel(holding.ageDays)}
                  </Text>
                </View>
              </View>
              <View style={stacked ? undefined : styles.field}>
                <AmountField
                  value={typed[holding.id] ?? ''}
                  onChangeText={(text) => setTyped((now) => ({ ...now, [holding.id]: text }))}
                  editable={!saving}
                  placeholder={`${holding.estimate && !hideAmounts ? '≈' : ''}${formatMaskableMoney(
                    holding.valueMinor,
                    { currency: holding.account.currency, masked: hideAmounts }
                  )}`}
                  placeholderTextColor={theme.colors.textMuted}
                  accessibilityLabel={`${holding.name}, worth today`}
                  style={[styles.input, ready && styles.inputReady]}
                />
              </View>
            </View>
          );
        })}
      </ListCard>
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hint: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary },
    card: { marginHorizontal: 0, marginTop: 8 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    rowStacked: { flexDirection: 'column', alignItems: 'stretch' },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    age: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    due: { color: theme.colors.warnInk },
    ready: { color: theme.colors.incomeText },
    field: { width: 132 },
    input: {
      minHeight: 48,
      paddingHorizontal: 12,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.surfaceAlt,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    inputReady: { borderColor: theme.colors.link },
    error: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.expenseText },
  })
);
