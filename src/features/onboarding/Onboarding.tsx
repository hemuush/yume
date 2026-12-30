import { useStacked } from '@/hooks/useStacked';
import { pickSnapshot, previewSnapshot } from '@/lib/backupImport';
import { themeInk } from '@/theme/interactionColors';
import { useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setHasOnboarded, setUserName } from '@/db/settings';
import { createAccount } from '@/db/ledger';
import { toMinor, formatMoneyDisplay } from '@/lib/money';
import { saveStarterMonth, type StarterMonthDone } from './starterMonth';
import { MonthCard, type MonthRowKey } from './MonthCard';
import { BackupSnapshot, RestoreResult } from '@/lib/backup';
import { NO_FOLDER_AFTER_RESTORE, skippedNote } from '@/features/backup/restoreNotes';
import { restoreKeepingSafetyCopy, SafetyCopyError } from '@/lib/safetyCopy';
import { resyncAfterRestore } from '@/lib/restoreSync';
import { FIRST_FILL } from '@/lib/color';
import { RestorePreviewSheet, RestorePreview } from '@/features/backup/RestorePreviewSheet';
import { AccountType } from '@/types';
import { CategoryIcon } from '@/components/CategoryIcon';
import { AmountField, AmountPadDock } from '@/components/AmountField';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { YumeLogo } from '@/components/YumeLogo';
import { withPressed } from '@/lib/pressed';
import { showAlert } from '@/components/AppDialog';
import { FormError } from '@/components/FormError';
import { errorMessage } from '@/lib/errorMessage';
import { pushOnce } from '@/lib/pushOnce';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { asSentence } from '@/lib/sentence';

/**
 * The starter accounts the last step offers: without one, a new user's first tap on + can't save (Add has
 * nothing to pick). Names are ordinary and editable later on the You tab.
 */
interface StarterAccount {
  key: string;
  type: AccountType;
  name: string;
  icon: string;
  color: string;
}
const starterAccounts = (): StarterAccount[] => [
  { key: 'bank', type: 'bank', name: 'Bank account', icon: 'bank', color: theme.colors.primary },
  { key: 'cash', type: 'cash', name: 'Cash', icon: 'cash', color: theme.colors.gold },
  { key: 'upi', type: 'wallet', name: 'UPI wallet', icon: 'wallet', color: theme.colors.accent },
];

