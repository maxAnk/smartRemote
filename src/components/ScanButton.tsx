import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
} from 'react-native';

interface ScanButtonProps {
  isScanning: boolean;
  onPress: () => void;
}

export const ScanButton: React.FC<ScanButtonProps> = ({
  isScanning,
  onPress,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={isScanning ? 'Scanning for TVs' : 'Scan for TV'}
    disabled={isScanning}
    onPress={onPress}
    style={({ pressed }) => [
      styles.button,
      isScanning && styles.buttonDisabled,
      pressed && !isScanning && styles.buttonPressed,
    ]}>
    {isScanning ? (
      <ActivityIndicator color="#FFFFFF" size="small" />
    ) : (
      <Text style={styles.label}>Scan for TV</Text>
    )}
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 24,
  },
  buttonDisabled: {
    backgroundColor: '#31558A',
  },
  buttonPressed: {
    backgroundColor: '#2563EB',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
