import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { AmountPad } from '@/components/AmountPad';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ROW_GLYPH } from '@/components/rowMetrics';
import { SoftLight } from '@/components/SoftLight';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { AccountPickList } from '@/features/add/components/AccountPickList';
import { useSlow } from '@/features/add/hooks/useSlow';
import { useFontScale } from '@/hooks/useFontScale';
import { useStacked } from '@/hooks/useStacked';
import { childrenOf } from '@/lib/categoryTree';
import { addDaysToIsoDate } from '@/lib/date';
import { dayMonth, dayMonthMaybeYear } from '@/lib/dateLabels';
import { formatMaskableMoney, formatMoneyExact } from '@/lib/money';
import { hasOperator, spacedSum } from '@/lib/padMath';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { destinationAccounts, usableAccounts, usableCategories, type ChatEntry } from './chatEntry';
import { s } from './chatStyles';
import { TYPES } from './ChatSummary';
import type { useChatAdd } from './useChatAdd';

type Chat = ReturnType<typeof useChatAdd>;
type StepProps = { chat: Chat; entry: ChatEntry };

/** What the person can tap to answer the question just asked: one set of choices per step. */
export function ChatAnswers({
  chat,
  busy,
  keyboardOpen,
  onAddPerson,
  onAddAccount,
  onPickDate,
}: {
  chat: Chat;
  /** Saving, or reading the usual entries of the type just picked. */
  busy: boolean;
  keyboardOpen: boolean;
  onAddPerson: () => void;
  onAddAccount: () => void;
  onPickDate: () => void;
}) {
  const { entry, step } = chat;
  if (step === 'type')
    return chat.ready && !busy ? <TypeStep chat={chat} /> : <LoadingStep chat={chat} busy={busy} />;
  if (!entry) return null;
  switch (step) {
    case 'usual':
      return <UsualStep chat={chat} entry={entry} />;
    case 'category':
    case 'splitCategory':
      return <CategoryStep key={step} chat={chat} entry={entry} />;
    case 'amount':
    case 'splitAmount':
      return <AmountStep chat={chat} entry={entry} keyboardOpen={keyboardOpen} />;
    case 'account':
    case 'toAccount':
      return <AccountStep chat={chat} entry={entry} onAdd={onAddAccount} />;
    case 'person':
      return <PersonStep chat={chat} entry={entry} onAdd={onAddPerson} />;
    case 'direction':
      return <DirectionStep chat={chat} entry={entry} />;
    case 'date':
      return <DateStep chat={chat} entry={entry} onPickDate={onPickDate} />;
    case 'splitMore':
      return <SplitMoreStep chat={chat} />;
    default:
      return null;
  }
}

function LoadingStep({ chat, busy }: { chat: Chat; busy: boolean }) {
  const slow = useSlow(!chat.loadFailed);
  if (!slow && !chat.loadFailed) return null;
  return (
    <View style={s.loading}>
      {chat.loadFailed ? (
        <PrimaryButton
          title="Retry loading accounts"
          compact
          variant="secondary"
          onPress={() => void chat.refreshLists()}
        />
      ) : (
        <>
          <ActivityIndicator size="small" color={theme.colors.ink} />
          <Text style={s.typeHint} accessibilityLiveRegion="polite">
            {busy ? 'Finding recent entries…' : 'Loading accounts…'}
          </Text>
        </>
      )}
    </View>
  );
}

