import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TVDevice } from '../types/tv';

interface TVDeviceCardProps {
  device: TVDevice;
  onPress?: (device: TVDevice) => void;
}

export const TVDeviceCard: React.FC<TVDeviceCardProps> = ({
  device,
  onPress,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Select ${device.name}`}
    onPress={onPress ? () => onPress(device) : undefined}
    style={({ pressed }) => [
      styles.card,
      pressed && onPress ? styles.cardPressed : null,
    ]}>
    <View style={styles.iconContainer}>
      <Text style={styles.iconText}>TV</Text>
    </View>
    <View style={styles.details}>
      <Text numberOfLines={1} style={styles.name}>
        {device.name}
      </Text>
      <Text style={styles.address}>
        {device.ip}:{device.port}
      </Text>
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 12,
    padding: 14,
  },
  cardPressed: {
    backgroundColor: '#29384D',
  },
  iconContainer: {
    alignItems: 'center',
    backgroundColor: '#334155',
    borderRadius: 10,
    height: 48,
    justifyContent: 'center',
    marginRight: 14,
    width: 48,
  },
  iconText: {
    color: '#93C5FD',
    fontSize: 14,
    fontWeight: '800',
  },
  details: {
    flex: 1,
  },
  name: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  address: {
    color: '#94A3B8',
    fontSize: 14,
  },
});
