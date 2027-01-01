import { memo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { showAlert } from '@/components/AppDialog';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import { YumeLogo } from '@/components/YumeLogo';
import type { McIconName } from '@/components/iconName';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { styles } from './profile.styles';
import { FoldChevron } from '@/components/FoldChevron';

function AboutFact({ icon, text, first }: { icon: McIconName; text: string; first?: boolean }) {
  return (
    <View style={styles.aboutFactRow}>
      {!first && <View style={h.rowRule} />}
      <View style={styles.aboutFactIcon}>
        <MaterialCommunityIcons name={icon} size={17} color={theme.colors.link} />
      </View>
      <Text style={styles.aboutFactText}>{text}</Text>
    </View>
  );
}

/** yume's own published pages (site/), opened in the phone's browser. */
const SITE_URL = 'https://hemuush.github.io/yume/';
const PRIVACY_URL = `${SITE_URL}privacy.html`;

function AboutLink({ icon, text, url }: { icon: McIconName; text: string; url: string }) {
  const { accent } = useAccent();
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        void Linking.openURL(url).catch(() => showAlert('Couldn’t open this link'));
      }}
      style={withPressedTint(accent, styles.aboutFactRow)}
      accessibilityRole="link"
      accessibilityLabel={text}
    >
      <View style={h.rowRule} />
      <View style={styles.aboutFactIcon}>
        <MaterialCommunityIcons name={icon} size={17} color={theme.colors.link} />
      </View>
      <Text style={styles.aboutLinkText}>{text}</Text>
      <Feather name="external-link" size={14} color={theme.colors.link} />
    </Pressable>
  );
}

/**
 * The foot of Settings: the app's name and version, and an About panel that opens in place. Whether it is open is this
 * part's own state, so opening it draws these few lines, not the whole Settings page above.
 */
export const AboutYume = memo(function AboutYume() {
  const { accent } = useAccent();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  return (
    <>
      <View style={styles.footer}>
        <View style={styles.footerLine}>
          <YumeLogo size={20} />
          <Text style={styles.footerName}>
            Yume · v{Application.nativeApplicationVersion ?? '1.0.0'}
            {Constants.expoConfig?.extra?.build ? ` (${Constants.expoConfig.extra.build})` : ''}
          </Text>
        </View>
        <Pressable
          onPressIn={() => setWarm(true)}
          onPress={() => {
            haptics.tap();
            setAboutOpen((v) => !v);
          }}
          hitSlop={8}
          style={withPressedTint(accent, styles.footerLink)}
          accessibilityRole="button"
          accessibilityState={{ expanded: aboutOpen }}
          accessibilityLabel="About Yume"
        >
          <Text style={styles.footerLinkText}>{aboutOpen ? 'Hide' : 'About Yume'}</Text>
          <FoldChevron open={aboutOpen} size={14} color={theme.colors.link} />
        </Pressable>
      </View>
      <Collapsible open={aboutOpen} warm={warm} estimate={216}>
        {() => (
          <View>
            <View style={h.card}>
              <AboutFact first icon="wifi-off" text="Works offline. No sign-up, no server." />
              <AboutFact icon="lock-outline" text="Your data stays on this phone unless you save a copy." />
              <AboutFact icon="file-document-outline" text="Backups are plain JSON files you can read." />
              <AboutLink icon="web" text="Website" url={SITE_URL} />
              <AboutLink icon="shield-check-outline" text="Privacy policy" url={PRIVACY_URL} />
            </View>
          </View>
        )}
      </Collapsible>
    </>
  );
});
