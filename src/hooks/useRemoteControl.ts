import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import { TVDevice } from '../types/tv';

export type ConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'disconnected';

const COMMAND_PORT = 6467;
const RECONNECT_DELAY_MS = 3000;

const encodeVarint = (value: number): number[] => {
  const bytes: number[] = [];
  let remaining = value >>> 0;
  do {
    let byte = remaining & 0x7f;
    remaining >>>= 7;
    if (remaining !== 0) {
      byte |= 0x80;
    }
    bytes.push(byte);
  } while (remaining !== 0);
  return bytes;
};

const encodeVarintField = (fieldNumber: number, value: number): number[] => [
  fieldNumber << 3,
  ...encodeVarint(value),
];

const encodeLengthDelimitedField = (
  fieldNumber: number,
  payload: number[],
): number[] => [
  (fieldNumber << 3) | 2,
  ...encodeVarint(payload.length),
  ...payload,
];

const encodeKeyMessage = (keycode: number): number[] => {
  const keyEvent = [
    ...encodeVarintField(1, keycode),
    ...encodeVarintField(2, 3),
  ];
  const keyInject = encodeLengthDelimitedField(1, keyEvent);
  return encodeLengthDelimitedField(6, keyInject);
};

const encodeUtf8 = (text: string): number[] => {
  const utf8 = unescape(encodeURIComponent(text));
  return Array.from(utf8, character => character.charCodeAt(0));
};

const encodeTextMessage = (text: string): number[] => {
  const textBytes = encodeUtf8(text);
  const textPayload = [
    0x0a,
    ...encodeVarint(textBytes.length),
    ...textBytes,
  ];
  return encodeLengthDelimitedField(8, textPayload);
};

const frameProtobuf = (message: number[]): number[] => [
  ...encodeVarint(message.length),
  ...message,
];

const encodeLengthField = (
  fieldNumber: number,
  payload: number[],
): number[] => [
  (fieldNumber << 3) | 2,
  ...encodeVarint(payload.length),
  ...payload,
];

const encodeRemoteKeyMessage = (keycode: number): number[] => {
  const keyInject = [
    ...encodeVarintField(1, keycode),
    ...encodeVarintField(2, 3),
  ];
  return encodeLengthField(10, keyInject);
};

const encodeRemoteTextMessage = (text: string): number[] => {
  const textBytes = encodeUtf8(text);
  const imeObject = [
    ...encodeVarintField(1, textBytes.length),
    ...encodeVarintField(2, textBytes.length),
    ...encodeStringField(3, text),
  ];
  const editInfo = [
    ...encodeVarintField(1, 1),
    ...encodeLengthField(2, imeObject),
  ];
  const batchEdit = [
    ...encodeVarintField(1, 0),
    ...encodeVarintField(2, 0),
    ...encodeLengthField(3, editInfo),
  ];
  return encodeLengthField(21, batchEdit);
};

const encodeStringField = (fieldNumber: number, value: string): number[] => {
  const bytes = encodeUtf8(value);
  return [
    (fieldNumber << 3) | 2,
    ...encodeVarint(bytes.length),
    ...bytes,
  ];
};

const encodeRemoteConfigure = (): number[] => {
  const deviceInfo = [
    ...encodeVarintField(1, 1),
    ...encodeStringField(2, '1'),
    ...encodeStringField(5, 'atvremote'),
    ...encodeStringField(6, '1.0.0'),
  ];
  const configure = [
    ...encodeVarintField(1, 614),
    ...encodeLengthField(2, deviceInfo),
  ];
  return encodeLengthField(1, configure);
};

const encodeRemoteSetActive = (): number[] =>
  encodeLengthField(2, encodeVarintField(1, 614));

const encodeRemotePingResponse = (val1: number): number[] =>
  encodeLengthField(9, encodeVarintField(1, val1));

