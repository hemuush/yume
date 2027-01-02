import { useKeptAcrossModeChange } from '@/theme/useKeptAcrossModeChange';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { memo, useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, Keyboard } from 'react-native';
import { SolidFade } from '@/components/SolidFade';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserName, setUserName, getMemberSinceYear } from '@/db/settings';
import { HeaderPrivacyToggle } from '@/components/AppHeader';
import { SkyHeader } from '@/components/SkyHeader';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { AmountPadDock } from '@/components/AmountField';
import { ProfileTabs, type ProfileTab } from './ProfileTabs';
import { theme } from '@/constants/theme';
import { useHasChanged } from '@/hooks/useHasChanged';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { Skeleton } from '@/components/Skeleton';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { styles } from './profile.styles';
import { YouSection } from './YouSection';
import { SettingsSection } from './SettingsSection';
import { ProfileIdentity } from './ProfileIdentity';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { useSaveOnce } from '@/hooks/useSaveOnce';

// Keep changes to the name draft out of both sections.
const You = memo(YouSection);
const Settings = memo(SettingsSection);

/**
 * The You page: the name card with its inline edit, then a You/Settings switch over YouSection and SettingsSection
 * (Settings has no route of its own). Opened from the initial in Home's header.
 */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls; the amount pad's scroll tracking feeds it.
  const { collapse, headerHeight, scrollHandler } = useCollapsingHeader('profile');
  const [name, setName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [draft, setDraft] = useState('');
  const [memberSince, setMemberSince] = useState<number | null>(null);
  const [list, setList] = useKeptAcrossModeChange('profile-account-list', true);
  const { tab: requestedTab } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useKeptAcrossModeChange<ProfileTab>(
    'profile-tab',
    requestedTab === 'settings' ? 'settings' : 'you'
  );
  const switched = useHasChanged(tab);
  useEffect(() => {
    if (requestedTab === 'settings' || requestedTab === 'you') setTab(requestedTab);
  }, [requestedTab, setTab]);

  const loadIdentity = useCallback(async () => {
    const [userName, since] = await Promise.all([getUserName(), getMemberSinceYear()]);
    setName(userName);
    setMemberSince(since);
  }, []);
  const { loaded, hasData, loadError, reload } = useScreenLoad(loadIdentity);

  const saveName = useSaveOnce(async () => {
    setSavingName(true);
    try {
      await setUserName(draft);
      setName(draft.trim() || null);
      setEditing(false);
      Keyboard.dismiss();
    } catch (e) {
      showAlert('Couldn’t save name', errorMessage(e));
    } finally {
      setSavingName(false);
    }
  });

  if (!hasData && loadError)
    return <ScreenLoadError title="You" message={loadError} onRetry={() => void reload()} showBack />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <AmountPadDock scrollY={collapse.scrollY} navShade>
        {(scrollProps) => (
          <>
            <SkyHeader
              title="You"
              showBack
              wallpaper
              collapse={collapse}
              listInset={headerHeight}
              actions={<HeaderPrivacyToggle />}
            />
            <KeyboardAwareScrollView
              {...scrollProps}
              onScroll={scrollHandler}
              contentContainerStyle={{
                paddingTop: headerHeight,
                paddingBottom: theme.layout.screenScrollPad + insets.bottom,
              }}
              keyboardShouldPersistTaps="handled"
              bottomOffset={20}
            >
              <>
                {loadError && (
                  <ScreenLoadError
                    title="your data"
                    message={loadError}
                    onRetry={() => void reload()}
                    embedded
                    placement="section"
                  />
                )}

                {!loaded && !loadError ? (
                  <View
                    style={styles.skeletonIdentity}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Skeleton width={34} height={34} radius={17} />
                    <View style={styles.skeletonText}>
                      <Skeleton width={110} height={16} radius={5} />
                      <Skeleton width={124} height={11} radius={4} />
                    </View>
                    <View style={styles.skeletonEdit} />
                  </View>
                ) : (
                  <ProfileIdentity
                    name={name}
                    memberSince={memberSince}
                    editing={editing}
                    draft={draft}
                    onDraftChange={setDraft}
                    onStartEdit={() => {
                      setDraft(name ?? '');
                      setEditing(true);
                    }}
                    onSave={saveName}
                    saving={savingName}
                    onCancel={() => {
                      setEditing(false);
                      Keyboard.dismiss();
                    }}
                  />
                )}

                <ProfileTabs
                  value={tab}
                  onChange={(next) => {
                    if (next === tab) return;
                    Keyboard.dismiss();
                    setTab(next);
                    scrollProps.ref?.current?.scrollTo({ y: 0, animated: false });
                  }}
                />

                <SolidFade key={tab} play={switched}>
                  {tab === 'you' ? <You initialList={list} onListChange={setList} /> : <Settings />}
                </SolidFade>
              </>
            </KeyboardAwareScrollView>
          </>
        )}
      </AmountPadDock>
    </View>
  );
}
