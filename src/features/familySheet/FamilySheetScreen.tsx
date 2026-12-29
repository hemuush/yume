import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { SwitchRow } from '@/components/SwitchRow';
import { SkyHeader } from '@/components/SkyHeader';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { SCREEN } from '@/components/screenStyles';
import { showAlert } from '@/components/AppDialog';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAppLock } from '@/lib/AppLockContext';
import { authenticate } from '@/lib/appLock';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { listAccounts } from '@/db/ledger';
import { listLoans } from '@/db/loans';
import { listPeople } from '@/db/people';
import { getDefaultCurrency, getFamilySheetPrefs, saveFamilySheetPrefs } from '@/db/settings';
import {
  buildFamilyData,
  familyDetail,
  familySections,
  DEFAULT_FAMILY_SHEET,
  FAMILY_NOTE_MAX,
  type FamilyData,
  type FamilyLine,
  type FamilySheetPrefs,
} from '@/lib/familySheet';
import { generateFamilySheetPdf } from '@/lib/familySheetPdf';
import { shareTempFile } from '@/lib/shareTempFile';
import { errorMessage } from '@/lib/errorMessage';
import { dayMonthYear } from '@/lib/dateLabels';
import { toLocalIsoDate } from '@/lib/date';
import { formatMaskableMoney } from '@/lib/money';
import { plural } from '@/lib/plural';

const NONE: FamilyData = { have: [], owe: [], owed: [] };

/** "4 accounts", or what to say when there is nothing of the kind. */
function counted(lines: FamilyLine[], word: string, none: string) {
  return lines.length ? plural(lines.length, word) : none;
}

