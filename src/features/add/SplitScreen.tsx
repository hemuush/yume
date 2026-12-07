import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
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
import { categorySentence, categorySpoken, inParent, joinSub, parentNameOf } from '@/lib/categoryLabel';
import { formatMoneyExact } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { AmountPad } from '@/components/AmountPad';
import { applyPadKey, PadKey } from '@/lib/padMath';
import { SplitDonut } from './SplitDonut';
import { ListCard, SummaryCard } from '@/components/SummaryCard';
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
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('split');
  const { height: screenHeight } = useWindowDimensions();
  const { secondary } = useAccent();
  const [session] = useState(getSplitSession);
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
  const catOf = (p: DraftPart | undefined) => categories.find((c) => c.id === p?.categoryId);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const parentOf = (p: DraftPart | undefined) => parentNameOf(p?.categoryId, categoriesById);
  const nameOf = (key: string) => {
    const part = parts.find((p) => p.key === key);
    const cat = catOf(part);
    return cat ? categorySentence(cat.name, parentOf(part)) : 'this part';
  };
  const targetPart =
    parts.findIndex((p) => p.key === target) > 0 ? parts.find((p) => p.key === target) : undefined;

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

  const pickingKey = picking?.mode === 'change' ? picking.key : null;
  const doneButton = (
    <PrimaryButton
      title={problem ? splitProblemText(problem, parts, nameOf, money) : 'Done'}
      onPress={onDone}
      disabled={problem != null}
      style={styles.done}
    />
  );

  // The ring's legend: each part with a category and money in it, as a share of what's split so far (the
  // ring's own measure, so the two agree even while the parts run over the payment).
  const splitSoFar = amounts.reduce((a, m) => a + Math.max(0, m), 0);
  const legend = parts
    .map((p, i) => {
      const cat = categories.find((c) => c.id === p.categoryId);
      const pct = splitSoFar > 0 ? (amounts[i] / splitSoFar) * 100 : 0;
      return cat && amounts[i] > 0
        ? { key: p.key, name: cat.name, color: cat.color, pct: pct < 1 ? '<1' : String(Math.round(pct)) }
        : null;
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  return (
    <View style={styles.container}>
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
        <SummaryCard style={styles.summary}>
          <View style={styles.summaryTop}>
            <SplitDonut parts={parts} amounts={amounts} categories={categories} />
            <View style={styles.summaryText}>
              <Text style={styles.toSplit}>To split</Text>
              <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                {money(totalMinor)}
              </Text>
              {session.meta ? (
                <Text style={styles.meta} numberOfLines={2}>
                  {session.meta}
                </Text>
              ) : null}
            </View>
          </View>
          {parts.length > 1 && (
            <View style={styles.splitProgress}>
              <View style={styles.splitMetric}>
                <Text style={styles.meta}>Allocated to other parts</Text>
                <Text style={h.amount}>{money(totalMinor - rest)}</Text>
              </View>
              <View style={styles.splitMetric}>
                <Text style={styles.meta}>{rest < 0 ? 'Over the total' : 'Remainder for first part'}</Text>
                <Text style={[h.amount, rest < 0 && h.expense]}>{money(Math.abs(rest))}</Text>
              </View>
            </View>
          )}
          {legend.length > 1 && (
            <View style={styles.legend}>
              {legend.map((l) => (
                <View key={l.key} style={styles.legendItem}>
                  <View style={[styles.legendKey, { backgroundColor: l.color }]} />
                  <Text style={styles.legendText} numberOfLines={2}>
                    {l.name} {l.pct}%
                  </Text>
                </View>
              ))}
            </View>
          )}
        </SummaryCard>

        <ListCard style={styles.parts}>
          {parts.map((p, i) => {
            const cat = catOf(p);
            const amount = amounts[i];
            const first = i === 0;
            const live = targetPart?.key === p.key;
            const share = amount > 0 && totalMinor > 0 ? `${Math.round((amount / totalMinor) * 100)}%` : null;
            return (
              <View key={p.key} style={[h.row, i > 0 && h.divider]}>
                <Pressable
                  onPress={() => openPicker({ mode: 'change', key: p.key })}
                  style={withPressed(styles.pickArea)}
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
                    {(cat && parentOf(p)) || share ? (
                      <Text style={h.sub} numberOfLines={1}>
                        {joinSub([inParent(parentOf(p)), share])}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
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
                  <Pressable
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
                  </Pressable>
                )}
                {!first && (
                  <Pressable
                    onPress={() => removePart(p.key)}
                    hitSlop={8}
                    style={withPressed(styles.remove)}
                    accessibilityRole="button"
                    accessibilityLabel={`Take ${nameOf(p.key)} out of the split`}
                  >
                    <Feather name="x" size={12} color={theme.colors.textSecondary} />
                  </Pressable>
                )}
              </View>
            );
          })}
          {canAddPart(parts) && (
            <Pressable
              onPress={() => openPicker({ mode: 'add' })}
              style={withPressed([h.row, h.divider, styles.addRow])}
              accessibilityRole="button"
            >
              <Feather
                name="plus"
                size={16}
                color={parts.length < 2 ? theme.colors.textPrimary : theme.colors.textSecondary}
              />
              <Text style={[styles.addText, parts.length < 2 && styles.addTextLead]}>Add a category</Text>
            </Pressable>
          )}
        </ListCard>

        {overLine ? (
          <Text style={[styles.hint, styles.bad]}>{overLine}</Text>
        ) : parts.length < 2 ? (
          <Text style={styles.hint}>
            The first category always holds whatever the others don&rsquo;t, so the split adds up on its own.
          </Text>
        ) : null}
      </ReanimatedAnimated.ScrollView>
      <SkyHeader
        collapse={collapse}
        summary={<HeaderSummary figure={money(totalMinor)} rest="to split" dot={theme.colors.slice.spent} />}
        title="Split payment"
        expandedTitleSize={24}
        backdropColor={theme.colors.home.background}
        showBack
        closeIcon
        hideUser
        wallpaper
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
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
        ledgerStyle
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
    summary: { marginTop: 0, padding: 16 },
    toSplit: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    summaryText: { flex: 1, minWidth: 0, gap: 4 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
    legendKey: { width: 9, height: 9, borderRadius: 5 },
    legendText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    splitProgress: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
      paddingTop: 8,
    },
    splitMetric: { flexGrow: 1, flexBasis: 120, minWidth: 0, gap: 2 },
    total: { fontFamily: theme.font.bodyBold, fontSize: 22, color: theme.colors.textPrimary },
    meta: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 4 },
    parts: { marginTop: 14 },
    pickArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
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
    addRow: { minHeight: 52, gap: 8 },
    addText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    addTextLead: { color: theme.colors.textPrimary },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      marginTop: 12,
      marginHorizontal: 16,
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
      paddingTop: 12,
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
