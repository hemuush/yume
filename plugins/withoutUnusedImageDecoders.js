/**
 * Leaves out the GIF and WebP decoders React Native's template adds (libgifimage.so and libstatic-webp.so, about
 * 0.8 MB). Yume ships no GIF and loads no remote image, and Android decodes WebP itself on every version Yume runs on.
 */
const { withGradleProperties } = require('expo/config-plugins');

const OFF = ['expo.gif.enabled', 'expo.webp.enabled'];

module.exports = (config) =>
  withGradleProperties(config, (mod) => {
    mod.modResults = [
      ...mod.modResults.filter((item) => item.type !== 'property' || !OFF.includes(item.key)),
      ...OFF.map((key) => ({ type: 'property', key, value: 'false' })),
    ];
    return mod;
  });
