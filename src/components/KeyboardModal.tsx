import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { triggerLightHaptic } from '../utils/haptics';

interface KeyboardModalProps {
  visible: boolean;
  onClose: () => void;
  onSend: (text: string) => void;
}

export const KeyboardModal: React.FC<KeyboardModalProps> = ({
  visible,
  onClose,
  onSend,
}) => {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!visible) {
      setText('');
    }
  }, [visible]);

  const send = () => {
    if (!text.trim()) {
      return;
    }
    triggerLightHaptic();
    onSend(text);
    setText('');
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Text style={styles.title}>Send text to TV</Text>
          <TextInput
            autoCapitalize="sentences"
            autoCorrect
            autoFocus
            onChangeText={setText}
            onSubmitEditing={send}
            placeholder="Search or type..."
            placeholderTextColor="#64748B"
            returnKeyType="send"
            style={styles.input}
            value={text}
          />
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={send}
              style={[styles.button, styles.sendButton]}>
              <Text style={styles.sendText}>Send</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: 'rgba(2, 6, 23, 0.75)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 14,
  },
  input: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
    borderRadius: 12,
    borderWidth: 1,
    color: '#F8FAFC',
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 14,
  },
  button: {
    alignItems: 'center',
    borderRadius: 10,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  cancelButton: {
    marginRight: 8,
  },
  cancelText: {
    color: '#CBD5E1',
    fontWeight: '700',
  },
  sendButton: {
    backgroundColor: '#3B82F6',
  },
  sendText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
