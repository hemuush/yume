import { Redirect, useLocalSearchParams } from 'expo-router';

/** Plan is gone: its Bills screen lives at /recurring. Old notifications and links still land there with their parameters. */
export default function PlanRedirect() {
  const params = useLocalSearchParams<{
    tab?: string;
    upcoming?: string;
    rule?: string;
    collection?: string;
  }>();
  return <Redirect href={{ pathname: '/recurring', params }} />;
}
