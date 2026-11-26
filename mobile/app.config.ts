import type { ExpoConfig } from "expo/config";

/**
 * Caffe — Expo app config (iOS + Android, one codebase).
 *
 * Per AGENTS.md §10: platform divergence lives here, declaratively.
 * Do NOT hand-edit Info.plist or AndroidManifest.xml — the config plugins
 * below generate the native permission entries on prebuild/EAS Build.
 */
const config: ExpoConfig = {
  name: "Caffe",
  slug: "caffe",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "edu.oxy.caffe",
    supportsTablet: true,
  },
  android: {
    package: "edu.oxy.caffe",
    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
  },
  plugins: [
    [
      "expo-location",
      {
        // Foreground-only location. This string is shown verbatim on the
        // iOS permission dialog (NSLocationWhenInUseUsageDescription) and
        // backs the Android ACCESS_FINE/COARSE_LOCATION permission prompt.
        locationWhenInUsePermission:
          "Caffe uses your location to rank coffee shops near you.",
        // No background location — strip the "always" permission keys and
        // never request ACCESS_BACKGROUND_LOCATION.
        locationAlwaysPermission: false,
        locationAlwaysAndWhenInUsePermission: false,
      },
    ],
    [
      "expo-image-picker",
      {
        // Library-only access for attaching a photo to a review; no camera.
        photosPermission: "Caffe lets you attach a photo of your drink to a review.",
        cameraPermission: false,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    "expo-secure-store",
    "expo-font",
    "expo-status-bar",
    [
      "expo-build-properties",
      {
        // Apps built with the iOS 27 SDK (Xcode 27) must use the UIScene life
        // cycle or iOS stops them at launch. SDK 58 does this by default; on
        // SDK 57 it is opt-in. Remove this when upgrading to SDK 58.
        ios: { enableSceneSupport: true },
      },
    ],
  ],
  extra: {
    eas: {
      // TODO: add the EAS projectId here after running `eas init`
      // (do not fabricate one — `eas init` assigns it).
    },
  },
};

export default config;
