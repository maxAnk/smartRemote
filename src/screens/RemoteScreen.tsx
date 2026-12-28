import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { DPad } from '../components/DPad';
import { KeyboardModal } from '../components/KeyboardModal';
import { VolumeChannelControls } from '../components/VolumeChannelControls';
import { TV_KEYCODES } from '../constants/tvKeycodes';
import { useRemoteControl } from '../hooks/useRemoteControl';
import { TVDevice } from '../types/tv';
import { triggerLightHaptic } from '../utils/haptics';

interface RemoteScreenProps {
  device: TVDevice;
  onChangeTV: () => void;
  onPairing: () => void;
}

export const RemoteScreen: React.FC<RemoteScreenProps> = ({
  device,
  onChangeTV,
  onPairing,
}) => {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const { status, error, isPairingRequired, sendKey, sendText, connect } =
    useRemoteControl(device);

  const pressKey = (keycode: number) => {
    triggerLightHaptic();
    sendKey(keycode);
  };

  const statusColor =
    status === 'connected'
      ? '#22C55E'
      : status === 'connecting'
        ? '#F59E0B'
        : '#EF4444';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.topBar}>
        <View style={styles.tvInfo}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <View style={styles.tvText}>
            <Text numberOfLines={1} style={styles.tvName}>
              {device.name}
            </Text>
            <Text style={styles.statusText}>
              {status === 'connected'
                ? 'Connected'
                : status === 'connecting'
                  ? 'Connecting'
                  : 'Disconnected'}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            accessibilityRole="button"
            onPress={onChangeTV}
            style={({ pressed }) => [
              styles.changeButton,
              pressed && styles.pressed,
            ]}>
            <Text style={styles.changeText}>Change TV</Text>
          </Pressable>
          <Pressable
            accessibilityLabel={
              status === 'disconnected' ? 'Connect to TV' : 'Disconnect from TV'
            }
            accessibilityRole="button"
            onPress={isPairingRequired ? onPairing : connect}
            style={({ pressed }) => [
              styles.connectButton,
              status === 'connected' && styles.connectButtonConnected,
              pressed && styles.pressed,
            ]}>
            <Ionicons
              name={status === 'connected' ? 'checkmark-circle' : 'radio'}
              size={22}
              color={status === 'connected' ? '#86EFAC' : '#93C5FD'}
            />
          </Pressable>
          <Pressable
            accessibilityLabel="Power"
            accessibilityRole="button"
            onPress={() => pressKey(TV_KEYCODES.POWER)}
            style={({ pressed }) => [
              styles.powerButton,
              pressed && styles.powerPressed,
            ]}>
            <Ionicons name="power" size={25} color="#FCA5A5" />
          </Pressable>
        </View>
      </View>

      {status === 'disconnected' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPairingRequired ? 'Pairing required' : 'Connect'}
          onPress={isPairingRequired ? onPairing : connect}
          style={styles.reconnectButton}>
          <Ionicons
            name={isPairingRequired ? 'lock-closed' : 'link'}
            size={17}
            color="#93C5FD"
          />
          <Text style={styles.reconnectText}>
            {isPairingRequired ? 'Pairing required' : 'Connect'}
          </Text>
        </Pressable>
      ) : null}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <DPad onPress={sendKey} />

        <View style={styles.quickActions}>
          <Pressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            onPress={() => pressKey(TV_KEYCODES.BACK)}
            style={({ pressed }) => [
              styles.quickButton,
              pressed && styles.quickPressed,
            ]}>
            <Ionicons name="arrow-back" size={22} color="#E2E8F0" />
          </Pressable>
          <Pressable
            accessibilityLabel="Home"
            accessibilityRole="button"
            onPress={() => pressKey(TV_KEYCODES.HOME)}
            style={({ pressed }) => [
              styles.quickButton,
              pressed && styles.quickPressed,
            ]}>
            <Ionicons name="home" size={22} color="#E2E8F0" />
          </Pressable>
          <Pressable
            accessibilityLabel="Keyboard"
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              setKeyboardVisible(true);
            }}
            style={({ pressed }) => [
              styles.quickButton,
              pressed && styles.quickPressed,
            ]}>
            <Ionicons name="keypad" size={22} color="#E2E8F0" />
          </Pressable>
          <Pressable
            accessibilityLabel="Play or pause"
            accessibilityRole="button"
            onPress={() => pressKey(TV_KEYCODES.PLAY_PAUSE)}
            style={({ pressed }) => [
              styles.quickButton,
              pressed && styles.quickPressed,
            ]}>
            <Ionicons name="play" size={22} color="#E2E8F0" />
          </Pressable>
        </View>

        <VolumeChannelControls onPress={sendKey} />
      </ScrollView>

      <KeyboardModal
        visible={keyboardVisible}
        onClose={() => setKeyboardVisible(false)}
        onSend={sendText}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0F172A',
    flex: 1,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tvInfo: {
    alignItems: 'center',
    flexDirection: 'row',
    flex: 1,
  },
  statusDot: {
    borderRadius: 5,
    height: 10,
    marginRight: 9,
    width: 10,
  },
  tvText: {
    flex: 1,
  },
  tvName: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  statusText: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  topActions: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  changeButton: {
    marginRight: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  changeText: {
    color: '#93C5FD',
    fontSize: 13,
    fontWeight: '700',
  },
  powerButton: {
    alignItems: 'center',
    backgroundColor: '#3F1D2C',
    borderColor: '#7F1D1D',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  connectButton: {
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    marginRight: 8,
    width: 44,
  },
  connectButtonConnected: {
    backgroundColor: '#14532D',
    borderColor: '#166534',
  },
  powerPressed: {
    backgroundColor: '#5B2638',
  },
  pressed: {
    opacity: 0.7,
  },
  reconnectButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: '#1E293B',
    flexDirection: 'row',
    borderRadius: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  reconnectText: {
    color: '#93C5FD',
    fontWeight: '700',
    marginLeft: 7,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    paddingHorizontal: 16,
    textAlign: 'center',
  },
  scrollContent: {
    alignItems: 'stretch',
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  quickButton: {
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  quickPressed: {
    backgroundColor: '#475569',
  },
});
