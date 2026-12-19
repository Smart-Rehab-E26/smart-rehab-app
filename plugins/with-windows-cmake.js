const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

module.exports = function withWindowsCMake(config) {
  if (process.platform !== 'win32') return config;

  // Use a Ninja version that supports long Windows paths in native dependencies.
  return withGradleProperties(config, (mod) => {
    AndroidConfig.BuildProperties.updateAndroidBuildProperty(
      mod.modResults,
      'android.cmakeVersion',
      '3.31.6'
    );
    return mod;
  });
};
