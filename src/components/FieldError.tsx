import { useContext, useEffect, useRef } from 'react';
import { View, StyleSheet, type StyleProp, type TextStyle, type ViewInstance } from 'react-native';
import { FormError } from './FormError';
import { themedStyles } from '@/theme/themedStyles';
import { RevealContext } from './revealContext';

/** `FormError` under the field or chooser it is about, scrolled into view: Save may be far below it. */
export function FieldError({
  message,
  style,
}: {
  message: string | null | undefined;
  style?: StyleProp<TextStyle>;
}) {
  const reveal = useContext(RevealContext);
  const ref = useRef<ViewInstance>(null);
  useEffect(() => {
    if (message) return reveal?.(ref);
  }, [message, reveal]);
  if (!message) return null;
  return (
    <View ref={ref} collapsable={false}>
      <FormError message={message} style={[styles.text, style]} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({ text: { marginTop: 4, marginBottom: 6 } }));
