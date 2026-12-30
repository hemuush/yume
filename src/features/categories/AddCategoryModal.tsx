import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { selectedFill } from '@/theme/interactionColors';
import { useState } from 'react';
import { View, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { createCategory, updateCategory } from '@/db/ledger';
import { Category, CategoryKind } from '@/types';
import { FormInput } from '@/components/FormInput';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { SwitchRow } from '@/components/SwitchRow';
import { Collapsible } from '@/components/Collapsible';
import { InsightDisclosure } from '@/components/InsightCard';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import {
  CATEGORY_COLOR_NAMES,
  CATEGORY_COLOR_PALETTE,
  modalFooterStyles as f,
  theme,
} from '@/constants/theme';
import { CATEGORY_ICON_CHOICES } from '@/constants/categories';
import { normalizeCategoryIcon } from '@/lib/categoryIcon';
import { styles } from './categories.styles';
import { errorMessage } from '@/lib/errorMessage';
import { withPressed } from '@/lib/pressed';
import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { showPrivacyReminderWarning } from '@/lib/privacyReminderFeedback';
import { categoryTone } from '@/lib/categoryTone';

/** Icons shown before "Browse all icons". */
const PREVIEW_ICON_COUNT = 24;

const KINDS: { label: string; value: CategoryKind }[] = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
];

