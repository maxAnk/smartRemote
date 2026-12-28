import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { TV_KEYCODES } from '../constants/tvKeycodes';
import { triggerLightHaptic } from '../utils/haptics';

interface VolumeChannelControlsProps {
  onPress: (keycode: number) => void;
}

const ControlButton: React.FC<{
  label: string;
  icon: string;
  onPress: () => void;
}> = ({ label, icon, onPress }) => (
  <Pressable
    accessibilityLabel={label}
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}>
    <Ionicons name={icon} size={22} color="#F8FAFC" />
  </Pressable>
);

export const VolumeChannelControls: React.FC<VolumeChannelControlsProps> = ({
  onPress,
}) => {
  const press = (keycode: number) => {
    triggerLightHaptic();
    onPress(keycode);
  };

  return (
    <View style={styles.row}>
      <View style={styles.section}>
        <Text style={styles.title}>VOL</Text>
        <View style={styles.pill}>
          <ControlButton
            label="Volume up"
            icon="add"
            onPress={() => press(TV_KEYCODES.VOLUME_UP)}
          />
          <View style={styles.divider} />
          <ControlButton
            label="Volume down"
            icon="remove"
            onPress={() => press(TV_KEYCODES.VOLUME_DOWN)}
          />
        </View>
      </View>

      <Pressable
        accessibilityLabel="Mute"
        accessibilityRole="button"
        onPress={() => press(TV_KEYCODES.MUTE)}
        style={({ pressed }) => [styles.mute, pressed && styles.controlPressed]}>
        <Ionicons name="volume-mute" size={22} color="#F8FAFC" />
      </Pressable>

      <View style={styles.section}>
        <Text style={styles.title}>CH</Text>
        <View style={styles.pill}>
          <ControlButton
            label="Channel up"
            icon="chevron-up"
            onPress={() => press(TV_KEYCODES.CHANNEL_UP)}
          />
          <View style={styles.divider} />
          <ControlButton
            label="Channel down"
            icon="chevron-down"
            onPress={() => press(TV_KEYCODES.CHANNEL_DOWN)}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  section: {
    alignItems: 'center',
  },
  title: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 6,
  },
  pill: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 28,
    borderWidth: 1,
    height: 108,
    width: 56,
  },
  control: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  controlPressed: {
    backgroundColor: '#475569',
  },
  divider: {
    backgroundColor: '#334155',
    height: 1,
  },
  mute: {
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 26,
    borderWidth: 1,
    height: 52,
    justifyContent: 'center',
    marginBottom: 28,
    width: 52,
  },
});