/** You › Family sheet: choose what goes in, read it through, then make a PDF to share or print. */
export default function FamilySheetScreen() {
  const insets = useSafeAreaInsets();
  const { lockEnabled } = useAppLock();
  const { hideAmounts } = usePrivacy();
  const [data, setData] = useState(NONE);
  const [prefs, setPrefs] = useState(DEFAULT_FAMILY_SHEET);
  const [busy, setBusy] = useState(false);
  // The newest choices, readable at once; `dirty` while the note has typing that is not saved yet.
  const held = useRef(DEFAULT_FAMILY_SHEET);
  const dirty = useRef(false);

  const load = useCallback(async () => {
    const [accounts, loans, people, currency, saved] = await Promise.all([
      listAccounts(),
      listLoans(),
      listPeople(),
      getDefaultCurrency(),
      getFamilySheetPrefs(),
    ]);
    setData(buildFamilyData({ accounts, loans, people, currency }));
    // A reload never takes away typing that hasn't been saved.
    const next = dirty.current ? { ...saved, note: held.current.note } : saved;
    held.current = next;
    setPrefs(next);
  }, []);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  const change = (patch: Partial<FamilySheetPrefs>) => {
    held.current = { ...held.current, ...patch };
    setPrefs(held.current);
  };
  const save = useCallback(async () => {
    try {
      await saveFamilySheetPrefs(held.current);
      dirty.current = false;
    } catch (e) {
      showAlert('Couldn’t save the family sheet', errorMessage(e));
    }
  }, []);
  // Leaving with the keyboard still up fires no blur.
  useEffect(
    () => () => {
      if (dirty.current) void save();
    },
    [save]
  );
  const toggle = (patch: Partial<FamilySheetPrefs>) => {
    change(patch);
    void save();
  };

  const sections = useMemo(() => familySections(data, prefs), [data, prefs]);
  const today = toLocalIsoDate(new Date());
  const empty = sections.length === 0 && !prefs.note.trim();

  const create = useSaveOnce(async () => {
    setBusy(true);
    try {
      // The sheet is someone's money in plain text: with app lock on, the phone's unlock first.
      if (lockEnabled && !(await authenticate().catch(() => false))) return;
      if (dirty.current) await save();
      const { amounts, note } = held.current;
      const bytes = await generateFamilySheetPdf({ sections, amounts, note }, today);
      await shareTempFile(`yume-family-sheet-${today}.pdf`, bytes, {
        mimeType: 'application/pdf',
        dialogTitle: 'Family sheet',
      });
    } catch (e) {
      showAlert('Couldn’t create the family sheet', errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  if (!hasData && loadError)
    return <ScreenLoadError title="Family sheet" message={loadError} onRetry={() => void reload()} />;

  const amount = (line: FamilyLine) =>
    formatMaskableMoney(line.amountMinor, {
      currency: line.currency,
      masked: hideAmounts && line.isPrivate,
    });
  const oweHint =
    (
      [
        ['loan:', 'loan', 'loans'],
        ['account:', 'card', 'cards'],
        ['person:', 'person', 'people'],
      ] as const
    )
      .map(([prefix, one, many]) => {
        const count = data.owe.filter((line) => line.key.startsWith(prefix)).length;
        return count ? plural(count, one, many) : '';
      })
      .filter(Boolean)
      .join(', ') || 'Nothing owed';

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader title="Family sheet" showBack wallpaper />
      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bottomOffset={20}
      >
        {loadError && (
          <ScreenLoadError
            title="your data"
            message={loadError}
            onRetry={() => void reload()}
            embedded
            placement="section"
          />
        )}
        <View>
          <SwitchRow
            title="What you have"
            hint={counted(data.have, 'account', 'No accounts yet')}
            value={prefs.have}
            onChange={(have) => toggle({ have })}
            disabled={!loaded}
          />
          <SwitchRow
            title="What you owe"
            hint={oweHint}
            value={prefs.owe}
            onChange={(owe) => toggle({ owe })}
            disabled={!loaded}
          />
          <SwitchRow
            title="Owed to you"
            hint={counted(data.owed, 'balance', 'Nobody owes you')}
            value={prefs.owed}
            onChange={(owed) => toggle({ owed })}
            disabled={!loaded}
          />
          <SwitchRow
            title="Amounts"
            hint="Off lists names only"
            value={prefs.amounts}
            onChange={(amounts) => toggle({ amounts })}
            disabled={!loaded}
          />
        </View>

        <Text style={styles.label} accessibilityRole="header">
          Papers and anything else
        </Text>
        <TextInput
          accessibilityLabel="Papers and anything else"
          style={styles.note}
          value={prefs.note}
          onChangeText={(note) => {
            dirty.current = true;
            change({ note });
          }}
          onBlur={() => {
            if (dirty.current) void save();
          }}
          editable={loaded}
          multiline
          maxLength={FAMILY_NOTE_MAX}
          placeholder="Where papers are, nominees, who to call"
          placeholderTextColor={theme.colors.textMuted}
          textAlignVertical="top"
        />

        {loaded && empty ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle} accessibilityRole="header">
              Nothing to put in yet
            </Text>
            <Text style={styles.hint}>Add an account or a loan, or write a note above.</Text>
          </View>
        ) : loaded ? (
          <>
            <Text style={styles.label} accessibilityRole="header">
              Preview
            </Text>
            <View style={styles.paper}>
              <Text style={styles.paperTitle}>For my family</Text>
              <Text style={styles.hint}>Made in Yume on {dayMonthYear(today)}</Text>
              {sections.map((section) => (
                <View key={section.key} style={styles.section}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    {section.title}
                  </Text>
                  {section.lines.map((line) => (
                    <View key={line.key} style={styles.line} accessible>
                      <View style={styles.lineCopy}>
                        <Text style={styles.name}>{line.name}</Text>
                        <Text style={styles.hint}>
                          {familyDetail(line, prefs.amounts && !(hideAmounts && line.isPrivate))}
                        </Text>
                      </View>
                      {prefs.amounts && <Text style={styles.amount}>{amount(line)}</Text>}
                    </View>
                  ))}
                </View>
              ))}
              {!!prefs.note.trim() && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    Papers and anything else
                  </Text>
                  <Text style={styles.paperNote}>{prefs.note.trim()}</Text>
                </View>
              )}
            </View>
          </>
        ) : null}
      </KeyboardAwareScrollView>
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <PrimaryButton
          title="Create PDF"
          loading={busy}
          disabled={busy || !loaded || empty}
          onPress={() => void create()}
        />
        <Text style={styles.foot}>
          {hideAmounts && prefs.amounts
            ? 'Hide amounts is on here. The PDF still shows amounts.'
            : 'No account or card numbers are added.'}
        </Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap, paddingBottom: 24 },
    label: { ...SECTION_TITLE, marginTop: 4, marginBottom: 6 },
    note: {
      minHeight: 76,
      marginBottom: 12,
      padding: 12,
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
      fontFamily: theme.font.body,
      fontSize: theme.typeSize.row,
      color: theme.colors.textPrimary,
    },
    paper: {
      padding: 14,
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    paperTitle: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    section: {
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    sectionTitle: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.link },
    line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    lineCopy: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    amount: {
      flexShrink: 0,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    paperNote: {
      marginTop: 4,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    empty: { alignItems: 'center', gap: 4, paddingVertical: 28, paddingHorizontal: 16 },
    emptyTitle: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    footer: {
      padding: 16,
      paddingTop: 8,
      gap: 6,
      backgroundColor: theme.colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    foot: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      textAlign: 'center',
    },
  })
);