const decodeRemoteFields = (data: Uint8Array) => {
  const fields = new Map<number, Uint8Array | number>();
  let offset = 0;
  while (offset < data.length) {
    let tag = 0;
    let shift = 0;
    while (offset < data.length) {
      const byte = data[offset++];
      tag |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    const field = tag >>> 3;
    const wire = tag & 7;
    if (wire === 0) {
      let value = 0;
      shift = 0;
      while (offset < data.length) {
        const byte = data[offset++];
        value |= (byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) break;
        shift += 7;
      }
      fields.set(field, value >>> 0);
    } else if (wire === 2) {
      let length = 0;
      shift = 0;
      while (offset < data.length) {
        const byte = data[offset++];
        length |= (byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) break;
        shift += 7;
      }
      fields.set(field, data.slice(offset, offset + length));
      offset += length;
    } else if (wire === 1) {
      offset += 8;
    } else if (wire === 5) {
      offset += 4;
    } else {
      return fields;
    }
  }
  return fields;
};

const decodeNestedVarint = (payload: Uint8Array, field: number): number | null => {
  const fields = decodeRemoteFields(payload);
  const value = fields.get(field);
  return typeof value === 'number' ? value : null;
};

const decodeFrameHeader = (
  data: Uint8Array,
): { length: number; offset: number } | null => {
  let length = 0;
  let shift = 0;
  for (let offset = 0; offset < data.length; offset++) {
    const byte = data[offset];
    length |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return { length: length >>> 0, offset: offset + 1 };
    }
    shift += 7;
  }
  return null;
};

const hexToBytes = (hex: string): Uint8Array =>
  Uint8Array.from(
    (hex.match(/.{1,2}/g) ?? []).map(pair => parseInt(pair, 16)),
  );

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

export interface RemoteControlResult {
  status: ConnectionStatus;
  error: string | null;
  isPairingRequired: boolean;
  connect: () => void;
  disconnect: () => void;
  sendKey: (keycode: number) => void;
  sendText: (text: string) => void;
}

