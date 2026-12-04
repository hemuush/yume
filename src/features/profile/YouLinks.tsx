import { Pressable, View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

type LinkRoute =
  | '/plan'
  | '/recurring'
  | '/budgets'
  | '/savings-goals'
  | '/loans'
  | '/whatif'
  | '/reports'
  | '/garden'
  | '/split'
  | '/people'
  | '/investments';

type Link = {
  label: string;
  hint: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  route: LinkRoute;
};

/** Everything that used to be a tab of its own (Plan, Reports) and the screens that hang off them, one tap each. */
export const YOU_LINK_GROUPS: { title: string; links: Link[] }[] = [
  {
    title: 'Plan',
    links: [
      { label: 'Plan', hint: 'Everything coming up, in one place', icon: 'layers', route: '/plan' },
      {
        label: 'Bills & repeats',
        hint: 'Entries that come back by themselves',
        icon: 'calendar',
        route: '/recurring',
      },
      { label: 'Budgets', hint: 'A limit for each category', icon: 'pie-chart', route: '/budgets' },
      {
        label: 'Savings goals',
        hint: 'What you are putting money towards',
        icon: 'target',
        route: '/savings-goals',
      },
      { label: 'Loans', hint: 'EMIs and what you owe or are owed', icon: 'home', route: '/loans' },
      { label: 'What if…', hint: 'Try a purchase before you commit', icon: 'trending-up', route: '/whatif' },
    ],
  },
  {
    title: 'Understand',
    links: [
      { label: 'Reports', hint: 'Spending, cash flow and net worth', icon: 'bar-chart-2', route: '/reports' },
      { label: 'Garden', hint: 'Grows with every day you log', icon: 'feather', route: '/garden' },
    ],
  },
  {
    title: 'People & money',
    links: [
      { label: 'Split', hint: 'Shared costs and who owes whom', icon: 'users', route: '/split' },
      {
        label: 'People',
        hint: 'Friends and family you lend to or borrow from',
        icon: 'user',
        route: '/people',
      },
      {
        label: 'Investments',
        hint: 'Holdings and how they are doing',
        icon: 'activity',
        route: '/investments',
      },
    ],
  },
];

/** The You tab's map of the app: grouped rows, so dropping Plan and Reports from the tab bar hides nothing. */
export function YouLinks() {
  return (
    <View>
      {YOU_LINK_GROUPS.map((group) => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.title} accessibilityRole="header">
            {group.title}
          </Text>
          <View style={styles.card}>
            {group.links.map((link, i) => (
              <Pressable
                key={link.route}
                accessibilityRole="button"
                accessibilityLabel={`${link.label}. ${link.hint}`}
                onPress={() => {
                  haptics.tap();
                  pushOnce(link.route);
                }}
                style={withPressed([styles.row, i > 0 && styles.divider])}
              >
                <View style={styles.disc}>
                  <Feather name={link.icon} size={18} color={theme.colors.link} />
                </View>
                <View style={styles.copy}>
                  <Text style={styles.label}>{link.label}</Text>
                  <Text style={styles.hint} numberOfLines={1}>
                    {link.hint}
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    group: { marginHorizontal: SCREEN.gutter, marginTop: 20 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      paddingHorizontal: 4,
      paddingBottom: 8,
    },
    card: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.home.edge },
    disc: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    copy: { flex: 1, minWidth: 0 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    hint: { fontFamily: theme.font.body, fontSize: 12.5, color: theme.colors.textSecondary },
  })
);
