import { useKeptAcrossModeChange } from '@/theme/useKeptAcrossModeChange';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { memo, useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, Keyboard } from 'react-native';
import { Text } from '@/components/Text';
import { SolidFade } from '@/components/SolidFade';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserName, setUserName, getMemberSinceYear } from '@/db/settings';
import { HeaderPrivacyToggle } from '@/components/AppHeader';
import { SkyHeader } from '@/features/home/SkyHeader';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { AmountPadDock } from '@/components/AmountField';
import { ProfileTabs, type ProfileTab } from '@/features/profile/ProfileTabs';
import { theme } from '@/constants/theme';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { Skeleton } from '@/components/Skeleton';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { styles } from '@/features/profile/profile.styles';
import { YouSection } from '@/features/profile/YouSection';
import { SettingsSection } from '@/features/profile/SettingsSection';
import { ProfileIdentity } from '@/features/profile/ProfileIdentity';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useTabScrollToTop } from '@/hooks/useTabScrollToTop';
import { useTabScrollPad } from '@/lib/uiScale';

// The dock owns the keyboard-aware ref. Subscribe only for the actual bottom tab.
function YouTabReselect({ scrollRef }: { scrollRef: Parameters<typeof useTabScrollToTop>[0] }) {
  useTabScrollToTop(scrollRef);
  return null;
}

// Keep changes to the name draft out of both sections.
const You = memo(YouSection);
const Settings = memo(SettingsSection);

/**
 * Personal card with inline name editing plus a "You"/"Settings" segment, the shared
 * shell for YouSection and SettingsSection; Settings has no route of its own (nothing else linked to it).
 */
/** The Profile page, as its own screen (with a back button) or as the You tab (`asTab`, none). */
export function ProfileScreenBody({ asTab = false }: { asTab?: boolean }) {
  const insets = useSafeAreaInsets();
  const tabScrollPad = useTabScrollPad();
  // The header sits over the page and shrinks as it scrolls; the amount pad's scroll tracking feeds it.
  const { collapse, headerHeight, scrollHandler } = useCollapsingHeader('profile');
  const [name, setName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [draft, setDraft] = useState('');
  const [memberSince, setMemberSince] = useState<number | null>(null);
  const [list, setList] = useKeptAcrossModeChange(asTab ? 'you-account-list' : 'profile-account-list', false);
  const { tab: requestedTab } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useKeptAcrossModeChange<ProfileTab>(
    asTab ? 'you-tab' : 'profile-tab',
    requestedTab === 'settings' ? 'settings' : 'you'
  );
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
    return (
      <ScreenLoadError title="You" message={loadError} onRetry={() => void reload()} showBack={!asTab} />
    );

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <AmountPadDock scrollY={collapse.scrollY} navShade={!asTab}>
        {(scrollProps) => (
          <>
            {asTab && <YouTabReselect scrollRef={scrollProps.ref} />}
            <SkyHeader
              mainTab={asTab}
              onTabTitlePress={
                asTab ? (animated) => scrollProps.ref.current?.scrollTo({ y: 0, animated }) : undefined
              }
              title="You"
              showBack={!asTab}
              hideUser
              wallpaper
              collapse={collapse}
              listInset={headerHeight}
              backdropColor={asTab ? theme.colors.home.background : undefined}
              actions={<HeaderPrivacyToggle />}
            />
            <KeyboardAwareScrollView
              {...scrollProps}
              onScroll={scrollHandler}
              contentContainerStyle={{
                paddingTop: headerHeight,
                paddingBottom: (asTab ? tabScrollPad : theme.layout.screenScrollPad) + insets.bottom,
              }}
              keyboardShouldPersistTaps="handled"
              bottomOffset={20}
            >
              <>
                {loadError && (
                  <Appear style={styles.errorBanner}>
                    <Text style={styles.errorTitle}>Couldn’t load your data</Text>
                    <Text style={styles.errorDetail}>{loadError}</Text>
                    <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
                  </Appear>
                )}

                {!loaded && !loadError ? (
                  <View
                    style={styles.skeletonIdentity}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Skeleton width={44} height={44} radius={22} />
                    <View style={styles.skeletonText}>
                      <Skeleton width={110} height={16} radius={5} />
                      <Skeleton width={124} height={11} radius={4} />
                    </View>
                    <Skeleton width={44} height={44} radius={22} />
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

                <SolidFade key={tab}>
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

export default function ProfileScreen() {
  return <ProfileScreenBody />;
}