export const useRemoteControl = (
  device: TVDevice | null,
): RemoteControlResult => {
  const connectedRef = useRef(false);
  const subscriptionsRef = useRef<Array<{ remove: () => void }>>([]);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteReceiveBufferRef = useRef(new Uint8Array());
  const shouldReconnectRef = useRef(true);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const isPairingRequired =
    Boolean(device) &&
    !device?.pairingMetadata?.certReference &&
    (!device?.pairingMetadata?.clientCertificate ||
      !device.pairingMetadata?.clientKey);

  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    NativeModules.TVTLS.close().catch(() => undefined);
    connectedRef.current = false;
    setStatus('disconnected');
  }, []);

  const connect = useCallback(() => {
    if (!device) {
      setStatus('disconnected');
      setError('No TV is selected.');
      return;
    }

    const pairing = device.pairingMetadata;
    if (!pairing?.certReference &&
      (!pairing?.clientCertificate || !pairing.clientKey)) {
      shouldReconnectRef.current = false;
      NativeModules.TVTLS.close().catch(() => undefined);
      connectedRef.current = false;
      setStatus('disconnected');
      setError(
        'TV pairing is required. Pair this TV using Android TV Remote Protocol first.',
      );
      return;
    }

    shouldReconnectRef.current = true;
    setStatus('connecting');
    setError(null);
    NativeModules.TVTLS.close().catch(() => undefined);
    subscriptionsRef.current.forEach(subscription => subscription.remove());
    subscriptionsRef.current = [];

    const openSocket = async () => {
      let identity = pairing;
      if (pairing?.certReference) {
        identity = await NativeModules.TVIdentity.getIdentity();
      }
      if (!identity?.certificate || !identity?.privateKey) {
        setStatus('disconnected');
        setError('The saved TV certificate is unavailable.');
        return;
      }

      const pinnedCertificate =
        pairing?.serverCertificate ??
        (
          await NativeModules.TVIdentity.getPinnedServerCertificate(device.ip)
        )?.certificate ??
        null;

      subscriptionsRef.current = [
        DeviceEventEmitter.addListener('TVTLSData', event => {
          if (event.port !== COMMAND_PORT) return;
          const chunk = hexToBytes(event.dataHex);
          const combined = new Uint8Array(
            remoteReceiveBufferRef.current.length + chunk.length,
          );
          combined.set(remoteReceiveBufferRef.current);
          combined.set(chunk, remoteReceiveBufferRef.current.length);
          remoteReceiveBufferRef.current = combined;

          while (remoteReceiveBufferRef.current.length > 0) {
            const header = decodeFrameHeader(remoteReceiveBufferRef.current);
            if (!header ||
              header.offset + header.length >
                remoteReceiveBufferRef.current.length) return;
            const frame = remoteReceiveBufferRef.current.slice(
              header.offset,
              header.offset + header.length,
            );
            remoteReceiveBufferRef.current =
              remoteReceiveBufferRef.current.slice(
                header.offset + header.length,
              );
            const fields = decodeRemoteFields(frame);
            const writeNative = (message: number[]) =>
              NativeModules.TVTLS.writeHex(
                bytesToHex(Uint8Array.from(frameProtobuf(message))),
                COMMAND_PORT,
              ).catch(() => undefined);

            if (fields.has(1)) {
              writeNative([
                ...encodeRemoteConfigure(),
                ...encodeRemoteSetActive(),
              ]);
            }
            if (fields.has(2)) writeNative(encodeRemoteSetActive());
            if (fields.has(8)) {
              const ping = fields.get(8);
              if (ping instanceof Uint8Array) {
                const val1 = decodeNestedVarint(ping, 1) ?? 0;
                writeNative(encodeRemotePingResponse(val1));
              }
            }
            if (fields.has(40)) {
              setStatus('connected');
              setError(null);
            }
          }
        }),
        DeviceEventEmitter.addListener('TVTLSError', event => {
          if (event.port !== COMMAND_PORT) return;
          connectedRef.current = false;
          setStatus('disconnected');
          setError(event.message || 'Unable to connect to the TV.');
        }),
        DeviceEventEmitter.addListener('TVTLSClosed', event => {
          if (event.port !== COMMAND_PORT) return;
          connectedRef.current = false;
          setStatus('disconnected');
          if (shouldReconnectRef.current && !isPairingRequired) {
            reconnectTimerRef.current = setTimeout(() => {
              reconnectTimerRef.current = null;
              connect();
            }, RECONNECT_DELAY_MS);
          }
        }),
      ];

      await NativeModules.TVTLS.connect(
        device.ip,
        COMMAND_PORT,
        identity.certificate,
        identity.privateKey,
        pinnedCertificate,
      );
      connectedRef.current = true;
      setStatus('connected');
      setError(null);
      await NativeModules.TVTLS.writeHex(
        bytesToHex(Uint8Array.from(frameProtobuf(encodeRemoteConfigure()))),
        COMMAND_PORT,
      );
    };

    openSocket().catch(socketError => {
      setStatus('disconnected');
      setError(
        socketError instanceof Error
          ? socketError.message
          : 'Unable to load the TV certificate.',
      );
    });
  }, [device, isPairingRequired]);

  const writeFrame = useCallback(
    (message: number[]) => {
      if (!connectedRef.current || status !== 'connected') {
        setError('The TV is not connected.');
        return;
      }
      NativeModules.TVTLS.writeHex(
        bytesToHex(Uint8Array.from(frameProtobuf(message))),
        COMMAND_PORT,
      ).catch(() => setError('The TV command could not be sent.'));
    },
    [status],
  );

  const sendKey = useCallback(
    (keycode: number) => {
      writeFrame(encodeRemoteKeyMessage(keycode));
    },
    [writeFrame],
  );

  const sendText = useCallback(
    (text: string) => {
      const normalized = text.trim();
      if (normalized) {
        writeFrame(encodeRemoteTextMessage(normalized));
      }
    },
    [writeFrame],
  );

  useEffect(() => {
    shouldReconnectRef.current = true;
    if (device) {
      if (!isPairingRequired) {
        connect();
      } else {
        setStatus('disconnected');
        setError(
          'TV pairing is required. Pair this TV using Android TV Remote Protocol first.',
        );
      }
    }

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      subscriptionsRef.current.forEach(subscription => subscription.remove());
      subscriptionsRef.current = [];
      NativeModules.TVTLS.close().catch(() => undefined);
      connectedRef.current = false;
    };
  }, [device, connect, isPairingRequired]);

  return {
    status,
    error,
    isPairingRequired,
    connect,
    disconnect,
    sendKey,
    sendText,
  };
};
