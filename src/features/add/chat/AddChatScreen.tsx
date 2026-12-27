import { useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useKeyboardOpen } from '@/components/useKeyboardOpen';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmountPad } from '@/components/AmountPad';
import { CalendarSheet } from '@/components/CalendarSheet';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SuuIllustration } from '@/components/SuuIllustration';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { AccountPickList } from '@/features/add/components/AccountPickList';
import { typeWash } from '@/features/add/addEntry';
import { useDiscardGuard } from '@/features/add/useDiscardGuard';
import { SkyHeader } from '@/components/SkyHeader';
import { AddPersonModal } from '@/features/people/AddPersonModal';
import { AddAccountModal } from '@/features/profile/AddAccountModal';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { CONTENT_ENTER } from '@/lib/animation';
import { childrenOf } from '@/lib/categoryTree';
import { addDaysToIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
import { formatMaskableMoney, formatMoneyExact } from '@/lib/money';
import { hasOperator } from '@/lib/padMath';
import { withPressed } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { destinationAccounts, fieldLabel, usableAccounts, usableCategories } from './chatEntry';
import { useChatAdd } from './useChatAdd';
import { ChatSummary, TYPES } from './ChatSummary';
import { s } from './chatStyles';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';

/**
 * Add by chat: Suu asks one thing at a time and the answer is a tap: your usual entries in one go, the form's own
 * category grid and account list, this category's usual amounts above the form's number pad, the app's calendar. Only
 * a note is ever typed, and only if you want one. The end is a summary with every field tappable (and Money back),
 * then Save, which is the form's own save (see useChatAdd).
 */
export function AddChatScreen() {
  const insets = useSafeAreaInsets();
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const chat = useChatAdd();
  /** A usual entry's amount, hidden for a sensitive category while savings amounts are hidden (as the form's chips). */
  const usualMoney = (u: { amountMinor: number; accountCurrency: string; isSensitive?: boolean }) =>
    formatMaskableMoney(u.amountMinor, {
      currency: u.accountCurrency,
      masked: hideAmounts && !!u.isSensitive,
      exact: true,
    });
  const [text, setText] = useState('');
  const [calendar, setCalendar] = useState(false);
  const [addPerson, setAddPerson] = useState(false);
  const [addAccount, setAddAccount] = useState(false);
  // A parent category picked while its subcategories are shown: used as it is, or one of them is tapped instead.
  const [pickedParent, setPickedParent] = useState<string | null>(null);
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('add-chat');
  const [barHeight, setBarHeight] = useState(0);
  const { entry, step, lookups } = chat;
  const yesterday = addDaysToIsoDate(lookups.today, -1);
  const typing = step === 'note';
  /** The entry is on a day that is neither today nor yesterday. */
  const otherDay = !!entry && entry.date !== lookups.today && entry.date !== yesterday;
  const note = entry?.note ?? '';
  const keyboardOpen = useKeyboardOpen();
  const amountStep = step === 'amount' || step === 'splitAmount';
  useLayoutEffect(() => {
    if (amountStep && keyboardOpen) Keyboard.dismiss();
  }, [amountStep, keyboardOpen]);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useLayoutEffect(() => {
    if (!typing || !keyboardOpen) {
      setKeyboardHeight(0);
      return;
    }
    setKeyboardHeight(Keyboard.metrics()?.height ?? 0);
    const shown = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardHeight(e.endCoordinates.height));
    return () => shown.remove();
  }, [typing, keyboardOpen]);
  const busy = chat.saving || (step === 'type' && !!entry);
  // An amount or a note given and not yet saved: leaving asks first, as the form does.
  const typed =
    !!entry && ((entry.amountMinor ?? 0) > 0 || !!entry.note || (amountStep && (chat.padMinor ?? 0) > 0));
  useDiscardGuard(typed && !chat.saving, undefined, chat.saving);
  const switchToForm = () => {
    if (entry) chat.editInForm();
    else router.replace('/add-transaction');
  };
  const canEditReply =
    step === 'date' ||
    step === 'direction' ||
    step === 'account' ||
    step === 'toAccount' ||
    (step === 'amount' && !chat.padExpr);

  // Follow a new step once its content has been laid out. Editing the current step leaves the scroll alone.
  const marker = `${chat.transcript.at(-1)?.id}:${step}`;
  const followed = useRef<string | null>(null);
  const reduceMotion = useReduceMotion();
  const followConversation = (promptY: number) => {
    const scroll = scrollRef.current;
    if (!scroll || followed.current === marker) return;
    const animated = followed.current !== null && !reduceMotion;
    followed.current = marker;
    // Let the native scroll view clamp short steps to the bottom. Tall pickers
    // start at the question so search and the first choices remain reachable.
    if (typing) scroll.scrollToEnd({ animated });
    else scroll.scrollTo({ y: Math.max(0, promptY - headerHeight - 8), animated });
  };
  useLayoutEffect(() => {
    setPickedParent(null);
    setText(step === 'note' ? note : '');
  }, [step, note]);

  const submit = () => {
    if (!text.trim()) return;
    Keyboard.dismiss();
    chat.submitNote(text);
  };

  /** A category picked for the entry, or for the next part of a split. */
  const chooseCategory = (id: string) => {
    if (step === 'splitCategory') chat.pickSplitCategory(id);
    else chat.answer('category', id);
  };

  const categories =
    entry && (entry.type === 'income' || entry.type === 'expense')
      ? usableCategories(lookups, entry.type)
      : [];
  const accounts = !entry
    ? []
    : step === 'toAccount'
      ? destinationAccounts(lookups, entry.accountId)
      : usableAccounts(lookups, entry.type);
  const currency = lookups.accounts.find((a) => a.id === entry?.accountId)?.currency;

  return (
    <View style={s.container}>
      <SkyHeader
        title="Add by chat"
        showBack
        wallpaper
        collapse={collapse}
        listInset={headerHeight}
        actions={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Use the form instead"
            disabled={busy || typing}
            accessibilityState={{ disabled: busy || typing }}
            onPress={switchToForm}
            style={withPressed([s.formLink, (busy || typing) && s.sendOff])}
          >
            <Feather name="edit-3" size={15} color={theme.colors.textPrimary} />
            <Text style={s.formLinkText}>Form</Text>
          </Pressable>
        }
      />
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={typing ? () => scrollRef.current?.scrollToEnd({ animated: false }) : undefined}
        contentContainerStyle={{
          paddingTop: headerHeight + 8,
          paddingBottom:
            (typing
              ? barHeight + (keyboardOpen ? Math.max(0, keyboardHeight - insets.bottom) : 0)
              : insets.bottom) + 24,
        }}
      >
        {chat.transcript.map((m, index) => {
          const own = m.from === 'you';
          const field = canEditReply && index === chat.transcript.length - 2 ? m.field : undefined;
          const latest = index === chat.transcript.length - 1;
          const content = (
            <Text
              accessibilityLiveRegion={latest && !own ? 'polite' : undefined}
              style={[s.bubbleText, own && s.bubbleTextYou]}
            >
              {m.text}
            </Text>
          );
          return (
            <Animated.View
              key={m.id}
              onLayout={latest ? (event) => followConversation(event.nativeEvent.layout.y) : undefined}
              entering={reduceMotion || m.id === 0 ? undefined : CONTENT_ENTER}
              style={[s.bubbleRow, own && s.bubbleRowYou]}
            >
              {index === 0 && <SuuIllustration size={32} animate={false} />}
              {field && entry ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Change ' + fieldLabel(entry.type, field) + ': ' + m.text}
                  style={withPressed([s.bubble, s.bubbleYou, s.editReply])}
                  onPress={() => chat.goTo(field)}
                >
                  {content}
                  <Feather name="edit-2" size={13} color={theme.colors.onInk} />
                </Pressable>
              ) : (
                <View style={[s.bubble, own ? s.bubbleYou : s.bubbleSuu]}>
                  {index === 0 && <Text style={s.suuName}>Suu</Text>}
                  {content}
                </View>
              )}
            </Animated.View>
          );
        })}

        {step === 'type' && (!chat.ready || busy) && (
          <View style={s.loading}>
            {chat.loadFailed ? (
              <PrimaryButton
                title="Retry loading accounts"
                compact
                onPress={() => void chat.refreshLists()}
              />
            ) : (
              <>
                <ActivityIndicator size="small" color={theme.colors.link} />
                <Text style={s.typeHint} accessibilityLiveRegion="polite">
                  {busy ? 'Finding recent entries…' : 'Loading accounts…'}
                </Text>
              </>
            )}
          </View>
        )}

        {step === 'type' && chat.ready && !busy && (
          <View style={s.typeGrid}>
            {TYPES.map((t) => {
              const wash = typeWash(t.value, accent);
              return (
                <Pressable
                  key={t.value}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${t.label}`}
                  onPress={() => void chat.start(t.value)}
                  style={withPressed([s.typeCard, { backgroundColor: wash.bg }])}
                >
                  <View style={s.typeTitle}>
                    <Feather name={t.icon} size={18} color={wash.accent} />
                    <Text style={[s.typeLabel, { color: wash.accent }]}>{t.label}</Text>
                  </View>
                  <Text style={s.typeHint}>{t.hint}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {entry && step === 'usual' && (
          <View style={s.pickCard}>
            {chat.usual.map((u) => (
              <Pressable
                key={`${u.categoryId}:${u.amountMinor}:${u.accountId}`}
                accessibilityRole="button"
                accessibilityLabel={[
                  u.categoryName,
                  usualMoney(u),
                  lookups.accounts.find((a) => a.id === u.accountId)?.name,
                  u.note,
                ]
                  .filter(Boolean)
                  .join(', ')}
                onPress={() => chat.pickUsual(u)}
                style={withPressed(s.usualRow)}
              >
                <CategoryIcon name={u.categoryIcon} color={u.categoryColor} />
                <View style={s.usualMid}>
                  <Text style={s.value} numberOfLines={1}>
                    {u.parentName ? `${u.parentName} › ${u.categoryName}` : u.categoryName}
                  </Text>
                  <Text style={s.typeHint} numberOfLines={1}>
                    {lookups.accounts.find((a) => a.id === u.accountId)?.name ?? ''}
                    {u.note ? ` · ${u.note}` : ''}
                  </Text>
                </View>
                <Text style={s.value}>{usualMoney(u)}</Text>
              </Pressable>
            ))}
            <PrimaryButton
              title="Something else"
              variant="secondary"
              compact
              onPress={chat.skipUsual}
              style={s.useParent}
            />
          </View>
        )}

        {entry && (step === 'category' || step === 'splitCategory') && (
          <View style={s.pickCard}>
            <CategoryPicker
              categories={categories}
              selectedId={pickedParent ?? (step === 'category' ? entry.categoryId : null)}
              onSelect={(id) => {
                // A category with subcategories shows them first: tap one, or use the parent as it is.
                if (childrenOf(categories, id).length > 0) setPickedParent(id);
                else chooseCategory(id);
              }}
              variant="medal"
              searchable
              compact
            />
            {pickedParent && (
              <PrimaryButton
                title={`Use ${categories.find((c) => c.id === pickedParent)?.name ?? 'this'}`}
                variant="secondary"
                compact
                onPress={() => chooseCategory(pickedParent)}
                style={s.useParent}
              />
            )}
          </View>
        )}

        {entry && amountStep && !keyboardOpen && (
          <View style={s.pickCard}>
            <View style={s.display} accessibilityLiveRegion="polite">
              <Text numberOfLines={1} adjustsFontSizeToFit style={s.displayAmount}>
                {formatMoneyExact(chat.padMinor ?? 0, currency)}
              </Text>
              {hasOperator(chat.padExpr) && <Text style={s.typeHint}>{chat.padExpr}</Text>}
            </View>
            {step === 'amount' && chat.amountChips.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={s.amountChips}
              >
                {chat.amountChips.map((minor) => (
                  <Chip
                    key={minor}
                    label={formatMoneyExact(minor, currency)}
                    active={chat.padMinor === minor}
                    onPress={() => chat.answer('amount', minor)}
                  />
                ))}
              </ScrollView>
            )}
            <AmountPad onKey={chat.padKey} onClear={chat.clearPad}>
              <PrimaryButton
                title="Done"
                onPress={step === 'splitAmount' ? chat.finishSplitAmount : chat.finishAmount}
                disabled={chat.padMinor === null}
                style={s.done}
              />
            </AmountPad>
          </View>
        )}

        {entry && (step === 'account' || step === 'toAccount') && (
          <View style={s.pickCard}>
            {entry.type === 'friend' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Not tied to an account"
                onPress={() => chat.answer('account', '')}
                style={withPressed(s.noneRow)}
              >
                <Feather name="slash" size={16} color={theme.colors.textSecondary} />
                <Text style={s.noneText}>Not tied to an account</Text>
              </Pressable>
            )}
            <AccountPickList
              accounts={accounts}
              activeId={step === 'toAccount' ? entry.toAccountId : entry.accountId}
              onPick={(id) => chat.answer(step as 'account' | 'toAccount', id)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add an account"
              onPress={() => setAddAccount(true)}
              style={withPressed(s.noneRow)}
            >
              <Feather name="plus" size={16} color={theme.colors.link} />
              <Text style={s.footText}>Add an account</Text>
            </Pressable>
          </View>
        )}

        {entry && step === 'person' && (
          <View style={s.pickCard}>
            {lookups.people.length > 0 && (
              <View style={s.chips}>
                {lookups.people.map((p) => (
                  <Chip
                    key={p.id}
                    label={p.name}
                    active={entry.personId === p.id}
                    onPress={() => chat.answer('person', p.id)}
                  />
                ))}
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a person"
              onPress={() => setAddPerson(true)}
              style={withPressed(s.noneRow)}
            >
              <Feather name="plus" size={16} color={theme.colors.link} />
              <Text style={s.footText}>
                {lookups.people.length > 0 ? 'Add a person' : 'Add your first person'}
              </Text>
            </Pressable>
          </View>
        )}

        {entry && step === 'direction' && (
          <View style={s.twoCards}>
            {(
              [
                { label: 'I gave', hint: 'They owe me', value: 1 },
                { label: 'I got', hint: 'I owe them', value: -1 },
              ] as const
            ).map((d) => (
              <Pressable
                key={d.value}
                accessibilityRole="button"
                accessibilityLabel={d.label}
                accessibilityHint={d.hint}
                accessibilityState={{ selected: entry.friendSign === d.value }}
                onPress={() => chat.answer('direction', d.value)}
                style={withPressed([s.bigCard, entry.friendSign === d.value && s.bigCardOn])}
              >
                <Text style={s.bigLabel}>{d.label}</Text>
                <Text style={s.typeHint}>{d.hint}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {entry && step === 'date' && (
          <View style={s.twoCards}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Today"
              accessibilityState={{ selected: entry.date === lookups.today }}
              onPress={() => chat.answer('date', lookups.today)}
              style={withPressed([s.bigCard, entry.date === lookups.today && s.bigCardOn])}
            >
              <Text style={s.bigLabel}>Today</Text>
              <Text style={s.typeHint}>{dayMonth(lookups.today)}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Yesterday"
              accessibilityState={{ selected: entry.date === yesterday }}
              onPress={() => chat.answer('date', yesterday)}
              style={withPressed([s.bigCard, entry.date === yesterday && s.bigCardOn])}
            >
              <Text style={s.bigLabel}>Yesterday</Text>
              <Text style={s.typeHint}>{dayMonth(yesterday)}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={otherDay ? `${dayMonth(entry.date)}. Pick another date` : 'Pick a date'}
              accessibilityState={{ selected: otherDay }}
              onPress={() => setCalendar(true)}
              style={withPressed([s.bigCard, otherDay && s.bigCardOn])}
            >
              <Feather name="calendar" size={18} color={theme.colors.textPrimary} />
              <Text style={s.bigLabel}>{otherDay ? dayMonth(entry.date) : 'Pick a date'}</Text>
            </Pressable>
          </View>
        )}

        {entry && step === 'splitMore' && (
          <View style={s.twoCards}>
            {chat.canAddPart && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add another part"
                onPress={chat.addSplitPart}
                style={withPressed(s.bigCard)}
              >
                <Feather name="plus" size={18} color={theme.colors.textPrimary} />
                <Text style={s.bigLabel}>Add another part</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done splitting"
              onPress={chat.finishSplit}
              style={withPressed([s.bigCard, s.bigCardOn])}
            >
              <Text style={s.bigLabel}>Done</Text>
            </Pressable>
          </View>
        )}

        {typing && (
          <View style={s.noteRow}>
            <PrimaryButton title="Cancel" variant="secondary" compact onPress={chat.cancelNote} />
            {!!note && (
              <PrimaryButton
                title="Remove note"
                variant="secondary"
                compact
                onPress={() => chat.answer('note', '')}
              />
            )}
          </View>
        )}

        {entry && step === 'summary' && chat.summary && <ChatSummary chat={chat} entry={entry} />}

        {entry && !busy && !typing && (
          <View style={s.foot}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit in the form"
              onPress={switchToForm}
              hitSlop={8}
              style={withPressed(s.footBtn)}
            >
              <Text style={s.footText}>Edit in form</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start over"
              onPress={() => chat.reset('No problem. What would you like to add?')}
              hitSlop={8}
              style={withPressed(s.footBtn)}
            >
              <Text style={s.footText}>Start over</Text>
            </Pressable>
          </View>
        )}
      </Animated.ScrollView>

      {typing && (
        <KeyboardStickyView
          enabled={keyboardOpen}
          offset={{ opened: insets.bottom }}
          style={[s.bar, { paddingBottom: insets.bottom + 10 }]}
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
        >
          <View style={s.inputRow}>
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              placeholder="Note"
              maxLength={NOTE_MAX_LENGTH}
              placeholderTextColor={theme.colors.textMuted}
              returnKeyType="done"
              submitBehavior="submit"
              autoFocus
              style={s.input}
              accessibilityLabel="Note"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!text.trim()}
              accessibilityState={{ disabled: !text.trim() }}
              onPress={submit}
              style={withPressed([s.send, !text.trim() && s.sendOff])}
            >
              <Feather name="arrow-up" size={20} color={theme.colors.onInk} />
            </Pressable>
          </View>
        </KeyboardStickyView>
      )}

      {entry && (
        <CalendarSheet
          visible={calendar}
          value={entry.date}
          quickPicks
          // Money with a friend is recorded once it has happened, as in the form.
          maxDate={entry.type === 'friend' ? lookups.today : undefined}
          onClose={() => setCalendar(false)}
          onPick={(iso) => {
            setCalendar(false);
            chat.answer('date', iso);
          }}
        />
      )}
      <AddPersonModal
        visible={addPerson}
        onClose={() => setAddPerson(false)}
        onCreated={() => {
          setAddPerson(false);
          void chat.refreshLists();
        }}
      />
      <AddAccountModal
        visible={addAccount}
        onClose={() => setAddAccount(false)}
        onCreated={() => {
          setAddAccount(false);
          void chat.refreshLists();
        }}
      />
    </View>
  );
}