export function AddCategoryModal({
  visible,
  category,
  allCategories,
  onClose,
  onSaved,
  onManage,
  initialKind = 'expense',
  initialParentId = null,
}: {
  visible: boolean;
  category: Category | null;
  /** Archived ones too: a category whose subcategories are all archived still can't go under another. */
  allCategories: Category[];
  onClose: () => void;
  /** Called after a save; a new category is handed over so the caller can pick it. */
  onSaved: (created?: Category) => void;
  /** Opens Archive / Delete for the category being edited — shown for your own categories only. */
  onManage?: () => void;
  initialKind?: CategoryKind;
  /** A new category starts as a subcategory of this one. */
  initialParentId?: string | null;
}) {
  const { accent } = useAccent();
  const { reveal } = useUnlockToReveal();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [parentId, setParentId] = useState<string | null>(null);
  const [color, setColor] = useState(CATEGORY_COLOR_PALETTE[0]);
  const [icon, setIcon] = useState(CATEGORY_ICON_CHOICES[0]);
  const [showAllIcons, setShowAllIcons] = useState(false);
  const [isSensitive, setIsSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'name'>(error, setError);

  // The form starts fresh each time the sheet opens (or switches to another category). Done while rendering
  // rather than in an effect, so the first painted frame is already the reset form, not last time's.
  const openKey = visible
    ? category
      ? `edit:${category.id}`
      : `new:${initialKind}:${initialParentId}`
    : null;
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  const [openedWith, setOpenedWith] = useState('');
  if (openKey !== syncedKey) {
    setSyncedKey(openKey);
    if (openKey) {
      const opened = {
        name: category?.name ?? '',
        kind: category?.kind ?? initialKind,
        parentId: category ? category.parentId : initialParentId,
        color: category?.color ?? CATEGORY_COLOR_PALETTE[0],
        icon: category ? normalizeCategoryIcon(category.icon) : CATEGORY_ICON_CHOICES[0],
        // Its own flag: one inherited from a hidden parent shows below, but isn't this category's to switch.
        isSensitive: category?.ownIsSensitive ?? category?.isSensitive ?? false,
      };
      setOpenedWith(JSON.stringify(opened));
      setName(opened.name);
      setKind(opened.kind);
      setParentId(opened.parentId);
      setColor(opened.color);
      setIcon(opened.icon);
      setIsSensitive(opened.isSensitive);
      setShowAllIcons(false);
      setError(null);
    }
  }
  const askThenClose = useConfirmClose(
    () => JSON.stringify({ name, kind, parentId, color, icon, isSensitive }) !== openedWith,
    onClose
  );

  // Parents must be top-level: only one nesting level. A category with children can't become a subcategory
  // (mirrors createCategory/updateCategory in src/db/ledger.ts).
  const thisHasChildren = !!category && allCategories.some((c) => c.parentId === category.id);
  const eligibleParents = allCategories.filter(
    (c) => c.kind === kind && !c.parentId && !c.archived && c.id !== category?.id
  );
  // Categories with children and built-ins have no available parent change, so omit the picker.
  const showParentPicker = !thisHasChildren && !category?.isSystem;

  const onKindChange = (next: CategoryKind) => {
    setKind(next);
    setParentId(null); // a parent from the other kind would no longer be valid
  };

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      problem.fail('name', 'Enter a name');
      return;
    }
    // Switched off, or moved out from under a sensitive parent: its hidden amounts would show.
    const staysHidden = isSensitive || !!allCategories.find((c) => c.id === parentId)?.isSensitive;
    if (category?.isSensitive && !staysHidden && !(await reveal())) return;
    setSaving(true);
    try {
      if (category) {
        const refreshed = await updateCategory(category.id, {
          name: name.trim(),
          icon,
          color,
          parentId,
          isSensitive,
        });
        if (refreshed === false) showPrivacyReminderWarning();
      } else {
        const created = await createCategory(
          { name: name.trim(), kind, color, icon, parentId, isSensitive },
          showPrivacyReminderWarning
        );
        onSaved(created);
        return;
      }
      onSaved();
    } catch (e) {
      const message = errorMessage(e);
      if (message.includes('a category called') || message.includes('category called “'))
        problem.fail('name', message);
      else setError(message);
    } finally {
      setSaving(false);
    }
  };
  const submitOnce = useSaveOnce(submit);

  const isSystem = !!category?.isSystem;

  const tone = categoryTone(color);
  const parent = allCategories.find((c) => c.id === parentId);
  const parentName = parent?.name;
  // Under a parent marked sensitive, a subcategory is hidden with it (db/spendSql.ts sensitiveOf).
  const hiddenWithParent = !!parent?.isSensitive;
  // The first icons, with the picked one in the last place when it is further down the list (or not on it).
  const previewIcons = CATEGORY_ICON_CHOICES.slice(0, PREVIEW_ICON_COUNT);
  if (!previewIcons.includes(icon)) previewIcons[previewIcons.length - 1] = icon;
  const iconCell = (iconName: string) => (
    <Pressable
      key={iconName}
      onPress={() => setIcon(iconName)}
      accessibilityRole="button"
      accessibilityLabel={`${iconName.replace(/-/g, ' ')} icon`}
      accessibilityState={{ selected: icon === iconName }}
      style={withPressed([
        styles.iconChoice,
        icon === iconName && [
          styles.iconChoiceActive,
          { backgroundColor: tone?.fill ?? theme.colors.surfaceAlt },
        ],
      ])}
    >
      <CategoryGlyph
        name={iconName}
        color={icon === iconName ? (tone?.glyph ?? theme.colors.ink) : theme.colors.ink}
        size={22}
      />
    </Pressable>
  );
  return (
    <ModalSheet
      dismissible={!saving}
      title={category ? 'Edit category' : 'New category'}
      visible={visible}
      onClose={askThenClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : category ? 'Save changes' : 'Create category'}
            onPress={submitOnce}
            disabled={saving}
          />
        </View>
      }
    >
      {/* The picked colour and icon live here, beside the name, instead of a separate preview card. */}
      <View style={styles.identityRow}>
        <View
          testID="preview"
          style={[styles.identityDisc, { backgroundColor: tone?.fill ?? theme.colors.surfaceAlt }]}
        >
          <CategoryGlyph name={icon} color={tone?.glyph ?? theme.colors.ink} size={24} />
        </View>
        <View style={styles.identityName}>
          <FormInput
            label="Name"
            error={problem.at('name')}
            value={name}
            onChangeText={setName}
            maxLength={80}
            placeholder="e.g. Pet Care"
            editable={!isSystem}
          />
        </View>
      </View>
      {isSystem ? (
        <Text style={styles.modalHint}>
          Built-in category. Yume files entries under it, so its name, type and parent are fixed.
        </Text>
      ) : category ? (
        <Text style={styles.modalHint}>
          {kind === 'income' ? 'Income' : 'Expense'} category. The type can’t be changed.
        </Text>
      ) : (
        <SheetTabs options={KINDS} value={kind} onChange={onKindChange} />
      )}
      {showParentPicker && (
        <InsightDisclosure
          key={openKey}
          title={category?.parentId ? 'Move to another category' : 'Parent category (optional)'}
        >
          <View style={styles.chipRow}>
            <Pressable
              onPress={() => setParentId(null)}
              accessibilityRole="radio"
              accessibilityLabel={category?.parentId ? 'Top level, no parent category' : 'No parent category'}
              accessibilityState={{ selected: parentId === null, checked: parentId === null }}
              style={withPressed([
                styles.parentChip,
                parentId === null && [
                  { backgroundColor: selectedFill(accent), borderColor: selectedFill(accent) },
                ],
              ])}
            >
              <Text style={styles.parentChipText}>{category?.parentId ? 'Top level' : 'None'}</Text>
            </Pressable>
            {eligibleParents.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setParentId(p.id)}
                accessibilityRole="radio"
                accessibilityLabel={`Inside ${p.name}`}
                accessibilityState={{ selected: parentId === p.id, checked: parentId === p.id }}
                style={withPressed([
                  styles.parentChip,
                  parentId === p.id && [
                    { backgroundColor: selectedFill(accent), borderColor: selectedFill(accent) },
                  ],
                ])}
              >
                <Text style={styles.parentChipText}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
          {parentId && (
            <Text style={styles.modalHint}>
              {category?.parentId && parentId !== category.parentId ? 'Will move to' : 'A subcategory of'}{' '}
              {parentName}. Counted in its total.
            </Text>
          )}
        </InsightDisclosure>
      )}
      <View style={styles.appearance}>
        <Text style={styles.pickerLabel}>Colour</Text>
        <View style={styles.colorRow}>
          {CATEGORY_COLOR_PALETTE.map((c, i) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${i + 1} of ${CATEGORY_COLOR_PALETTE.length}`}
              accessibilityValue={{ text: CATEGORY_COLOR_NAMES[i] }}
              accessibilityState={{ selected: color === c }}
              style={withPressed([styles.colorSwatch, color === c && styles.colorSwatchActive])}
            >
              <View style={[styles.colorSwatchFill, { backgroundColor: c }]}>
                {color === c && <Feather name="check" size={17} color={theme.colors.onFlat} />}
              </View>
            </Pressable>
          ))}
        </View>
        <Text style={styles.pickerLabel}>Icon</Text>
        <View style={styles.iconGrid}>
          {(showAllIcons ? CATEGORY_ICON_CHOICES.slice(0, PREVIEW_ICON_COUNT) : previewIcons).map(iconCell)}
        </View>
        <Collapsible open={showAllIcons}>
          {() => (
            <View style={[styles.iconGrid, styles.iconGridMore]}>
              {CATEGORY_ICON_CHOICES.slice(PREVIEW_ICON_COUNT).map(iconCell)}
            </View>
          )}
        </Collapsible>
        <Pressable
          onPress={() => {
            haptics.tap();
            setShowAllIcons((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityLabel={showAllIcons ? 'Show less, icons' : 'Browse all icons'}
          accessibilityState={{ expanded: showAllIcons }}
          style={withPressed(styles.moreIcons)}
        >
          <Text style={styles.moreIconsText}>{showAllIcons ? 'Show less' : 'Browse all icons'}</Text>
          <Feather
            name={showAllIcons ? 'chevron-up' : 'chevron-down'}
            size={15}
            color={theme.colors.textSecondary}
          />
        </Pressable>
      </View>
      <SwitchRow
        title="Treat as sensitive"
        hint={
          hiddenWithParent
            ? `Hidden along with ${parentName}, which is marked sensitive. Change it there.`
            : 'Masks its amounts while “Hide amounts” is on.'
        }
        value={isSensitive || hiddenWithParent}
        onChange={setIsSensitive}
        disabled={hiddenWithParent}
      />
      {category && !category.isSystem && onManage && (
        <SheetLink label="Archive or delete" onPress={onManage} disabled={saving} />
      )}
    </ModalSheet>
  );
}
