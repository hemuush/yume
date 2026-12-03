import { themeInk } from '@/theme/interactionColors';
import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, BackHandler } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setHasOnboarded, setUserName } from '@/db/settings';
import { createAccount } from '@/db/ledger';
import { formatMoney, toMinor } from '@/lib/money';
import { parseMonthDay, saveStarterMonth } from './starterMonth';
import { BackupSnapshot, summarizeSnapshot, getCurrentSummary, isTooLargeForBackup } from '@/lib/backup';
import { restoreKeepingSafetyCopy, SafetyCopyError } from '@/lib/safetyCopy';
import { resyncAfterRestore } from '@/lib/restoreSync';
import { withoutRelock } from '@/lib/appLock';
import { RestorePreviewSheet, RestorePreview } from '@/features/backup/RestorePreviewSheet';
import { AccountType } from '@/types';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SuuIllustration } from '@/components/SuuIllustration';
import { AmountField, AmountPadDock } from '@/components/AmountField';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { LinearGradient } from 'expo-linear-gradient';
import { EYEBROW } from '@/constants/textStyles';
import { YumeLogo } from '@/components/YumeLogo';
import { KickerDot } from '@/components/StripCard';
import { HeaderHills } from '@/features/home/HeaderHills';
import { withPressed } from '@/lib/pressed';
import { showAlert } from '@/components/AppDialog';
import { errorMessage } from '@/lib/errorMessage';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';

interface Slide {
  title: string;
  subtitle: string;
  pose: 'default' | 'peek' | 'sleepy';
  isNameStep?: boolean;
  isAccountsStep?: boolean;
  isMonthStep?: boolean;
}

/**
 * The starter accounts the last step offers: without one, a new user's first tap on + can't save (Add has
 * nothing to pick). Names are ordinary and editable later in Profile.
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

const SLIDES: Slide[] = [
  {
    title: 'Know what’s free to spend',
    subtitle:
      'One calm number: what is left this month after your bills and savings, and about how much that is a day. Fully offline.',
    pose: 'default',
  },
  {
    title: 'Loans, without the headache',
    subtitle:
      'EMI, interest, prepayments — Yume does the maths so you always know how close you are to done.',
    pose: 'peek',
  },
  {
    title: 'Yours, and only yours',
    subtitle:
      'Nothing leaves your phone. Back up to a folder you choose, or export a file whenever you want — never required.',
    pose: 'sleepy',
  },
  {
    title: 'What should we call you?',
    subtitle: 'Optional — you can change or add this anytime in Settings.',
    pose: 'default',
    isNameStep: true,
  },
  {
    title: 'Where does your money live?',
    subtitle: 'Pick what you use. You can rename these or add more anytime in Profile.',
    pose: 'peek',
    isAccountsStep: true,
  },
  {
    title: 'Your month',
    subtitle:
      'Your pay and rent give Yume a real “left after bills” from day one. Leave either blank to skip it.',
    pose: 'default',
    isMonthStep: true,
  },
];

/** The two rows of the month step: an amount and the day of the month it lands. */
const MONTH_ROWS = [
  { key: 'pay', label: 'Take-home pay', dayLabel: 'Paid on', icon: 'briefcase' },
  { key: 'rent', label: 'Rent', dayLabel: 'Due on', icon: 'home' },
] as const;
type MonthRowKey = (typeof MONTH_ROWS)[number]['key'];

