import { ScaleButton } from '@/components/ScaleButton';
import { Collapsible } from '@/components/Collapsible';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { LoadFade } from '@/components/LoadFade';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { AddButton } from '@/components/AddButton';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { formatMoney } from '@/lib/money';
import { groupPeople, showPeopleSummary } from '@/features/people/people.helpers';
import { PeopleNet } from '@/features/people/PeopleNet';
import { ListCard } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { PersonQuietRow } from '@/features/people/PersonQuietRow';
import { PersonTile } from '@/features/people/PersonTile';
import { PeopleSheets } from '@/features/people/PeopleSheets';
import { createPeopleSheets } from '@/features/people/peopleSheetsStore';
import { usePeopleData } from '@/features/people/usePeopleData';
import { styles } from '@/features/people/people.styles';

/**
 * Friends & Family: informal, interest-free IOUs. Reached from the Plan tab's
 * own tile; formal loans with a schedule live on the Loans screen.
 */
export default function PeopleScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('people');
  // Which sheet is open lives outside React state: opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createPeopleSheets);
  const { people, loaded, hasData, loadError, reload } = usePeopleData();
  const [settledOpen, setSettledOpen] = useState(false);
  const loading = !loaded && !loadError;
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const { owed, owe, settled, owedToYouMinor, youOweMinor, netMinor } = useMemo(
    () => groupPeople(term ? people.filter((person) => person.name.toLowerCase().includes(term)) : people),
    [people, term]
  );
  const summary = !term && showPeopleSummary(owed.length + owe.length);

  if (!hasData && loadError)
    return <ScreenLoadError title="Friends & family" message={loadError} onRetry={() => void reload()} />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          summary ? (
            <HeaderSummary
              figure={`${netMinor > 0 ? '+' : netMinor < 0 ? '−' : ''}${formatMoney(Math.abs(netMinor))}`}
              rest="net"
              dot={netMinor < 0 ? theme.colors.slice.spent : theme.colors.slice.saved}
            />
          ) : undefined
        }
        title="Friends & family"
        showBack
        hideUser
        wallpaper
        actions={<AddButton onPress={sheets.openAdd} label="+ Person" />}
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"

        contentContainerStyle={{
          paddingTop: headerHeight + theme.layout.screenTopGap,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        <LoadFade loaded={!loading}>
          {loadError && (
            <Appear style={styles.errorBanner}>
              <Text style={styles.errorTitle}>Couldn&rsquo;t load Friends &amp; family</Text>
              <Text style={styles.errorDetail}>{loadError}</Text>
              <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
            </Appear>
          )}
          {loading ? (
            <View style={styles.tileRow}>
              {[0, 1].map((i) => (
                <View key={i} style={[styles.tileCell, styles.personTile]}>
                  <Skeleton width={32} height={32} circle radius={16} />
                  <Skeleton width={80} height={18} radius={5} style={{ marginTop: 12 }} />
                  <Skeleton width={60} height={10} radius={4} style={{ marginTop: 8 }} />
                </View>
              ))}
            </View>
          ) : people.length === 0 ? (
            <EmptyState
              scene="people"
              title="Keep track of money between people"
              subtitle="Add a friend or family member, then record money given or received."
            >
              <PrimaryButton title="Add a person" onPress={sheets.openAdd} />
            </EmptyState>
          ) : (
            <>
              {(people.length >= 5 || query.length > 0) && (
                <View style={styles.search}>
                  <MaterialCommunityIcons name="magnify" size={19} color={theme.colors.textMuted} />
                  <TextInput
                    accessibilityLabel="Find a person"
                    placeholder="Search by name"
                    placeholderTextColor={theme.colors.textMuted}
                    value={query}
                    onChangeText={setQuery}
                    style={styles.searchInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                  />
                  {!!query && (
                    <ScaleButton
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                      style={styles.clearSearch}
                      onPress={() => setQuery('')}
                    >
                      <MaterialCommunityIcons name="close" size={18} color={theme.colors.textSecondary} />
                    </ScaleButton>
                  )}
                </View>
              )}
              {summary && (
                <PeopleNet
                  netMinor={netMinor}
                  owedToYouMinor={owedToYouMinor}
                  youOweMinor={youOweMinor}
                  owedCount={owed.length}
                  oweCount={owe.length}
                />
              )}
              {!!term && !owed.length && !owe.length && !settled.length && (
                <Text style={styles.settledTitle} accessibilityLiveRegion="polite">
                  No matching people
                </Text>
              )}
              {[
                {
                  key: 'owed',
                  title: 'Owes you',
                  dot: theme.colors.slice.saved,
                  list: owed,
                  total: owedToYouMinor,
                },
                {
                  key: 'owe',
                  title: 'You owe',
                  dot: theme.colors.slice.spent,
                  list: owe,
                  total: youOweMinor,
                },
              ].map(
                (group) =>
                  group.list.length > 0 && (
                    <View key={group.key}>
                      <View style={styles.groupHead}>
                        {/* The same colour as that side of the net card’s bar. */}
                        <View style={[styles.groupDot, { backgroundColor: group.dot }]} />
                        <Text accessibilityRole="header" style={styles.groupTitle}>
                          {group.title}
                        </Text>
                        {group.list.length > 1 && (
                          <Text style={styles.groupTotal}>{formatMoney(group.total)}</Text>
                        )}
                      </View>
                      <ListCard>
                        {group.list.map((p, i) => (
                          <PersonTile
                            key={p.id}
                            person={p}
                            share={Math.abs(p.balanceMinor) / Math.abs(group.list[0].balanceMinor)}
                            divider={i > 0}
                            onOpen={sheets.openPerson}
                          />
                        ))}
                      </ListCard>
                    </View>
                  )
              )}
              {settled.length > 0 && (
                <>
                  {/* With nobody open the settled people are the whole list; otherwise they fold away. */}
                  {!term && owed.length + owe.length > 0 ? (
                    <ScaleButton
                      onPress={() => setSettledOpen((v) => !v)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: settledOpen }}
                      style={styles.settledHeader}
                    >
                      <Text style={styles.groupTitle}>Settled · {settled.length}</Text>
                      <MaterialCommunityIcons
                        name={settledOpen ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={theme.colors.textMuted}
                      />
                    </ScaleButton>
                  ) : (
                    <Text style={styles.settledTitle}>Settled</Text>
                  )}
                  <Collapsible open={!!term || settledOpen || owed.length + owe.length === 0}>
                    {() => (
                      <ListCard>
                        {settled.map((p, i) => (
                          <PersonQuietRow key={p.id} person={p} divider={i > 0} onOpen={sheets.openPerson} />
                        ))}
                      </ListCard>
                    )}
                  </Collapsible>
                </>
              )}
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>

      <PeopleSheets sheets={sheets} reload={reload} />
    </View>
  );
}