function TypeStep({ chat }: { chat: Chat }) {
  // Side by side, enlarged names would break in the middle of a word.
  const stacked = useFontScale() > theme.accessibility.reflowFontScale;
  return (
    <View style={s.typeGrid}>
      {TYPES.map((t) => {
        return (
          <Pressable
            key={t.value}
            accessibilityRole="button"
            accessibilityLabel={`Add ${t.label}`}
            onPress={() => void chat.start(t.value)}
            style={withPressed([s.typeCard, stacked && s.fullWidth])}
          >
            <View style={s.typeTitle}>
              <IconBadge>
                <Feather name={t.icon} size={ROW_GLYPH} color={badgeInk()} />
              </IconBadge>
              <Text style={s.typeLabel}>{t.label}</Text>
            </View>
            <Text style={s.typeHint}>{t.hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function UsualStep({ chat }: StepProps) {
  const stacked = useStacked();
  const { hideAmounts } = usePrivacy();
  const { lookups } = chat;
  /** A usual entry's amount, hidden for a sensitive category while savings amounts are hidden (as the form's chips). */
  const usualMoney = (u: { amountMinor: number; accountCurrency: string; isSensitive?: boolean }) =>
    formatMaskableMoney(u.amountMinor, {
      currency: u.accountCurrency,
      masked: hideAmounts && !!u.isSensitive,
      exact: true,
    });
  return (
    <View style={s.pickCard}>
      <View style={s.usualList}>
        {chat.usual.map((u, i) => (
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
            {i > 0 && <View style={s.usualRule} />}
            <CategoryIcon name={u.categoryIcon} color={u.categoryColor} />
            <View style={s.usualMid}>
              <Text style={s.usualName} numberOfLines={stacked ? undefined : 1}>
                {u.parentName ? `${u.parentName} › ${u.categoryName}` : u.categoryName}
              </Text>
              <Text style={s.typeHint} numberOfLines={stacked ? undefined : 1}>
                {lookups.accounts.find((a) => a.id === u.accountId)?.name ?? ''}
                {u.note ? ` · ${u.note}` : ''}
              </Text>
            </View>
            <Text style={s.value}>{usualMoney(u)}</Text>
          </Pressable>
        ))}
      </View>
      <PrimaryButton
        title="Something else"
        variant="secondary"
        compact
        onPress={chat.skipUsual}
        style={s.useParent}
      />
    </View>
  );
}

function CategoryStep({ chat, entry }: StepProps) {
  const { step } = chat;
  // A parent category picked while its subcategories are shown: used as it is, or one of them is tapped instead.
  const [pickedParent, setPickedParent] = useState<string | null>(null);
  const categories =
    entry.type === 'income' || entry.type === 'expense' ? usableCategories(chat.lookups, entry.type) : [];
  /** A category picked for the entry, or for the next part of a split. */
  const chooseCategory = (id: string, ticked = false) => {
    if (step === 'splitCategory') chat.pickSplitCategory(id, ticked);
    else chat.answer('category', id, ticked);
  };
  return (
    <View style={s.pickCard}>
      <CategoryPicker
        categories={categories}
        selectedId={pickedParent ?? (step === 'category' ? entry.categoryId : null)}
        onSelect={(id) => {
          // A category with subcategories shows them first: tap one, or use the parent as it is.
          if (childrenOf(categories, id).length > 0) setPickedParent(id);
          else chooseCategory(id, true);
        }}
        searchable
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
  );
}

function AmountStep({ chat, entry, keyboardOpen }: StepProps & { keyboardOpen: boolean }) {
  const { step } = chat;
  // The phone keyboard is on its way out: the pad waits for its place.
  if (keyboardOpen) return null;
  const currency = chat.lookups.accounts.find((a) => a.id === entry.accountId)?.currency;
  return (
    <View style={s.pickCard}>
      <View style={s.display} accessibilityLiveRegion="polite">
        <SoftLight size={300} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={s.displayAmount}>
          {formatMoneyExact(chat.padMinor ?? 0, currency)}
        </Text>
        {hasOperator(chat.padExpr) && <Text style={s.typeHint}>{spacedSum(chat.padExpr)}</Text>}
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
      <AmountPad sky onKey={chat.padKey} onClear={chat.clearPad}>
        <PrimaryButton
          title="Done"
          onPress={step === 'splitAmount' ? chat.finishSplitAmount : chat.finishAmount}
          disabled={chat.padMinor === null}
          style={s.done}
        />
      </AmountPad>
    </View>
  );
}

function AccountStep({ chat, entry, onAdd }: StepProps & { onAdd: () => void }) {
  const field = chat.step === 'toAccount' ? 'toAccount' : 'account';
  const accounts =
    field === 'toAccount'
      ? destinationAccounts(chat.lookups, entry.accountId)
      : usableAccounts(chat.lookups, entry.type);
  return (
    <View style={s.pickPlain}>
      {entry.type === 'friend' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not tied to an account"
          onPress={() => chat.answer('account', '')}
          style={withPressed(s.noneRow)}
        >
          <IconBadge>
            <Feather name="slash" size={ROW_GLYPH} color={badgeInk()} />
          </IconBadge>
          <Text style={s.noneText}>Not tied to an account</Text>
        </Pressable>
      )}
      <AccountPickList
        accounts={accounts}
        activeId={field === 'toAccount' ? entry.toAccountId : entry.accountId}
        onPick={(id) => chat.answer(field, id, true)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add an account"
        onPress={onAdd}
        style={withPressed(s.addRow)}
      >
        <Feather name="plus" size={16} color={theme.colors.link} />
        <Text style={s.footText}>Add an account</Text>
      </Pressable>
    </View>
  );
}

function PersonStep({ chat, entry, onAdd }: StepProps & { onAdd: () => void }) {
  const { people } = chat.lookups;
  return (
    <View style={s.pickCard}>
      {people.length > 0 && (
        <View style={s.chips}>
          {people.map((p) => (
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
        onPress={onAdd}
        style={withPressed(s.addRow)}
      >
        <Feather name="plus" size={16} color={theme.colors.link} />
        <Text style={s.footText}>{people.length > 0 ? 'Add a person' : 'Add your first person'}</Text>
      </Pressable>
    </View>
  );
}

function DirectionStep({ chat, entry }: StepProps) {
  return (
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
          <Text style={[s.bigLabel, entry.friendSign === d.value && s.onPicked]}>{d.label}</Text>
          <Text style={[s.typeHint, entry.friendSign === d.value && s.onPicked]}>{d.hint}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function DateStep({ chat, entry, onPickDate }: StepProps & { onPickDate: () => void }) {
  const { today } = chat.lookups;
  // Three across is too narrow for enlarged text: "Yesterday" would break in the middle.
  const card = [s.bigCard, useStacked() && s.fullWidth];
  const yesterday = addDaysToIsoDate(today, -1);
  /** The entry is on a day that is neither today nor yesterday. */
  const otherDay = entry.date !== today && entry.date !== yesterday;
  return (
    <View style={s.twoCards}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Today"
        accessibilityState={{ selected: entry.date === today }}
        onPress={() => chat.answer('date', today)}
        style={withPressed([card, entry.date === today && s.bigCardOn])}
      >
        <Text style={[s.bigLabel, entry.date === today && s.onPicked]}>Today</Text>
        <Text style={[s.typeHint, entry.date === today && s.onPicked]}>{dayMonth(today)}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Yesterday"
        accessibilityState={{ selected: entry.date === yesterday }}
        onPress={() => chat.answer('date', yesterday)}
        style={withPressed([card, entry.date === yesterday && s.bigCardOn])}
      >
        <Text style={[s.bigLabel, entry.date === yesterday && s.onPicked]}>Yesterday</Text>
        <Text style={[s.typeHint, entry.date === yesterday && s.onPicked]}>{dayMonth(yesterday)}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={otherDay ? `${dayMonthMaybeYear(entry.date)}. Pick another date` : 'Pick a date'}
        accessibilityState={{ selected: otherDay }}
        onPress={onPickDate}
        style={withPressed([card, otherDay && s.bigCardOn])}
      >
        <Feather name="calendar" size={18} color={otherDay ? theme.colors.onPicked : theme.colors.link} />
        <Text style={[s.bigLabel, otherDay && s.onPicked]}>
          {otherDay ? dayMonthMaybeYear(entry.date) : 'Pick a date'}
        </Text>
      </Pressable>
    </View>
  );
}

function SplitMoreStep({ chat }: { chat: Chat }) {
  return (
    <View style={s.twoCards}>
      {chat.canAddPart && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add another part"
          onPress={chat.addSplitPart}
          style={withPressed(s.bigCard)}
        >
          <Feather name="plus" size={18} color={theme.colors.link} />
          <Text style={s.bigLabel}>Add another part</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done splitting"
        onPress={chat.finishSplit}
        style={withPressed([s.bigCard, s.bigCardOn])}
      >
        <Text style={[s.bigLabel, s.onPicked]}>Done</Text>
      </Pressable>
    </View>
  );
}
