import { Collapsible } from '@/components/Collapsible';
import { useState } from 'react';
import { Keyboard } from 'react-native';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { Category } from '@/types';
import { haptics } from '@/lib/haptics';

/** A wish's or a purchase's category: a button naming it that opens the picker, and a way to clear it when optional. */
export function WishCategoryField({
  categories,
  value,
  placeholder,
  optional = false,
  onChange,
}: {
  categories: Category[];
  value: string | null;
  placeholder: string;
  optional?: boolean;
  onChange: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = (id: string | null) => {
    Keyboard.dismiss();
    onChange(id);
    setOpen(false);
  };
  const picked = categories.find((c) => c.id === value)?.name;
  return (
    <>
      <PrimaryButton
        compact
        variant="secondary"
        title={picked ?? placeholder}
        accessibilityLabel={picked ? `Category: ${picked}` : placeholder}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptics.tap();
          Keyboard.dismiss();
          setOpen(!open);
        }}
      />
      {optional && value && <Chip label="Clear category" active={false} onPress={() => pick(null)} />}
      {/* Glides open and shut like every other panel, instead of jumping the sheet. */}
      <Collapsible open={open}>
        {() => <CategoryPicker categories={categories} searchable selectedId={value} onSelect={pick} />}
      </Collapsible>
    </>
  );
}
