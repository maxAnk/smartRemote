import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

export const triggerLightHaptic = (): void => {
  ReactNativeHapticFeedback.trigger('impactLight', {
    enableVibrateFallback: true,
    ignoreAndroidSystemSettings: false,
  });
};
