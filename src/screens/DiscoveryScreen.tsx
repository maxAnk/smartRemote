import React, { useState } from 'react';
import {
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ScanButton } from '../components/ScanButton';
import { TVDeviceCard } from '../components/TVDeviceCard';
import { useTVDiscovery } from '../hooks/useTVDiscovery';
import { TVDevice } from '../types/tv';

interface DiscoveryScreenProps {
  onDeviceSelected: (device: TVDevice) => void;
}

export const DiscoveryScreen: React.FC<DiscoveryScreenProps> = ({
  onDeviceSelected,
}) => {
  const { devices, isScanning, error, startScan, clearError } =
    useTVDiscovery();
  const [selectedDevice, setSelectedDevice] = useState<TVDevice | null>(null);

  const selectDevice = (device: TVDevice) => {
    setSelectedDevice(device);
    onDeviceSelected(device);
  };

  const handleScan = () => {
    setSelectedDevice(null);
    clearError();
    startScan();
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>
        {isScanning ? 'Scanning for TVs...' : 'No TVs found'}
      </Text>
      {!isScanning && (
        <Text style={styles.emptyText}>
          Make sure your TV is on and both devices are on the same Wi-Fi network.
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.title}>Smart TV Remote</Text>
        <Text style={styles.subtitle}>Discover an Android TV</Text>
      </View>

      {error ? (
        <View style={styles.errorMessage}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {selectedDevice ? (
        <View style={styles.selectedMessage}>
          <Text style={styles.selectedText}>
            Selected {selectedDevice.name}
          </Text>
        </View>
      ) : null}

      <ScanButton isScanning={isScanning} onPress={handleScan} />

      <FlatList
        data={devices}
        keyExtractor={item => `${item.ip}:${item.port}:${item.name}`}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={
          devices.length === 0 ? styles.emptyListContainer : styles.listContainer
        }
        renderItem={({ item }) => (
          <TVDeviceCard device={item} onPress={selectDevice} />
        )}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0F172A',
    flex: 1,
    paddingHorizontal: 20,
  },
  header: {
    paddingBottom: 18,
    paddingTop: 12,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 15,
    marginTop: 4,
  },
  errorMessage: {
    backgroundColor: '#4C1D1D',
    borderColor: '#7F1D1D',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12,
  },
  errorText: {
    color: '#FECACA',
    fontSize: 14,
  },
  selectedMessage: {
    marginBottom: 12,
  },
  selectedText: {
    color: '#93C5FD',
    fontSize: 14,
  },
  listContainer: {
    paddingTop: 18,
  },
  emptyListContainer: {
    flexGrow: 1,
  },
  emptyState: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 80,
  },
  emptyTitle: {
    color: '#CBD5E1',
    fontSize: 18,
    fontWeight: '700',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    textAlign: 'center',
  },
});
