import { ScaleButton } from '@/components/ScaleButton';
import { useEffect, useId, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { GrowFill } from '@/components/GrowFill';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import { screenStyles as h } from '@/components/screenStyles';
import { childrenOf } from '@/lib/categoryTree';
import { categorySentence, categorySpoken, inParent, parentNameOf } from '@/lib/categoryLabel';
import { formatMoneyExact } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { AmountPad } from '@/components/AmountPad';
import { applyPadKey, PadKey } from '@/lib/padMath';
import { ListCard } from '@/components/SummaryCard';
import { getSplitSession, finishSplitSession, cancelSplitSession } from './splitSession';
import {
  DraftPart,
  newPartKey,
  partAmounts,
  splitProblem,
  splitProblemText,
  canAddPart,
  canRemovePart,
} from './splitDraft';
import { themedStyles } from '@/theme/themedStyles';

/** Which part the category sheet is for: a new one, or changing one already there. */
type Picking = { mode: 'add' } | { mode: 'change'; key: string };

/**
 * The split page: one payment spread across 2-6 categories. The first part holds what the others don't, so it
 * always adds up; Done hands parts to Add (splitSession.ts), whose Save saves them. Back leaves Add as was.
 */
export function SplitScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const barsKey = useId();
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('split');
  const { height: screenHeight } = useWindowDimensions();
  const { secondary } = useAccent();
  const [session] = useState(getSplitSession);
  const [categoriesById] = useState(() => new Map(session?.categories.map((c) => [c.id, c])));
  const [parts, setParts] = useState<DraftPart[]>(() => session?.parts ?? []);
  // The part the pad types into; never the first, which holds the rest.
  const [target, setTarget] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [pickNote, setPickNote] = useState<string | null>(null);
  const completed = useRef(false);
  useEffect(
    () => () => {
      if (session && !completed.current) cancelSplitSession(session);
    },
    [session]
  );

  // Reached without Add opening a split (a stale deep link): nothing to show.
  useEffect(() => {
    if (!session) {
      // A deep link has nothing below it to go back to.
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }
  }, [session]);
  if (!session) return null;

  const { totalMinor, categories, currency } = session;
  const money = (minor: number) => formatMoneyExact(minor, currency);
  const amounts = partAmounts(totalMinor, parts);
  const rest = amounts[0] ?? totalMinor;
  const problem = splitProblem(totalMinor, parts);
  const catOf = (p: DraftPart | undefined) => (p?.categoryId ? categoriesById.get(p.categoryId) : undefined);
  const parentOf = (p: DraftPart | undefined) => parentNameOf(p?.categoryId, categoriesById);
  const nameOf = (key: string) => {
    const part = parts.find((p) => p.key === key);
    const cat = catOf(part);
    return cat ? categorySentence(cat.name, parentOf(part)) : 'this part';
  };
  const targetPart = parts.find((p, i) => i > 0 && p.key === target);

  const update = (key: string, patch: Partial<DraftPart>) =>
    setParts((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const onPadKey = (key: PadKey) => {
    if (!targetPart) return;
    const targetKey = targetPart.key;
    // From the latest text, so two quick presses never start from the same stale value.
    setParts((prev) =>
      prev.map((p) => (p.key === targetKey ? { ...p, amountText: applyPadKey(p.amountText, key) } : p))
    );
  };

  const removePart = (key: string) => {
    if (!canRemovePart(parts, key)) return;
    haptics.tap();
    setParts((prev) => prev.filter((p) => p.key !== key));
    if (target === key) setTarget(null);
  };

  const openPicker = (next: Picking) => {
    setPickNote(null);
    setPicking(next);
  };

  const onPickCategory = (id: string) => {
    if (!picking) return;
    const changingKey = picking.mode === 'change' ? picking.key : null;
    if (parts.some((p) => p.categoryId === id && p.key !== changingKey)) {
      haptics.warn();
      setPickNote('That category is already in this split.');
      return;
    }
    setPickNote(null);
    let key = changingKey;
    if (key) {
      update(key, { categoryId: id });
    } else {
      key = newPartKey();
      const added = key;
      setParts((prev) => [...prev, { key: added, categoryId: id, amountText: '' }]);
      // A new part is the one you'll type next.
      setTarget(added);
    }
    // A category with subcategories stays open for them, now as a change to this same part.
    if (childrenOf(categories, id).length > 0) setPicking({ mode: 'change', key });
    else setPicking(null);
  };

  const onDone = () => {
    if (problem || completed.current) return;
    completed.current = true;
    finishSplitSession(parts);
    router.back();
  };

  const overLine =
    problem?.kind === 'over'
      ? problem.overMinor > 0
        ? `The other parts come to ${money(problem.overMinor)} more than the whole payment.`
        : `That leaves nothing for ${nameOf(parts[0]?.key ?? '')}.`
      : null;

  const firstName = nameOf(parts[0]?.key ?? '');
  const status = overLine
    ? { text: overLine, bad: true }
    : parts.length < 2
      ? {
          text: 'The first category holds whatever the others don’t, so the split adds up on its own.',
          bad: false,
        }
      : {
          text: `${money(Math.max(0, rest))} stays in ${firstName} · all of ${money(totalMinor)} is split`,
          bad: false,
        };

  const pickingKey = picking?.mode === 'change' ? picking.key : null;
  const doneButton = (
    <PrimaryButton
      title={problem ? splitProblemText(problem, parts, nameOf, money) : 'Done'}
      onPress={onDone}
      disabled={problem != null}
      style={styles.done}
    />
  );

  return (
    <View style={styles.container}>
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={<HeaderSummary figure={money(totalMinor)} rest="to split" dot={theme.colors.slice.spent} />}
        title="Split payment"
        subtitle={[`${money(totalMinor)} to split`, session.meta].filter(Boolean).join(' · ')}
        backdropColor={theme.colors.home.background}
        showBack
        closeIcon
        hideUser
        wallpaper
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}

        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + theme.layout.screenTopGap, paddingBottom: 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <ListCard style={styles.parts}>
          {parts.map((p, i) => {
            const cat = catOf(p);
            const amount = amounts[i];
            const first = i === 0;
            const live = targetPart?.key === p.key;
            const pct = amount > 0 && totalMinor > 0 ? (amount / totalMinor) * 100 : 0;
            const barPct = Math.min(100, Math.round(pct));
            const share = pct > 0 ? `${pct < 1 ? '<1' : Math.round(pct)}%` : null;
            return (
              <View key={p.key} style={[h.row, i > 0 && h.divider]}>
                <ScaleButton
                  onPress={() => openPicker({ mode: 'change', key: p.key })}
                  style={styles.pickArea}
                  accessibilityRole="button"
                  accessibilityLabel={`${cat ? categorySpoken(cat.name, parentOf(p)) : 'No category yet'}. Change category`}
                >
                  <CategoryIcon
                    name={cat?.icon ?? 'tag-outline'}
                    color={cat?.color ?? theme.colors.inkHairline}
                  />
                  <View style={h.mid}>
                    <Text style={[h.title, !cat && styles.placeholder]} numberOfLines={2}>
                      {cat ? cat.name : 'Pick a category'}
                    </Text>
                    {cat && parentOf(p) ? (
                      <Text style={h.sub} numberOfLines={1}>
                        {inParent(parentOf(p))}
                      </Text>
                    ) : null}
                    <View style={styles.shareRow}>
                      <View style={styles.shareTrack}>
                        <GrowFill
                          animKey={`${barsKey}:${p.key}`}
                          pct={barPct}
                          style={[
                            styles.shareFill,
                            { backgroundColor: cat?.color ?? theme.colors.inkHairline },
                          ]}
                        />
                      </View>
                      <Text style={styles.sharePct}>{share ?? '0%'}</Text>
                    </View>
                  </View>
                </ScaleButton>
                {first ? (
                  <View
                    style={[
                      styles.box,
                      styles.restBox,
                      { backgroundColor: shade(secondary, 94) },
                      rest <= 0 && parts.length > 1 && styles.restBoxBad,
                    ]}
                    accessible
                    accessibilityLabel={`${nameOf(p.key)} holds the rest, ${money(Math.max(0, rest))}`}
                  >
                    <Text style={[styles.restLabel, rest <= 0 && parts.length > 1 && styles.bad]}>
                      The rest
                    </Text>
                    <Text
                      style={[styles.boxText, styles.restText, rest <= 0 && parts.length > 1 && styles.bad]}
                    >
                      {money(Math.max(0, rest))}
                    </Text>
                  </View>
                ) : (
                  <ScaleButton
                    onPress={() => {
                      haptics.tap();
                      setTarget(p.key);
                    }}
                    style={[styles.box, live && styles.boxLive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: live }}
                    accessibilityLabel={`${nameOf(p.key)} amount, ${money(amount)}. Type it`}
                  >
                    <View style={styles.boxRow}>
                      <Text style={[styles.boxText, amount <= 0 && styles.placeholder]}>{money(amount)}</Text>
                      {live && <View style={styles.caret} />}
                    </View>
                  </ScaleButton>
                )}
                {!first && (
                  <ScaleButton
                    onPress={() => removePart(p.key)}
                    hitSlop={8}
                    style={styles.remove}
                    accessibilityRole="button"
                    accessibilityLabel={`Take ${nameOf(p.key)} out of the split`}
                  >
                    <Feather name="x" size={12} color={theme.colors.textSecondary} />
                  </ScaleButton>
                )}
              </View>
            );
          })}
          {canAddPart(parts) && (
            <ScaleButton
              onPress={() => openPicker({ mode: 'add' })}
              style={[h.row, h.divider, styles.addRow]}
              accessibilityRole="button"
            >
              <Feather
                name="plus"
                size={16}
                color={parts.length < 2 ? theme.colors.textPrimary : theme.colors.textSecondary}
              />
              <Text style={[styles.addText, parts.length < 2 && styles.addTextLead]}>Add a category</Text>
            </ScaleButton>
          )}
        </ListCard>
      </ReanimatedAnimated.ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={[styles.status, status.bad && styles.bad]}>{status.text}</Text>
        {targetPart ? (
          <>
            <Text style={styles.typing} numberOfLines={2}>
              Typing into <Text style={styles.typingName}>{nameOf(targetPart.key)}</Text>
            </Text>
            <AmountPad onKey={onPadKey} onClear={() => update(targetPart.key, { amountText: '' })}>
              {doneButton}
            </AmountPad>
          </>
        ) : (
          <View style={styles.actionRow}>{doneButton}</View>
        )}
      </View>

      {/* The sheet hugs its grid and sits on the bottom edge; the grid scrolls in
          place only when a long category list needs it. */}
      <ModalSheet
        visible={picking !== null}
        onClose={() => setPicking(null)}
        title={picking?.mode === 'add' ? 'Add a category' : 'Change category'}
        scrollable={false}
        swipeFromHeader
      >
        {pickNote && <Text style={[styles.pickNote, styles.bad]}>{pickNote}</Text>}
        <ScrollView
          style={{ maxHeight: screenHeight * 0.62 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <CategoryPicker
            categories={categories}
            selectedId={pickingKey ? (parts.find((p) => p.key === pickingKey)?.categoryId ?? null) : null}
            onSelect={onPickCategory}
            variant="medal"
            searchable
            // Already in this split: faded, so it's clear which ones are taken.
            dimmedIds={parts
              .filter((p) => p.key !== pickingKey && p.categoryId)
              .map((p) => p.categoryId as string)}
          />
        </ScrollView>
      </ModalSheet>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    content: { paddingTop: theme.layout.screenTopGap },
    parts: { marginTop: 0 },
    shareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    shareTrack: {
      width: 90,
      height: 4,
      borderRadius: 2,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceAlt,
    },
    shareFill: { height: 4, borderRadius: 2 },
    sharePct: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textMuted },
    pickArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
    placeholder: { color: theme.colors.textMuted, fontFamily: theme.font.body },
    box: {
      minWidth: 96,
      alignItems: 'flex-end',
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    boxLive: { borderColor: theme.colors.textSecondary, backgroundColor: theme.colors.surface },
    boxRow: { flexDirection: 'row', alignItems: 'center' },
    boxText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    caret: { width: 1.5, height: 15, backgroundColor: theme.colors.action, marginLeft: 2 },
    restBox: { paddingVertical: 6, backgroundColor: theme.colors.incomeTint },
    restBoxBad: { backgroundColor: theme.colors.expenseTint },
    restLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginBottom: 1,
    },
    restText: { color: theme.colors.textPrimary },
    bad: { color: theme.colors.expenseText },
    remove: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surfaceAlt,
    },
    addRow: { minHeight: 48, gap: 8 },
    addText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    addTextLead: { color: theme.colors.textPrimary },
    status: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 8,
    },
    // A glass dock over the wallpaper.
    footer: {
      borderTopLeftRadius: theme.radius.xl2,
      borderTopRightRadius: theme.radius.xl2,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
      boxShadow: '0px -8px 24px rgba(18,19,15,0.06)',
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    typing: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      textAlign: 'center',
      marginBottom: 8,
    },
    typingName: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    done: { flex: 1 },
    actionRow: { flexDirection: 'row' },
    pickNote: { fontFamily: theme.font.bodyBold, fontSize: 12, marginBottom: 8 },
  })
);
