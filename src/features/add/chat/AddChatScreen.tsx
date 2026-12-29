import { useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useKeyboardOpen } from '@/components/useKeyboardOpen';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarSheet } from '@/components/CalendarSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SuuIllustration } from '@/components/SuuIllustration';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useDiscardGuard } from '@/features/add/useDiscardGuard';
import { SkyHeader } from '@/components/SkyHeader';
import { AddPersonModal } from '@/features/people/AddPersonModal';
import { AddAccountModal } from '@/features/profile/AddAccountModal';
import { WithdrawalSheet } from '@/features/investments/WithdrawalSheet';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { CONTENT_ENTER } from '@/lib/animation';
import { withPressed } from '@/lib/pressed';
import { fieldLabel } from './chatEntry';
import { useChatAdd } from './useChatAdd';
import { ChatAnswers } from './ChatAnswers';
import { ChatSummary } from './ChatSummary';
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
  const chat = useChatAdd();
  const [text, setText] = useState('');
  const [calendar, setCalendar] = useState(false);
  const [addPerson, setAddPerson] = useState(false);
  const [addAccount, setAddAccount] = useState(false);
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('add-chat');
  const [barHeight, setBarHeight] = useState(0);
  const { entry, step, lookups } = chat;
  const typing = step === 'note';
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
    setText(step === 'note' ? note : '');
  }, [step, note]);

  const submit = () => {
    if (!text.trim()) return;
    Keyboard.dismiss();
    chat.submitNote(text);
  };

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
              {index === 0 && <SuuIllustration size={32} />}
              {field && entry ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Change ' + fieldLabel(entry.type, field, entry.refund) + ': ' + m.text}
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

        <ChatAnswers
          chat={chat}
          busy={busy}
          keyboardOpen={keyboardOpen}
          onAddPerson={() => setAddPerson(true)}
          onAddAccount={() => setAddAccount(true)}
          onPickDate={() => setCalendar(true)}
        />

        {(step === 'splitCategory' || step === 'splitAmount') && (
          <View style={s.noteRow}>
            <PrimaryButton title="Cancel" variant="secondary" compact onPress={chat.cancelSplitPart} />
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
              accessibilityLabel="Edit in form"
              onPress={switchToForm}
              hitSlop={8}
              style={withPressed(s.footBtn)}
            >
              <Text style={s.footText}>Edit in form</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start over"
              onPress={() => chat.reset()}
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
            chat.answer('date', iso, true);
          }}
        />
      )}
      <WithdrawalSheet ask={chat.withdrawal} onAnswer={chat.answerWithdrawal} />
      <AddPersonModal
        visible={addPerson}
        onClose={() => setAddPerson(false)}
        onCreated={() => {
          setAddPerson(false);
          chat.pickAdded('person');
        }}
      />
      <AddAccountModal
        visible={addAccount}
        onClose={() => setAddAccount(false)}
        onCreated={() => {
          setAddAccount(false);
          chat.pickAdded(step === 'toAccount' ? 'toAccount' : 'account');
        }}
      />
    </View>
  );
}
