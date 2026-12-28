import { useCallback, useEffect, useRef, useState } from 'react';
import Zeroconf, {
  Service,
  ZeroconfError,
} from 'react-native-zeroconf';
import { TVDevice } from '../types/tv';

const SCAN_DURATION_MS = 10_000;
const SERVICE_TYPE = 'androidtvremote2';

const getIPv4Address = (service: Service): string | null => {
  const candidates = [
    ...(Array.isArray(service.ipv4) ? service.ipv4 : []),
    ...(Array.isArray(service.addresses) ? service.addresses : []),
  ];

  return (
    candidates.find(address => {
      if (typeof address !== 'string' || address.includes(':')) {
        return false;
      }

      const parts = address.split('.');
      return (
        parts.length === 4 &&
        parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255) &&
        address !== '0.0.0.0'
      );
    }) ?? null
  );
};

const toTVDevice = (service: Service): TVDevice | null => {
  const ip = getIPv4Address(service);
  if (!ip) {
    return null;
  }

  return {
    name: service.name || service.host || 'Unknown Android TV',
    ip,
    port: service.port,
    host: service.host || ip,
    fullName: service.fullName,
  };
};

const getFriendlyError = (error: ZeroconfError | Error): string => {
  const zeroconfError = error as ZeroconfError;

  if (zeroconfError.code === 'TIMEOUT') {
    return 'TV discovery timed out. Check that Wi-Fi is connected and try again.';
  }

  if (/permission|network/i.test(error.message)) {
    return 'Network or local-network access was denied. Enable it in Android settings and try again.';
  }

  return 'Could not scan for TVs. Check Wi-Fi and local-network access, then try again.';
};

export interface TVDiscoveryResult {
  devices: TVDevice[];
  isScanning: boolean;
  error: string | null;
  startScan: () => void;
  stopScan: () => void;
  clearError: () => void;
}

export const useTVDiscovery = (): TVDiscoveryResult => {
  const zeroconfRef = useRef<Zeroconf | null>(null);
  const unsubscribeRef = useRef<Array<() => void>>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [devices, setDevices] = useState<TVDevice[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopScan = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    zeroconfRef.current?.stop();
    setIsScanning(false);
  }, []);

  const startScan = useCallback(() => {
    stopScan();
    setDevices([]);
    setError(null);

    try {
      if (!zeroconfRef.current) {
        zeroconfRef.current = new Zeroconf();
      }

      const zeroconf = zeroconfRef.current;
      unsubscribeRef.current.forEach(unsubscribe => unsubscribe());
      unsubscribeRef.current = [
        zeroconf.subscribe('resolved', (service: Service) => {
          const device = toTVDevice(service);
          if (!device) {
            return;
          }

          setDevices(previous => {
            const existingIndex = previous.findIndex(
              item => item.ip === device.ip || item.name === device.name,
            );

            if (existingIndex === -1) {
              return [...previous, device];
            }

            const deduplicated = [...previous];
            deduplicated[existingIndex] = device;
            return deduplicated;
          });
        }),
        zeroconf.subscribe('remove', (name: string) => {
          setDevices(previous => previous.filter(device => device.name !== name));
        }),
        zeroconf.subscribe('start', () => setIsScanning(true)),
        zeroconf.subscribe('stop', () => setIsScanning(false)),
        zeroconf.subscribe('error', (scanError: ZeroconfError) => {
          setError(getFriendlyError(scanError));
          setIsScanning(false);
        }),
      ];

      zeroconf.scan({
        type: SERVICE_TYPE,
        protocol: 'tcp',
        domain: 'local.',
      });

      timeoutRef.current = setTimeout(() => {
        stopScan();
      }, SCAN_DURATION_MS);
    } catch (scanError) {
      setIsScanning(false);
      setError(
        getFriendlyError(
          scanError instanceof Error ? scanError : new Error('Zeroconf scan failed'),
        ),
      );
    }
  }, [stopScan]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      unsubscribeRef.current.forEach(unsubscribe => unsubscribe());
      unsubscribeRef.current = [];
      zeroconfRef.current?.stop();
      zeroconfRef.current?.removeDeviceListeners();
      zeroconfRef.current = null;
    };
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { devices, isScanning, error, startScan, stopScan, clearError };
};
