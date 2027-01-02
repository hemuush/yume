import { View } from 'react-native';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SCREEN } from '@/components/screenStyles';

export type ProfileTab = 'you' | 'settings';
const TABS: { label: string; value: ProfileTab }[] = [
  { label: 'You', value: 'you' },
  { label: 'Settings', value: 'settings' },
];

/** You | Settings as the app's tabs. Drawn over what follows them, so the light of the figure below does not tint them. */
export function ProfileTabs({ value, onChange }: { value: ProfileTab; onChange: (tab: ProfileTab) => void }) {
  return (
    // The full-height switch (38 dp, not the compact 34): the one control that changes the whole page.
    <View style={{ marginHorizontal: SCREEN.gutter, marginTop: 14, marginBottom: 0, zIndex: 1 }}>
      <SegmentedControl options={TABS} value={value} onChange={onChange} />
    </View>
  );
}
