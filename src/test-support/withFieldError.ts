import { createElement, Fragment, type ReactNode } from 'react';
import { Text } from 'react-native';

/** A stand-in field that still says what is wrong with it, as `FormInput` and `AmountField` do. */
export function withFieldError(props: { error?: string | null }, stub: ReactNode) {
  return createElement(Fragment, null, stub, props.error ? createElement(Text, null, props.error) : null);
}