/**
 * Rendered directly by the root layout, not pushed as a route: expo-router picks the first screen from the
 * launch URL ("/"), so `initialRouteName="onboarding"` on the Stack was ignored.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  useSchemeVersion();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const { accent } = useAccent();
  const ink = themeInk(accent);
  const insets = useSafeAreaInsets();
  const stacked = useStacked();
  const [name, setName] = useState('');
  const [nameFocused, setNameFocused] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({ bank: true, cash: true, upi: false });
  const [openings, setOpenings] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [monthAmounts, setMonthAmounts] = useState<Record<MonthRowKey, string>>({ pay: '', rent: '' });
  const [monthDays, setMonthDays] = useState<Record<MonthRowKey, number>>({ pay: 1, rent: 5 });
  const [monthError, setMonthError] = useState<string | null>(null);
  // Starter accounts already created — a retry after a partial failure must
  // never create the same account twice.
  const createdKeys = useRef(new Set<string>());
  // The same for pay and rent: what a failed save already wrote stays written.
  const monthDone = useRef<StarterMonthDone>(new Set());
  const [pendingRestore, setPendingRestore] = useState<{
    snapshot: BackupSnapshot;
    preview: RestorePreview;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  /** Creates the picked starter accounts. False if any failed (the user stays on this step to retry or skip). */
  const createPickedAccounts = async (): Promise<boolean> => {
    for (const starter of starterAccounts()) {
      if (!picked[starter.key] || createdKeys.current.has(starter.key)) continue;
      const typedMinor = toMinor(parseFloat(openings[starter.key] || '0'));
      try {
        await createAccount({
          name: starter.name,
          type: starter.type,
          openingBalanceMinor: Number.isFinite(typedMinor) ? typedMinor : 0,
        });
        createdKeys.current.add(starter.key);
      } catch {
        return false;
      }
    }
    return true;
  };

  const monthMinor = (key: MonthRowKey) => {
    const minor = toMinor(parseFloat(monthAmounts[key] || '0'));
    return Number.isFinite(minor) && minor > 0 ? minor : 0;
  };
  const payMinor = monthMinor('pay');
  const rentMinor = monthMinor('rent');
  const leftMinor = payMinor - rentMinor;
  const perDay = Math.round(leftMinor / 30 / 100) * 100;

  // One button does it all: create what was ticked, save pay and rent if typed, then finish. A failure stays
  // here with a message; pressing again retries without repeating what already worked.
  const getStarted = () =>
    runAction(async () => {
      setAccountsError(null);
      setMonthError(null);
      const hasMonth = payMinor > 0 || rentMinor > 0;
      // Pay and rent need an account to sit in: say so rather than finishing without them.
      if (hasMonth && createdKeys.current.size === 0 && !Object.values(picked).some(Boolean)) {
        setMonthError('Tick an account above for this to go into, or clear the amounts.');
        return;
      }
      setCreating(true);
      const ok = await createPickedAccounts();
      if (!ok) {
        setCreating(false);
        setAccountsError('Couldn’t add every account. Try again, or skip and add them later on the You tab.');
        return;
      }
      if (hasMonth) {
        try {
          await saveStarterMonth(
            { payMinor, payDay: monthDays.pay, rentMinor, rentDay: monthDays.rent },
            undefined,
            monthDone.current
          );
        } catch (e) {
          setCreating(false);
          setMonthError(
            `Couldn’t save that: ${asSentence(errorMessage(e))} Try again, or skip and add it later in Scheduled.`
          );
          return;
        }
      }
      setCreating(false);
      await finish();
    });

  const finish = async () => {
    try {
      if (name.trim()) await setUserName(name);
      await setHasOnboarded(true);
    } catch {
      // A failed write must never trap a first-run user here: worst case (setHasOnboarded failing) onboarding
      // reappears next launch, which is recoverable; being stuck with no error UI or retry is not.
    } finally {
      onDone();
    }
  };

  /**
   * "I have a Yume backup": a new-phone user picks their backup file and lands in the app with everything
   * back. Same preview as the Backup screen; Cancel leaves them on this slide.
   */
  const pickBackup = async () => {
    try {
      const snapshot = await pickSnapshot();
      if (snapshot) setPendingRestore({ snapshot, preview: await previewSnapshot(snapshot) });
    } catch (e) {
      showAlert('Couldn’t open that backup', errorMessage(e));
    }
  };

  const restorePending = () =>
    runAction(async () => {
      if (!pendingRestore) return;
      const { snapshot, preview } = pendingRestore;
      setRestoring(true);
      let result: RestoreResult;
      try {
        try {
          result = await restoreKeepingSafetyCopy(snapshot);
        } catch (e) {
          // A first-run phone has nothing worth a safety copy, so if saving that empty copy fails, restoring
          // loses nothing. With data already here, stop; the Backup screen can do it knowingly.
          if (
            !(e instanceof SafetyCopyError) ||
            preview.current.entries > 0 ||
            preview.current.accounts > 0 ||
            preview.current.loans > 0
          )
            throw e;
          result = await restoreKeepingSafetyCopy(snapshot, { withoutCopy: true });
        }
      } catch (e) {
        setRestoring(false);
        setPendingRestore(null);
        showAlert('Couldn’t restore that backup', errorMessage(e));
        return;
      }
      try {
        await resyncAfterRestore();
      } catch {
        // The data is already restored; a failed resync (notifications, widgets) only means those catch up on
        // the next launch. Never let it strand the user on this screen.
      } finally {
        setRestoring(false);
        setPendingRestore(null);
      }
      await finish();
      // The old phone's folder can't be used from this one, so nothing is backed up here until one is chosen.
      const notice = [result.wishlistNotice, skippedNote(result.skippedColumns), NO_FOLDER_AFTER_RESTORE]
        .filter(Boolean)
        .join('\n\n');
      showAlert('Restore complete', notice, [
        { text: 'Later', style: 'cancel' },
        { text: 'Choose folder', onPress: () => pushOnce('/backup') },
      ]);
    });

  const resultLine =
    payMinor <= 0
      ? 'Add your pay to see what is left each month.'
      : leftMinor < 0
        ? 'Rent is more than pay. You can fix either later.'
        : `${formatMoneyDisplay(leftMinor)} ${rentMinor > 0 ? 'left after rent' : 'a month'} · about ${formatMoneyDisplay(perDay)} a day`;

  return (
    <View style={styles.root}>
      <AmountPadDock>
        {(scrollProps, padVisible) => (
          <KeyboardAvoidingView
            // Keyboard avoidance owns paddingBottom; the dock owns the inset while its pad is visible.
            style={[styles.container, { marginBottom: padVisible ? 0 : insets.bottom }]}
            behavior="padding"
          >
            <ScrollView
              {...scrollProps}
              style={styles.scroll}
              contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.topBar}>
                <View style={styles.brand}>
                  <YumeLogo size={20} />
                  <Text style={styles.brandText}>Yume</Text>
                </View>
                <Pressable
                  style={withPressed(styles.skip)}
                  onPress={() => runAction(finish)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Skip setup"
                >
                  <Text style={styles.skipText}>Skip setup</Text>
                </Pressable>
              </View>

              <Text style={styles.title} accessibilityRole="header">
                Welcome to Yume
              </Text>
              <Text style={styles.subtitle}>
                Everything stays on your phone. Fill in what you like; it can all change later.
              </Text>

              <Text style={styles.label} accessibilityRole="header">
                Your name
              </Text>
              <TextInput
                style={[styles.nameInput, nameFocused && styles.nameInputFocused]}
                placeholder="What should Yume call you?"
                accessibilityLabel="Your name"
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setNameFocused(false)}
                maxLength={40}
                autoCapitalize="words"
                returnKeyType="done"
              />

              <Text style={styles.label} accessibilityRole="header">
                Your accounts
              </Text>
              <View style={styles.card}>
                {starterAccounts().map((starter, i) => {
                  const on = !!picked[starter.key];
                  return (
                    <View
                      key={starter.key}
                      style={[
                        styles.accountRow,
                        stacked && styles.accountRowStacked,
                        i > 0 && styles.divider,
                      ]}
                    >
                      <Pressable
                        onPress={() => setPicked((prev) => ({ ...prev, [starter.key]: !prev[starter.key] }))}
                        style={withPressed([styles.accountHead, stacked && styles.accountHeadStacked])}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={starter.name}
                      >
                        <CategoryIcon name={starter.icon} color={starter.color} size={17} square={36} />
                        <Text style={styles.accountName}>{starter.name}</Text>
                        <View style={[styles.check, on && { backgroundColor: ink, borderColor: ink }]}>
                          {on && <Feather name="check" size={13} color={theme.colors.onInk} />}
                        </View>
                      </Pressable>
                      {on && (
                        <AmountField
                          style={[styles.balance, stacked && styles.balanceStacked]}
                          placeholder="Balance"
                          placeholderTextColor={theme.colors.textMuted}
                          value={openings[starter.key] ?? ''}
                          onChangeText={(v) => setOpenings((prev) => ({ ...prev, [starter.key]: v }))}
                          maxLength={12}
                          accessibilityLabel={`${starter.name} current balance`}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
              <Text style={styles.hint}>Tick the ones you use. Balances are optional.</Text>
              <FormError message={accountsError} style={styles.error} />

              <Text style={styles.label} accessibilityRole="header">
                Your month
              </Text>
              <MonthCard
                amounts={monthAmounts}
                days={monthDays}
                onAmount={(key, v) => setMonthAmounts((prev) => ({ ...prev, [key]: v }))}
                onDay={(key, day) => setMonthDays((prev) => ({ ...prev, [key]: day }))}
              />
              <Text
                style={[styles.hint, leftMinor < 0 && payMinor > 0 && styles.hintOver]}
                accessibilityLiveRegion="polite"
              >
                {resultLine}
              </Text>
              {payMinor > 0 && leftMinor >= 0 && (
                <Text style={styles.hint}>
                  {`Yume asks before saving ${rentMinor > 0 ? 'these' : 'this'} each month.`}
                </Text>
              )}
              <FormError message={monthError} style={styles.error} />
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                style={withPressed([styles.cta, { backgroundColor: ink }, creating && styles.ctaBusy])}
                onPress={getStarted}
                disabled={creating}
                accessibilityRole="button"
                accessibilityState={{ busy: creating, disabled: creating }}
                testID="onboarding-cta"
              >
                <Text style={styles.ctaText}>{creating ? 'Setting up…' : 'Get started'}</Text>
              </Pressable>
              <Pressable
                style={withPressed(styles.restoreLink)}
                onPress={() => runAction(pickBackup)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="I have a Yume backup"
              >
                <Feather name="download" size={14} color={theme.colors.link} />
                <Text style={styles.restoreLinkText}>I have a Yume backup</Text>
              </Pressable>
            </View>

            <RestorePreviewSheet
              preview={pendingRestore?.preview ?? null}
              busy={restoring}
              onCancel={() => setPendingRestore(null)}
              onRestore={restorePending}
            />
          </KeyboardAvoidingView>
        )}
      </AmountPadDock>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.colors.background },
    container: { flex: 1, backgroundColor: theme.colors.background },
    scroll: { flex: 1 },
    content: { paddingHorizontal: 20, paddingBottom: 16 },
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    brandText: { fontFamily: theme.font.roundedBold, fontSize: 17, color: theme.colors.textSecondary },
    skip: {
      minHeight: 44,
      justifyContent: 'center',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 14,
    },
    skipText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 28,
      lineHeight: 32,
      color: theme.colors.textPrimary,
      marginTop: 14,
    },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textSecondary,
      marginTop: 6,
    },
    label: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginTop: 16,
      marginBottom: 6,
    },
    nameInput: {
      minHeight: 50,
      backgroundColor: theme.colors.surface,
      borderWidth: 1.5,
      borderColor: theme.colors.borderSoft,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 16,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    nameInputFocused: { borderColor: theme.colors.link },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    accountRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 8, gap: 10 },
    accountHead: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
    // Large text: the balance goes under the name, where a whole amount fits.
    accountRowStacked: {
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: 0,
      paddingLeft: 14,
      paddingRight: 14,
    },
    accountName: {
      flex: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    check: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.colors.borderSoft,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FIRST_FILL,
    },
    balance: {
      width: 104,
      minHeight: 44,
      paddingHorizontal: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      textAlign: 'right',
    },
    accountHeadStacked: { flex: 0 },
    balanceStacked: { width: '100%', marginBottom: 8 },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      marginTop: 8,
      marginHorizontal: 8,
    },
    hintOver: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    error: { marginTop: 8, marginHorizontal: 8 },
    footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
    cta: { borderRadius: theme.radius.pill, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    ctaBusy: { opacity: theme.opacity.pressed },
    ctaText: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.onInk },
    restoreLink: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    restoreLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
