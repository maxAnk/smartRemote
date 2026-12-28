import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { storageService } from './src/services/storageService';
import { DiscoveryScreen } from './src/screens/DiscoveryScreen';
import { RemoteScreen } from './src/screens/RemoteScreen';
import { TVDevice } from './src/types/tv';
import { PairingModal } from './src/components/PairingModal';
import { pairingService } from './src/services/pairingService';

function App() {
  const [activeDevice, setActiveDevice] = useState<TVDevice | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [pairingDevice, setPairingDevice] = useState<TVDevice | null>(null);
  const [pairingVisible, setPairingVisible] = useState(false);
  const [pairingLoading, setPairingLoading] = useState(false);
  const [waitingForPin, setWaitingForPin] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    storageService.loadLastPairedTV()
      .then(device => {
        if (mounted) {
          setActiveDevice(device);
          setIsHydrated(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setActiveDevice(null);
          setIsHydrated(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const selectDevice = (device: TVDevice) => {
    if (device.pairingMetadata?.certReference) {
      storageService.saveLastPairedTV(device).catch(() => undefined);
      setActiveDevice(device);
      return;
    }
    startPairing(device);
  };

  const startPairing = (device: TVDevice) => {
    setPairingDevice(device);
    setPairingVisible(true);
    setPairingLoading(true);
    setWaitingForPin(false);
    setPairingError(null);

    pairingService.startPairing(device, {
      onConnecting: () => {
        setPairingLoading(true);
        setWaitingForPin(false);
        setPairingError(null);
      },
      onPinRequired: () => {
        setPairingLoading(false);
        setWaitingForPin(true);
        setPairingError(null);
      },
      onSuccess: pairedDevice => {
        storageService.saveLastPairedTV(pairedDevice).catch(() => undefined);
        setPairingVisible(false);
        setPairingLoading(false);
        setWaitingForPin(false);
        setPairingError(null);
        setPairingDevice(null);
        setActiveDevice(pairedDevice);
      },
      onError: message => {
        setPairingLoading(false);
        setPairingError(message);
      },
    }).catch(error => {
      setPairingLoading(false);
      setPairingError(
        error instanceof Error ? error.message : 'TV pairing failed.',
      );
    });
  };

  const submitPairingPin = (pin: string) => {
    setPairingLoading(true);
    setPairingError(null);
    pairingService.submitPairingPin(pin).catch(error => {
      setPairingLoading(false);
      setPairingError(
        error instanceof Error ? error.message : 'Pairing failed.',
      );
    });
  };

  const cancelPairing = () => {
    pairingService.cancel();
    setPairingVisible(false);
    setPairingLoading(false);
    setWaitingForPin(false);
    setPairingError(null);
    setPairingDevice(null);
  };

  const changeTV = () => {
    storageService.clearLastPairedTV().catch(() => undefined);
    setActiveDevice(null);
  };

  if (!isHydrated) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        {activeDevice ? (
          <RemoteScreen
            device={activeDevice}
            onChangeTV={changeTV}
            onPairing={() => startPairing(activeDevice)}
          />
        ) : (
          <DiscoveryScreen onDeviceSelected={selectDevice} />
        )}
        {pairingDevice ? (
          <PairingModal
            visible={pairingVisible}
            isLoading={pairingLoading}
            waitingForPin={waitingForPin}
            error={pairingError}
            tvName={pairingDevice.name}
            onSubmitPin={submitPairingPin}
            onCancel={cancelPairing}
          />
        ) : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default App;