/**
 * Rendered directly by the root layout, not pushed as a route: expo-router picks the first screen from the
 * launch URL ("/"), so `initialRouteName="onboarding"` on the Stack was ignored.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  useSchemeVersion();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const { accent, secondary } = useAccent();
  const ink = themeInk(accent);
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [name, setName] = useState('');
  const [nameFocused, setNameFocused] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({ bank: true, cash: true, upi: false });
  const [openings, setOpenings] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [monthAmounts, setMonthAmounts] = useState<Record<MonthRowKey, string>>({ pay: '', rent: '' });
  const [monthDays, setMonthDays] = useState<Record<MonthRowKey, string>>({ pay: '1', rent: '5' });
  const [monthError, setMonthError] = useState<string | null>(null);
  // Starter accounts already created — a retry after a partial failure must
  // never create the same account twice.
  const createdKeys = useRef(new Set<string>());
  const [pendingRestore, setPendingRestore] = useState<{
    snapshot: BackupSnapshot;
    preview: RestorePreview;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const isLast = index === SLIDES.length - 1;
  // The same sky as every screen's header, in the theme's colour.
  const slide = SLIDES[index];
  const compactStep = slide.isAccountsStep || slide.isMonthStep;
  const skipLabel = slide.isAccountsStep
    ? 'Skip accounts'
    : slide.isMonthStep
      ? 'Skip this step'
      : 'Skip to accounts';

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

  // The accounts step creates what was picked, then moves on to the month; with no account there is nowhere for
  // pay to land, so it finishes instead.
  const continueFromAccounts = () =>
    runAction(async () => {
      setAccountsError(null);
      setCreating(true);
      const ok = await createPickedAccounts();
      setCreating(false);
      if (!ok) {
        setAccountsError('Couldn’t add every account. Try again, or skip and add them later in Profile.');
        return;
      }
      if (createdKeys.current.size === 0) await finish();
      else setIndex(SLIDES.findIndex((s) => s.isMonthStep));
    });

  const monthMinor = (key: MonthRowKey) => {
    const minor = toMinor(parseFloat(monthAmounts[key] || '0'));
    return Number.isFinite(minor) && minor > 0 ? minor : 0;
  };
  const payMinor = monthMinor('pay');
  const rentMinor = monthMinor('rent');

  const saveMonth = () =>
    runAction(async () => {
      setMonthError(null);
      const payDay = parseMonthDay(monthDays.pay);
      const rentDay = parseMonthDay(monthDays.rent);
      if ((payMinor > 0 && payDay == null) || (rentMinor > 0 && rentDay == null)) {
        setMonthError('Pick a day from 1 to 31.');
        return;
      }
      if (payMinor > 0 || rentMinor > 0) {
        setCreating(true);
        try {
          await saveStarterMonth({ payMinor, payDay: payDay ?? 1, rentMinor, rentDay: rentDay ?? 1 });
        } catch (e) {
          setCreating(false);
          setMonthError(
            `Couldn’t save that: ${errorMessage(e)} Try again, or skip and add it later in Plan.`
          );
          return;
        }
        setCreating(false);
      }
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
      const result = await withoutRelock(() => DocumentPicker.getDocumentAsync({ type: '*/*' }));
      if (result.canceled || !result.assets?.[0]) return;
      const picked = new File(result.assets[0].uri);
      if (isTooLargeForBackup(result.assets[0].size ?? picked.size)) {
        throw new Error('That file is too large to be a Yume backup — pick a full backup Yume exported.');
      }
      const content = await picked.text();
      let snapshot: BackupSnapshot;
      try {
        snapshot = JSON.parse(content);
      } catch {
        throw new Error('That file isn’t valid JSON — pick a full backup Yume exported.');
      }
      const backup = summarizeSnapshot(snapshot);
      if (!backup) throw new Error('That file isn’t a Yume backup — pick a full backup Yume exported.');
      const exportedAt = Number.isNaN(Date.parse(snapshot.exportedAt))
        ? new Date().toISOString()
        : snapshot.exportedAt;
      const current = await getCurrentSummary();
      setPendingRestore({ snapshot, preview: { exportedAt, backup, current, lostCount: 0 } });
    } catch (e) {
      showAlert('Couldn’t open that backup', errorMessage(e));
    }
  };

  const restorePending = () =>
    runAction(async () => {
      if (!pendingRestore) return;
      const { snapshot, preview } = pendingRestore;
      setRestoring(true);
      try {
        try {
          await restoreKeepingSafetyCopy(snapshot);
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
          await restoreKeepingSafetyCopy(snapshot, { withoutCopy: true });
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
    });

  // Android back steps to the previous slide (onboarding sits outside the navigator, so nothing else would
  // catch it and the app would close).
  useEffect(() => {
    if (index === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (creating || restoring) return true;
      setIndex((i) => Math.max(0, i - 1));
      return true;
    });
    return () => sub.remove();
  }, [index, creating, restoring]);

  const next = () => {
    if (creating) return;
    if (slide.isAccountsStep) {
      void continueFromAccounts();
    } else if (isLast) {
      void saveMonth();
    } else {
      setIndex((i) => Math.min(SLIDES.length - 1, i + 1));
    }
  };

  return (
    <View style={styles.root}>
      <AmountPadDock>
        {(scrollProps, padVisible) => (
          <KeyboardAvoidingView
            // Keyboard avoidance owns paddingBottom; the dock owns the inset while its pad is visible.
            style={[styles.container, { marginBottom: padVisible ? 0 : insets.bottom }]}
            behavior="padding"
          >
            {/* The sky: the Yume mark and Skip on top, Suu in the middle, Home’s hills along the bottom. */}
            <View style={[styles.sky, { paddingTop: insets.top + 12 }]}>
              <LinearGradient
                colors={[theme.colors.home.control, theme.colors.background]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.skyBar}>
                <View style={styles.brand}>
                  <YumeLogo size={18} />
                  <Text style={styles.brandText}>Yume</Text>
                </View>
                <Pressable
                  style={withPressed(styles.skip)}
                  // The intro slides skip ahead to adding accounts; only the accounts step itself finishes, so
                  // nobody leaves setup by accident with nowhere to record a first entry.
                  onPress={
                    slide.isAccountsStep || slide.isMonthStep
                      ? () => runAction(finish)
                      : () => setIndex(SLIDES.findIndex((s) => s.isAccountsStep))
                  }
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={skipLabel}
                >
                  {/* On the accounts step, skipping also skips the ticked accounts: it says so. */}
                  <Text style={styles.skipText}>{skipLabel}</Text>
                </Pressable>
              </View>
              <View style={[styles.illustWrap, compactStep && styles.illustWrapSmall]}>
                <SuuIllustration size={compactStep ? 84 : 140} pose={slide.pose} />
              </View>
              <HeaderHills sky="transparent" primary={accent} secondary={secondary} />
            </View>

            <View style={styles.kickerRow}>
              <KickerDot color={index === 0 ? theme.colors.link : theme.colors.secondaryDeep} />
              <Text style={styles.kicker}>
                {index === 0 ? 'Welcome' : `Step ${index + 1} of ${SLIDES.length}`}
              </Text>
            </View>
            <Text style={[styles.title, compactStep && styles.titleCompact]}>{slide.title}</Text>
            <Text style={styles.subtitle}>{slide.subtitle}</Text>

            {slide.isNameStep && (
              <TextInput
                style={[styles.nameInput, nameFocused && styles.nameInputFocused]}
                placeholder="Your name"
                accessibilityLabel="Your name"
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setNameFocused(false)}
                maxLength={40}
                autoCapitalize="words"
                returnKeyType="done"
                onSubmitEditing={next}
              />
            )}

            {slide.isAccountsStep && (
              <ScrollView
                {...scrollProps}
                style={styles.accountsScroll}
                contentContainerStyle={styles.accountsList}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {starterAccounts().map((starter) => {
                  const on = !!picked[starter.key];
                  return (
                    <View key={starter.key} style={styles.accountCard}>
                      {on && <View style={[styles.accountStrip, { backgroundColor: starter.color }]} />}
                      <Pressable
                        onPress={() => setPicked((prev) => ({ ...prev, [starter.key]: !prev[starter.key] }))}
                        style={withPressed(styles.accountHead)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={starter.name}
                      >
                        <CategoryIcon name={starter.icon} color={starter.color} size={17} square={36} />
                        <Text style={styles.accountName}>{starter.name}</Text>
                        <View
                          style={[
                            styles.check,
                            on && [styles.checkOn, { backgroundColor: ink, borderColor: ink }],
                          ]}
                        >
                          {on && <Feather name="check" size={13} color={theme.colors.surface} />}
                        </View>
                      </Pressable>
                      {on && (
                        <AmountField
                          style={styles.openingInput}
                          placeholder="Current balance (optional)"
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
                {accountsError && <Text style={styles.accountsError}>{accountsError}</Text>}
              </ScrollView>
            )}

            {slide.isMonthStep && (
              <ScrollView
                {...scrollProps}
                style={styles.accountsScroll}
                contentContainerStyle={styles.accountsList}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {MONTH_ROWS.map((row) => (
                  <View key={row.key} style={styles.accountCard}>
                    <View style={styles.accountHead}>
                      <CategoryIcon name={row.icon} color={theme.colors.primary} size={17} square={36} />
                      <Text style={styles.accountName}>{row.label}</Text>
                    </View>
                    <View style={styles.monthRow}>
                      <AmountField
                        style={[styles.openingInput, styles.monthAmount]}
                        placeholder="Amount a month"
                        placeholderTextColor={theme.colors.textMuted}
                        value={monthAmounts[row.key]}
                        onChangeText={(v) => setMonthAmounts((prev) => ({ ...prev, [row.key]: v }))}
                        maxLength={12}
                        accessibilityLabel={`${row.label} a month`}
                      />
                      <View style={styles.dayBox}>
                        <Text style={styles.dayLabel}>{row.dayLabel}</Text>
                        <TextInput
                          style={styles.dayInput}
                          value={monthDays[row.key]}
                          onChangeText={(v) => setMonthDays((prev) => ({ ...prev, [row.key]: v }))}
                          keyboardType="number-pad"
                          maxLength={2}
                          accessibilityLabel={`${row.label}, day of the month`}
                        />
                      </View>
                    </View>
                  </View>
                ))}
                {payMinor > 0 && (
                  <Text style={styles.monthPreview}>
                    {rentMinor > 0
                      ? `${formatMoney(payMinor - rentMinor).replace(/^-/, '−')} left each month after rent`
                      : `${formatMoney(payMinor)} a month to plan with`}
                  </Text>
                )}
                <Text style={styles.monthNote}>
                  Both ask before they’re saved each month. Add EMIs and other bills in Plan.
                </Text>
                {monthError && <Text style={styles.accountsError}>{monthError}</Text>}
              </ScrollView>
            )}

            <View style={styles.dots}>
              {SLIDES.map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === index && { width: 20, backgroundColor: ink, opacity: 1 }]}
                />
              ))}
            </View>

            <Pressable
              style={withPressed([
                styles.cta,
                { backgroundColor: ink },
                index === 0 && styles.ctaWithLink,
                creating && styles.ctaBusy,
              ])}
              onPress={next}
              disabled={creating}
              accessibilityRole="button"
              testID="onboarding-cta"
            >
              <Text style={styles.ctaText}>{creating ? 'Setting up…' : isLast ? 'Get started' : 'Next'}</Text>
            </Pressable>

            {index === 0 && (
              <Pressable
                style={withPressed(styles.restoreLink)}
                onPress={pickBackup}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="I have a Yume backup"
              >
                <Feather name="download" size={14} color={theme.colors.link} />
                <Text style={styles.restoreLinkText}>I have a Yume backup</Text>
              </Pressable>
            )}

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
    container: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 28 },
    // Full width: undoes the page's side padding.
    sky: { marginHorizontal: -28, overflow: 'hidden' },
    skyBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 24,
    },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    brandText: { fontFamily: theme.font.roundedBold, fontSize: 13, color: theme.colors.textSecondary },
    skip: {
      minHeight: 44,
      justifyContent: 'center',
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    skipText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    illustWrap: {
      alignSelf: 'center',
      marginTop: 28,
      marginBottom: 6,
      width: 200,
      height: 170,
      alignItems: 'center',
      justifyContent: 'center',
    },
    illustWrapSmall: { marginTop: 8, marginBottom: 0, width: 120, height: 96 },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
    kicker: { ...EYEBROW, color: theme.colors.textSecondary },
    titleCompact: { marginTop: 6 },
    accountsScroll: { flexGrow: 0, flexShrink: 1, marginTop: 18, alignSelf: 'stretch' },
    accountsList: { gap: 8, paddingBottom: 4 },
    // A white card; picked, it gets a strip in the account's colour along its top.
    accountCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      padding: 10,
      paddingTop: 12,
      overflow: 'hidden',
    },
    accountStrip: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    accountHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
    accountName: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    check: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: theme.colors.borderSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkOn: { backgroundColor: theme.colors.action, borderColor: theme.colors.ink },
    openingInput: {
      marginTop: 8,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontFamily: theme.font.monoBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    monthRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 },
    monthAmount: { flex: 1, marginTop: 0 },
    dayBox: { width: 76, gap: 2 },
    dayLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: theme.colors.textSecondary,
      paddingLeft: 4,
    },
    dayInput: {
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontFamily: theme.font.monoBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    monthPreview: {
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: theme.colors.textPrimary,
      textAlign: 'center',
      marginTop: 4,
    },
    monthNote: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    accountsError: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.expenseText,
      textAlign: 'center',
      marginTop: 4,
    },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      color: theme.colors.textPrimary,
      marginTop: 8,
    },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 8,
      lineHeight: 19,
    },
    nameInput: {
      marginTop: 20,
      alignSelf: 'stretch',
      backgroundColor: theme.colors.surfaceAlt,
      borderWidth: 1.5,
      borderColor: 'transparent',
      borderRadius: theme.radius.lg,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    nameInputFocused: { backgroundColor: theme.colors.surface, borderColor: theme.colors.link },
    dots: { flexDirection: 'row', gap: 6, marginTop: 24 },
    // A plain muted fill, not an outlined dot: a hairline border was barely visible on the cream page.
    dot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.colors.textMuted,
      opacity: 0.35,
    },
    cta: {
      marginTop: 'auto',
      marginBottom: 24,
      backgroundColor: theme.colors.action,
      borderRadius: theme.radius.lg,
      paddingVertical: 15,
      alignItems: 'center',
    },
    ctaWithLink: { marginBottom: 6 },
    ctaBusy: { opacity: theme.opacity.pressed },
    restoreLink: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      marginBottom: 8,
    },
    restoreLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    ctaText: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.surface },
  })
);
