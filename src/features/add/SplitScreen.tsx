import { useStacked } from '@/hooks/useStacked';
import { ScaleButton } from '@/components/ScaleButton';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { FormError } from '@/components/FormError';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ModalSheet } from '@/components/ModalSheet';
import { SoftLight } from '@/components/SoftLight';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { SCREEN, screenStyles as h } from '@/components/screenStyles';
import { childrenOf } from '@/lib/categoryTree';
import { categorySentence, categorySpoken, inParent, parentNameOf } from '@/lib/categoryLabel';
import { formatMoneyExact } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { AmountPad } from '@/components/AmountPad';
import { applyPadKey, PadKey } from '@/lib/padMath';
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
import { ROW_LAYOUT } from '@/lib/animation';

/** Which part the category sheet is for: a new one, or changing one already there. */
type Picking = { mode: 'add' } | { mode: 'change'; key: string };

/**
 * The split page: one payment spread across 2-6 categories. The first part holds what the others don't, so it
 * always adds up; Done hands parts to Add (splitSession.ts), whose Save saves them. Back leaves Add as was.
 */
export function SplitScreen() {
  const insets = useSafeAreaInsets();
  const stacked = useStacked();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('split');
  const { height: screenHeight } = useWindowDimensions();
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

  /** Rewrites the amount being typed, from its latest text, so two quick presses never start from the same stale value. */
  const typeAmount = useCallback(
    (next: (text: string) => string) =>
      setParts((prev) =>
        prev.map((p, i) => (i > 0 && p.key === target ? { ...p, amountText: next(p.amountText) } : p))
      ),
    [target]
  );
  // Kept the same while one part is typed into, so a digit does not draw the whole pad again.
  const onPadKey = useCallback((key: PadKey) => typeAmount((text) => applyPadKey(text, key)), [typeAmount]);
  const onPadClear = useCallback(() => typeAmount(() => ''), [typeAmount]);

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
  const nothingLeft = rest <= 0 && parts.length > 1;
  // Above the keys: what is wrong, or how a split works until there is a second part.
  const status = overLine
    ? { text: overLine, bad: true }
    : parts.length < 2
      ? {
          text: 'The first category keeps what the others leave.',
          bad: false,
        }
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

  return (
    <View style={styles.container}>
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={<HeaderSummary figure={money(totalMinor)} rest="to split" dot={theme.colors.slice.spent} />}
        title="Split payment"
        backdropColor={theme.colors.home.background}
        showBack
        closeIcon
        wallpaper
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: headerHeight + theme.layout.screenTopGap, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <SummaryCard style={styles.top}>
          <SoftLight />
          <Text style={styles.kicker}>To split</Text>
          <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
            {money(totalMinor)}
          </Text>
          {session.meta ? <Text style={styles.meta}>{session.meta}</Text> : null}
          {/* One bar for the whole payment, a piece per category; the rows below say the same in words. */}
          <View
            style={styles.bar}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            {parts.map((p, i) =>
              amounts[i] > 0 ? (
                <ReanimatedAnimated.View
                  key={p.key}
                  layout={ROW_LAYOUT}
                  style={[styles.piece, { flex: amounts[i], backgroundColor: toneOf(catOf(p)?.color) }]}
                />
              ) : null
            )}
          </View>
          <Text style={[styles.stays, nothingLeft && styles.bad]}>
            {nothingLeft
              ? `Nothing left for ${firstName}`
              : `${money(Math.max(0, rest))} stays in ${firstName}`}
          </Text>
        </SummaryCard>

        <ListCard>
          {parts.map((p, i) => {
            const cat = catOf(p);
            const amount = amounts[i];
            const first = i === 0;
            const live = targetPart?.key === p.key;
            const pct = amount > 0 && totalMinor > 0 ? (amount / totalMinor) * 100 : 0;
            const share = pct > 0 ? `${pct < 1 ? '<1' : Math.round(pct)}%` : null;
            return (
              <View key={p.key} style={[h.row, styles.partRow, stacked && styles.partRowStacked]}>
                {i > 0 && <View style={styles.partRule} />}
                <ScaleButton
                  onPress={() => openPicker({ mode: 'change', key: p.key })}
                  style={[styles.pickArea, stacked && styles.pickAreaStacked]}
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
                    <Text style={styles.share} numberOfLines={1}>
                      {[
                        share ?? '0%',
                        cat && parentOf(p) ? inParent(parentOf(p)) : null,
                        first ? 'The rest' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                </ScaleButton>
                {first ? (
                  <View
                    style={[styles.box, stacked && styles.boxStacked]}
                    accessible
                    accessibilityLabel={`${nameOf(p.key)} holds the rest, ${money(Math.max(0, rest))}`}
                  >
                    <Text style={[styles.boxText, nothingLeft && styles.bad]}>
                      {money(Math.max(0, rest))}
                    </Text>
                  </View>
                ) : (
                  <ScaleButton
                    onPress={() => {
                      haptics.tap();
                      setTarget(p.key);
                    }}
                    style={[styles.box, styles.boxEdge, stacked && styles.boxStacked, live && styles.boxLive]}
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
                {first ? (
                  <View style={styles.remove} />
                ) : (
                  <ScaleButton
                    onPress={() => removePart(p.key)}
                    hitSlop={8}
                    style={styles.remove}
                    accessibilityRole="button"
                    accessibilityLabel={`Take ${nameOf(p.key)} out of the split`}
                  >
                    <Feather name="x" size={16} color={theme.colors.textSecondary} />
                  </ScaleButton>
                )}
              </View>
            );
          })}
          {canAddPart(parts) && (
            <ScaleButton
              onPress={() => openPicker({ mode: 'add' })}
              style={[h.row, styles.addRow]}
              accessibilityRole="button"
            >
              <Feather name="plus" size={15} color={theme.colors.link} />
              <Text style={styles.addText}>Add a category</Text>
            </ScaleButton>
          )}
        </ListCard>
      </ReanimatedAnimated.ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        {status && <Text style={[styles.status, status.bad && styles.bad]}>{status.text}</Text>}
        {targetPart ? (
          <>
            <Text style={styles.typing} numberOfLines={2}>
              Typing into <Text style={styles.typingName}>{nameOf(targetPart.key)}</Text>
            </Text>
            <AmountPad sky onKey={onPadKey} onClear={onPadClear}>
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
        <FormError message={pickNote} style={styles.pickNote} />
        <ScrollView
          style={{ maxHeight: screenHeight * 0.62 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <CategoryPicker
            categories={categories}
            selectedId={pickingKey ? (parts.find((p) => p.key === pickingKey)?.categoryId ?? null) : null}
            onSelect={onPickCategory}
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

/** A category's chart colour, deep enough for a thin line; a part with no category yet is a quiet grey. */
const toneOf = (colour?: string) => (colour ? chartColor(colour) : theme.colors.borderSoft);

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    top: { marginTop: 0, marginBottom: 12, paddingVertical: 14, gap: 0 },
    kicker: { ...FIGURE_LABEL },
    figure: { ...FIGURE },
    meta: { ...FIGURE_SUB },
    bar: { flexDirection: 'row', gap: 3, height: 4, marginTop: 14, marginHorizontal: 24 },
    piece: { minWidth: 4, borderRadius: 2 },
    stays: { ...FIGURE_SUB, marginTop: 12 },
    partRow: { paddingVertical: 8, gap: 4 },
    // Starts under the category's name, past its icon.
    partRule: {
      position: 'absolute',
      top: 0,
      start: 36,
      end: 0,
      height: 1,
      backgroundColor: theme.colors.divider,
    },
    share: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      marginTop: 1,
      color: theme.colors.textSecondary,
    },
    pickArea: { flex: 1, flexDirection: 'row', alignItems: 'center', columnGap: 16, minWidth: 0 },
    // Large text: the category on a row of its own, its amount under it, so neither breaks mid-word.
    partRowStacked: { flexWrap: 'wrap' },
    pickAreaStacked: { flexBasis: '100%' },
    boxStacked: { flexGrow: 1 },
    placeholder: { color: theme.colors.textMuted, fontFamily: theme.font.body },
    box: {
      minWidth: 96,
      minHeight: theme.accessibility.minTouchTarget,
      alignItems: 'flex-end',
      justifyContent: 'center',
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    // An amount that can be typed is a soft field on the tile; the one being typed into has a blue edge.
    boxEdge: {
      borderRadius: theme.radius.md,
      borderWidth: 1.5,
      borderColor: 'transparent',
      backgroundColor: theme.colors.background,
    },
    boxLive: { borderColor: theme.colors.action },
    boxRow: { flexDirection: 'row', alignItems: 'center' },
    boxText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    caret: { width: 1.5, height: 15, backgroundColor: theme.colors.today, marginLeft: 2 },
    bad: { color: theme.colors.expenseText },
    // Narrow to look at, 44 wide to touch with the hit slop. The first row keeps the same space empty.
    remove: { width: 32, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
    addRow: { minHeight: 44, gap: 6, justifyContent: 'center' },
    addText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    status: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 8,
    },
    // The same dock as Add's.
    footer: {
      backgroundColor: theme.colors.home.background,
      paddingHorizontal: SCREEN.gutter,
      paddingTop: 8,
    },
    typing: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 8,
    },
    typingName: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    done: { flex: 1 },
    actionRow: { flexDirection: 'row' },
    pickNote: { marginBottom: 8 },
  })
);
