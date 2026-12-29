import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { SwitchRow } from '@/components/SwitchRow';
import { SegmentedControl } from '@/components/SegmentedControl';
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
  familySections,
  DEFAULT_FAMILY_SHEET,
  FAMILY_NOTE_MAX,
  type FamilyData,
  type FamilyLine,
  type FamilySheetPrefs,
} from '@/lib/familySheet';
import { layoutFamilyPictures, PICTURE_WIDTH } from '@/lib/familySheetImage';
import { shareTempFile } from '@/lib/shareTempFile';
import { errorMessage } from '@/lib/errorMessage';
import { toLocalIsoDate } from '@/lib/date';
import { plural } from '@/lib/plural';
import { FamilyPicture, type FamilyPictureHandle } from './FamilyPicture';

const NONE: FamilyData = { have: [], owe: [], owed: [] };

/** "4 accounts", or what to say when there is nothing of the kind. */
function counted(lines: FamilyLine[], word: string, none: string) {
  return lines.length ? plural(lines.length, word) : none;
}

/** You › Family sheet: choose what goes in, see the picture, then share it. */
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
  const picture = useRef<FamilyPictureHandle>(null);
  const [chosen, setChosen] = useState(0);
  const { width: screenWidth } = useWindowDimensions();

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
  const pictures = useMemo(
    () =>
      layoutFamilyPictures(
        { sections, amounts: prefs.amounts, note: prefs.note, hidePrivate: hideAmounts },
        today
      ),
    [sections, prefs.amounts, prefs.note, hideAmounts, today]
  );
  // A sheet that got shorter keeps to its last picture.
  const page = Math.min(chosen, pictures.length - 1);
  const several = pictures.length > 1;

  const share = useSaveOnce(async () => {
    setBusy(true);
    try {
      // The sheet is someone's money in plain view: with app lock on, the phone's unlock first.
      if (lockEnabled && !(await authenticate().catch(() => false))) return;
      if (dirty.current) await save();
      if (!picture.current) return;
      const bytes = await picture.current.toPng();
      await shareTempFile(`yume-family-sheet-${today}${several ? `-${page + 1}` : ''}.png`, bytes, {
        mimeType: 'image/png',
        dialogTitle: 'Family sheet',
      });
    } catch (e) {
      showAlert('Couldn’t share the family sheet', errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  if (!hasData && loadError)
    return <ScreenLoadError title="Family sheet" message={loadError} onRetry={() => void reload()} />;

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
              {several ? `Your pictures (${pictures.length})` : 'Your picture'}
            </Text>
            {several && (
              <SegmentedControl
                compact
                options={pictures.map((_, i) => ({ label: `${i + 1}`, value: `${i}` }))}
                value={`${page}`}
                onChange={(value) => setChosen(Number(value))}
              />
            )}
            <View
              style={styles.paper}
              accessible
              accessibilityRole="image"
              accessibilityLabel={pictures[page].items
                .flatMap((item) => (item.type === 'text' ? [item.text] : []))
                .join(', ')}
            >
              <FamilyPicture
                ref={picture}
                picture={pictures[page]}
                width={Math.min(screenWidth - 2 * SCREEN.gutter, PICTURE_WIDTH * 1.25)}
              />
            </View>
          </>
        ) : null}
      </KeyboardAwareScrollView>
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <PrimaryButton
          title={several ? `Share picture ${page + 1}` : 'Share picture'}
          loading={busy}
          disabled={busy || !loaded || empty}
          onPress={() => void share()}
        />
        <Text style={styles.foot}>
          {hideAmounts && prefs.amounts && data.have.some((line) => line.isPrivate)
            ? 'Hide amounts is on, so savings show as ••••.'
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
      alignSelf: 'center',
      overflow: 'hidden',
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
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
