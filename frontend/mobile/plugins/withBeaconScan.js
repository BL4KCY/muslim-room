const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SCAN = 'android.permission.BLUETOOTH_SCAN';

/**
 * rxandroidble (used by react-native-ble-plx) declares BLUETOOTH_SCAN with
 * neverForLocation, which makes Android hide iBeacon advertisements from the
 * app. Remove that flag when the manifests are merged.
 */
module.exports = (config) =>
  withAndroidManifest(config, (cfg) => {
    AndroidConfig.Manifest.ensureToolsAvailable(cfg.modResults);
    const manifest = cfg.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    let scan = manifest['uses-permission'].find((p) => p.$['android:name'] === SCAN);
    if (!scan) {
      scan = { $: { 'android:name': SCAN } };
      manifest['uses-permission'].push(scan);
    }
    scan.$['tools:remove'] = 'android:usesPermissionFlags';
    return cfg;
  });
