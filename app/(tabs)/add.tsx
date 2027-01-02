import { Redirect } from 'expo-router';

// Kept so old links to /add still resolve; Home's own buttons push /add-transaction.
// A link straight to /add lands here, so it goes on to the Add screen rather than a blank tab.
export default function AddTabPlaceholder() {
  return <Redirect href="/add-transaction" />;
}
