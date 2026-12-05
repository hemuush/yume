describe('withPressedTint keeps a rounded view rounded', () => {
  const { StyleSheet } = require('react-native');
  const { withPressedTint } = require('./pressed');
  it('has a background before it is pressed, and the caller’s own background still wins', () => {
    const rest = StyleSheet.flatten(withPressedTint('#8FCBFF', { borderRadius: 8 })({ pressed: false }));
    expect(rest.backgroundColor).toBeTruthy();
    const own = StyleSheet.flatten(
      withPressedTint('#8FCBFF', { backgroundColor: '#fff' })({ pressed: false })
    );
    expect(own.backgroundColor).toBe('#fff');
    const held = StyleSheet.flatten(withPressedTint('#8FCBFF', { borderRadius: 8 })({ pressed: true }));
    expect(held.backgroundColor).not.toBe(rest.backgroundColor);
  });
});
