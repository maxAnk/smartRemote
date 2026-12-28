import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { TV_KEYCODES } from '../constants/tvKeycodes';
import { triggerLightHaptic } from '../utils/haptics';

interface DPadProps {
  onPress: (keycode: number) => void;
}

export const DPad: React.FC<DPadProps> = ({ onPress }) => {
  const press = (keycode: number) => {
    triggerLightHaptic();
    onPress(keycode);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.dpad}>
        <Pressable
          accessibilityLabel="Up"
          accessibilityRole="button"
          onPress={() => press(TV_KEYCODES.DPAD_UP)}
          style={({ pressed }) => [styles.button, styles.up, pressed && styles.pressed]}>
          <Ionicons name="chevron-up" size={30} color="#F8FAFC" />
        </Pressable>

        <Pressable
          accessibilityLabel="Left"
          accessibilityRole="button"
          onPress={() => press(TV_KEYCODES.DPAD_LEFT)}
          style={({ pressed }) => [styles.button, styles.left, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={30} color="#F8FAFC" />
        </Pressable>

        <Pressable
          accessibilityLabel="OK"
          accessibilityRole="button"
          onPress={() => press(TV_KEYCODES.DPAD_CENTER)}
          style={({ pressed }) => [styles.centerButton, pressed && styles.centerPressed]}>
          <Text style={styles.centerText}>OK</Text>
        </Pressable>

        <Pressable
          accessibilityLabel="Right"
          accessibilityRole="button"
          onPress={() => press(TV_KEYCODES.DPAD_RIGHT)}
          style={({ pressed }) => [styles.button, styles.right, pressed && styles.pressed]}>
          <Ionicons name="chevron-forward" size={30} color="#F8FAFC" />
        </Pressable>

        <Pressable
          accessibilityLabel="Down"
          accessibilityRole="button"
          onPress={() => press(TV_KEYCODES.DPAD_DOWN)}
          style={({ pressed }) => [styles.button, styles.down, pressed && styles.pressed]}>
          <Ionicons name="chevron-down" size={30} color="#F8FAFC" />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  dpad: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 120,
    borderWidth: 1,
    height: 220,
    position: 'relative',
    width: 220,
  },
  button: {
    alignItems: 'center',
    height: 72,
    justifyContent: 'center',
    position: 'absolute',
    width: 72,
  },
  up: {
    left: 74,
    top: 4,
  },
  down: {
    bottom: 4,
    left: 74,
  },
  left: {
    left: 4,
    top: 74,
  },
  right: {
    right: 4,
    top: 74,
  },
  centerButton: {
    alignItems: 'center',
    backgroundColor: '#334155',
    borderRadius: 46,
    height: 92,
    justifyContent: 'center',
    left: 64,
    position: 'absolute',
    top: 64,
    width: 92,
  },
  centerPressed: {
    backgroundColor: '#475569',
  },
  centerText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  pressed: {
    backgroundColor: '#475569',
    borderRadius: 36,
  },
});
