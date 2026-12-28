import AsyncStorage from '@react-native-async-storage/async-storage';
import { TVDevice } from '../types/tv';

const LAST_TV_KEY = '@SmartTVRemote:lastPairedTV';

export const storageService = {
  async saveLastPairedTV(device: TVDevice): Promise<void> {
    await AsyncStorage.setItem(LAST_TV_KEY, JSON.stringify(device));
  },

  async loadLastPairedTV(): Promise<TVDevice | null> {
    const value = await AsyncStorage.getItem(LAST_TV_KEY);
    if (!value) {
      return null;
    }

    try {
      const device = JSON.parse(value) as TVDevice;
      if (
        typeof device.name !== 'string' ||
        typeof device.ip !== 'string' ||
        typeof device.port !== 'number'
      ) {
        return null;
      }
      return device;
    } catch {
      await AsyncStorage.removeItem(LAST_TV_KEY);
      return null;
    }
  },

  async clearLastPairedTV(): Promise<void> {
    await AsyncStorage.removeItem(LAST_TV_KEY);
  },
};
