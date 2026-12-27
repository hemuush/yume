// Static config lives in app.json; this only layers on what depends on the build.
// Yume has no network code, so EAS release builds drop INTERNET. Local debug
// builds keep it, because Metro reaches the phone over the network.
module.exports = ({ config }) => {
  if (!process.env.EAS_BUILD_PROFILE) return config;
  const android = config.android ?? {};
  return {
    ...config,
    // Which commit this build came from, shown beside the version so two builds can be told apart.
    extra: { ...config.extra, build: process.env.EAS_BUILD_GIT_COMMIT_HASH?.slice(0, 7) },
    android: {
      ...android,
      blockedPermissions: [...(android.blockedPermissions ?? []), 'android.permission.INTERNET'],
    },
  };
};
