import { FormError } from '@/components/FormError';
import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { DraftCard } from '@/components/DraftCard';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { formatMoney } from '@/lib/money';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { plural } from '@/lib/plural';
import { useAccent } from '@/theme/AccentContext';
import { LoanBasicsStep, LoanStartStep } from './AddLoanSteps';
import { styles } from './loans.styles';
import { useLoanSetup } from './useLoanSetup';

/** "20 years", "1 year 6 months", "9 months" — a loan's length, for its interest line. */
function tenureLabel(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years > 0 && plural(years, 'year'), rest > 0 && plural(rest, 'month')].filter(Boolean).join(' ');
}

/** The new-loan sheet: a live card of the loan with its EMI worked out as you type, then two short steps. */
export function AddLoanModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { accent } = useAccent();
  const setup = useLoanSetup(visible, onCreated);
  const { step, direction, counterparty, rate, tenureMonths, principalMinor, previewEmi, saving, error } =
    setup;
  // Step-2 progress segment cross-fades its colour, with the app's usual reduce-motion guard.
  const reduceMotion = useReduceMotion();
  const [step2Fill] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!visible || reduceMotion) {
      step2Fill.setValue(step === 2 ? 1 : 0);
      return;
    }
    const progress = Animated.timing(step2Fill, {
      toValue: step === 2 ? 1 : 0,
      duration: DURATIONS.standard,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    progress.start();
    return () => progress.stop();
  }, [visible, step, reduceMotion, step2Fill]);

  return (
    <ModalSheet
      dismissible={!saving}
      title="Loan setup"
      visible={visible}
      onClose={onClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} style={styles.errorText} />
          <View style={f.footerRow}>
            {step === 1 ? (
              <PrimaryButton title="Next" onPress={setup.next} style={f.footerBtn} />
            ) : (
              <>
                <PrimaryButton
                  title="Back"
                  variant="secondary"
                  onPress={setup.back}
                  style={f.footerBtn}
                  disabled={saving}
                />
                <PrimaryButton
                  loading={saving}
                  title={saving ? 'Saving…' : 'Create loan'}
                  onPress={setup.submit}
                  disabled={saving}
                  style={f.footerBtn}
                />
              </>
            )}
          </View>
        </View>
      }
    >
      <DraftCard
        hue={direction === 'borrowed' ? theme.colors.idCoralDeep : theme.colors.secondary}
        icon={direction === 'borrowed' ? 'bank-outline' : 'hand-coin-outline'}
        title={counterparty.trim() || (direction === 'borrowed' ? 'New loan' : 'Money you lent')}
        kicker={[rate ? `${rate}%` : null, tenureMonths > 0 ? tenureLabel(tenureMonths) : null]
          .filter(Boolean)
          .join(' · ')}
        figure={previewEmi > 0 ? formatMoney(previewEmi) : undefined}
        per="a month"
        meta={
          previewEmi > 0
            ? `${formatMoney(Math.max(0, previewEmi * tenureMonths - principalMinor))} interest over the term`
            : 'The EMI shows once the amount, rate and tenure are in'
        }
      />
      <Text style={styles.stepLabel}>
        Step {step} of 2 · {step === 1 ? 'The loan' : 'How it started'}
      </Text>
      <View style={styles.progressRow}>
        <View style={[styles.progressSeg, { backgroundColor: accent }]} />
        <View style={styles.progressSeg}>
          <Animated.View
            style={[styles.progressSegOverlay, { backgroundColor: accent, opacity: step2Fill }]}
          />
        </View>
      </View>

      {step === 1 ? <LoanBasicsStep setup={setup} /> : <LoanStartStep setup={setup} />}
    </ModalSheet>
  );
}
