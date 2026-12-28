import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

interface PairingModalProps {
  visible: boolean;
  isLoading: boolean;
  waitingForPin: boolean;
  error: string | null;
  tvName: string;
  onSubmitPin: (pin: string) => void;
  onCancel: () => void;
}

export const PairingModal: React.FC<PairingModalProps> = ({
  visible,
  isLoading,
  waitingForPin,
  error,
  tvName,
  onSubmitPin,
  onCancel,
}) => {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (!visible) {
      setPin('');
    }
  }, [visible]);

  const submit = () => {
    const normalized = pin.trim().replace(/[^0-9A-Fa-f]/g, '').slice(0, 6);
    if (/^[0-9A-Fa-f]{6}$/.test(normalized)) {
      onSubmitPin(normalized);
    }
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={onCancel}
      transparent
      visible={visible}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.iconContainer}>
              <Ionicons name="link" size={26} color="#93C5FD" />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>Pair with {tvName}</Text>
              <Text style={styles.subtitle}>
                {waitingForPin
                  ? 'Enter the code displayed on the TV'
                  : 'Connecting to the TV'}
              </Text>
            </View>
          </View>

          {isLoading || (!waitingForPin && !error) ? (
            <View style={styles.loading}>
              <ActivityIndicator color="#60A5FA" size="large" />
              <Text style={styles.loadingText}>
                Waiting for Android TV...
              </Text>
            </View>
          ) : (
            <>
              <TextInput
                accessibilityLabel="Pairing PIN"
                autoCapitalize="characters"
                autoCorrect={false}
                autoFocus
                keyboardType="default"
                maxLength={6}
                onChangeText={value =>
                  setPin(value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase())
                }
                onSubmitEditing={submit}
                placeholder="A1B2C3"
                placeholderTextColor="#64748B"
                style={styles.pinInput}
                value={pin}
              />
            </>
          )}

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color="#FCA5A5" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            {waitingForPin ? (
              <Pressable
                accessibilityRole="button"
                onPress={submit}
                style={[
                  styles.button,
                  styles.submitButton,
                  pin.length !== 6 && styles.submitDisabled,
                ]}>
                <Text style={styles.submitText}>Pair</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: 420,
    padding: 18,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  iconContainer: {
    alignItems: 'center',
    backgroundColor: '#334155',
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    marginRight: 12,
    width: 48,
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 3,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  loadingText: {
    color: '#CBD5E1',
    marginTop: 12,
  },
  pinInput: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
    borderRadius: 12,
    borderWidth: 1,
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    marginTop: 18,
    textAlign: 'center',
  },
  errorBox: {
    alignItems: 'center',
    backgroundColor: '#4C1D1D',
    borderRadius: 10,
    flexDirection: 'row',
    marginTop: 12,
    padding: 10,
  },
  errorText: {
    color: '#FECACA',
    flex: 1,
    marginLeft: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
  },
  button: {
    alignItems: 'center',
    borderRadius: 10,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 18,
  },
  cancelButton: {
    marginRight: 8,
  },
  cancelText: {
    color: '#CBD5E1',
    fontWeight: '700',
  },
  submitButton: {
    backgroundColor: '#3B82F6',
  },
  submitDisabled: {
    opacity: 0.45,
  },
  submitText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
