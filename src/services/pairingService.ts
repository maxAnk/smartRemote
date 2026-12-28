import { DeviceEventEmitter, NativeModules } from 'react-native';
import { TVDevice } from '../types/tv';

const PAIRING_PORT = 6466;

type WireField = number | string | Uint8Array | WireField[] | { [key: number]: WireField };

const encodeUtf8 = (value: string): Uint8Array =>
  Uint8Array.from(unescape(encodeURIComponent(value)), character =>
    character.charCodeAt(0),
  );

interface PairingCallbacks {
  onConnecting: () => void;
  onPinRequired: () => void;
  onSuccess: (device: TVDevice) => void;
  onError: (message: string) => void;
}

const encodeVarint = (value: number): number[] => {
  const bytes: number[] = [];
  let remaining = value >>> 0;
  while (remaining >= 0x80) {
    bytes.push((remaining & 0x7f) | 0x80);
    remaining >>>= 7;
  }
  bytes.push(remaining);
  return bytes;
};

const decodeVarint = (
  data: Uint8Array,
  offset: number,
): { value: number; offset: number } => {
  let value = 0;
  let shift = 0;
  let position = offset;
  while (position < data.length) {
    const byte = data[position++];
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return { value: value >>> 0, offset: position };
    }
    shift += 7;
  }
  throw new Error('Incomplete protobuf value');
};

const encodeStringField = (fieldNumber: number, value: string): number[] => {
  const bytes = Array.from(encodeUtf8(value));
  return [
    (fieldNumber << 3) | 2,
    ...encodeVarint(bytes.length),
    ...bytes,
  ];
};

const encodeBytesField = (
  fieldNumber: number,
  value: Uint8Array,
): number[] => [
  (fieldNumber << 3) | 2,
  ...encodeVarint(value.length),
  ...Array.from(value),
];

const encodeVarintField = (fieldNumber: number, value: number): number[] => [
  fieldNumber << 3,
  ...encodeVarint(value),
];

const encodeLengthField = (
  fieldNumber: number,
  payload: number[],
): number[] => [
  (fieldNumber << 3) | 2,
  ...encodeVarint(payload.length),
  ...payload,
];

const encodeOuterMessage = (
  pairingRequest?: number[],
  options?: number[],
  configuration?: number[],
  secret?: Uint8Array,
): Uint8Array => {
  const message = [
    ...encodeVarintField(1, 2),
    ...encodeVarintField(2, 200),
  ];

  if (pairingRequest) {
    message.push(...encodeLengthField(10, pairingRequest));
  }
  if (options) {
    message.push(...encodeLengthField(20, options));
  }
  if (configuration) {
    message.push(...encodeLengthField(30, configuration));
  }
  if (secret) {
    const secretPayload = encodeBytesField(1, secret);
    message.push(...encodeLengthField(40, secretPayload));
  }

  return Uint8Array.from([
    ...encodeVarint(message.length),
    ...message,
  ]);
};

const decodeFields = (
  data: Uint8Array,
): Map<number, Array<number | Uint8Array>> => {
  const fields = new Map<number, Array<number | Uint8Array>>();
  let offset = 0;

  while (offset < data.length) {
    const tag = decodeVarint(data, offset);
    offset = tag.offset;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 7;
    let value: number | Uint8Array;

    if (wireType === 0) {
      const decoded = decodeVarint(data, offset);
      value = decoded.value;
      offset = decoded.offset;
    } else if (wireType === 2) {
      const length = decodeVarint(data, offset);
      offset = length.offset;
      value = data.slice(offset, offset + length.value);
      offset += length.value;
    } else if (wireType === 1) {
      value = data.slice(offset, offset + 8);
      offset += 8;
    } else if (wireType === 5) {
      value = data.slice(offset, offset + 4);
      offset += 4;
    } else {
      throw new Error('Unsupported protobuf wire type');
    }

    const previous = fields.get(fieldNumber) ?? [];
    previous.push(value);
    fields.set(fieldNumber, previous);
  }

  return fields;
};

const getNested = (
  fields: Map<number, Array<number | Uint8Array>>,
  fieldNumber: number,
): Uint8Array | null => {
  const value = fields.get(fieldNumber)?.[0];
  return value instanceof Uint8Array ? value : null;
};

const getVarint = (
  fields: Map<number, Array<number | Uint8Array>>,
  fieldNumber: number,
): number | null => {
  const value = fields.get(fieldNumber)?.[0];
  return typeof value === 'number' ? value : null;
};

const hexToBytes = (hex: string): Uint8Array =>
  Uint8Array.from(
    (hex.match(/.{1,2}/g) ?? []).map(pair => parseInt(pair, 16)),
  );

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

class PairingService {
  private connected = false;
  private subscriptions: Array<{ remove: () => void }> = [];
  private peerInfo: {
    certificatePem: string;
    fingerprint256: string;
    modulus: string;
    exponent: string;
  } | null = null;
  private receiveBuffer = new Uint8Array();
  private device: TVDevice | null = null;
  private callbacks: PairingCallbacks | null = null;
  private serverCertificate: string | null = null;
  private serverFingerprint: string | null = null;

  async startPairing(
    device: TVDevice,
    callbacks: PairingCallbacks,
  ): Promise<void> {
    this.cancel();
    this.device = device;
    this.callbacks = callbacks;
    callbacks.onConnecting();

    try {
      const identity = await NativeModules.TVIdentity.getIdentity();
      this.subscriptions.forEach(subscription => subscription.remove());
      this.subscriptions = [
        DeviceEventEmitter.addListener('TVTLSData', event => {
          if (event.port !== PAIRING_PORT) {
                return;
          }
          const chunk = hexToBytes(event.dataHex);
          const combined = new Uint8Array(
                this.receiveBuffer.length + chunk.length,
          );
          combined.set(this.receiveBuffer);
          combined.set(chunk, this.receiveBuffer.length);
          this.receiveBuffer = combined;
          this.processFrames();
        }),
        DeviceEventEmitter.addListener('TVTLSError', event => {
          if (event.port === PAIRING_PORT) {
                callbacks.onError(event.message || 'TV pairing TLS failed.');
          }
        }),
        DeviceEventEmitter.addListener('TVTLSClosed', event => {
          if (event.port === PAIRING_PORT) {
                this.connected = false;
          }
        }),
      ];

      const peerInfo = await NativeModules.TVTLS.connect(
        device.ip,
        PAIRING_PORT,
        identity.certificate,
        identity.privateKey,
        null,
      );
      this.peerInfo = peerInfo;
      this.connected = true;
      this.serverCertificate = peerInfo.certificatePem;
      this.serverFingerprint = peerInfo.fingerprint256;

      const pairingRequest = [
        ...encodeStringField(1, 'atvremote'),
        ...encodeStringField(2, 'SmartTVRemote'),
      ];
      await this.writeBytes(encodeOuterMessage(pairingRequest));
    } catch (error) {
      callbacks.onError(
        error instanceof Error
          ? error.message
          : 'Could not start TV pairing.',
      );
    }
  }

  private writeBytes(bytes: number[] | Uint8Array): Promise<boolean> {
    const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    return NativeModules.TVTLS.writeHex(
      bytesToHex(data),
      PAIRING_PORT,
    );
  }

  private processFrames(): void {
    while (this.receiveBuffer.length > 0) {
      let lengthInfo;
      try {
        lengthInfo = decodeVarint(this.receiveBuffer, 0);
      } catch {
        return;
      }

      const frameEnd = lengthInfo.offset + lengthInfo.value;
      if (frameEnd > this.receiveBuffer.length) {
        return;
      }

      const frame = this.receiveBuffer.slice(
        lengthInfo.offset,
        frameEnd,
      );
      this.receiveBuffer = this.receiveBuffer.slice(frameEnd);

      try {
        this.handleOuterMessage(frame);
      } catch (error) {
        this.callbacks?.onError(
          error instanceof Error
            ? error.message
            : 'The TV returned an invalid pairing response.',
        );
      }
    }
  }

  private async handleOuterMessage(frame: Uint8Array): Promise<void> {
    const fields = decodeFields(frame);
    const status = getVarint(fields, 2);
    if (status !== null && status !== 200) {
      if (status === 402) {
        this.callbacks?.onError(
          'The pairing PIN is incorrect. Check the code on the TV.',
        );
      } else {
        this.callbacks?.onError(
          `The TV rejected pairing (status ${status}).`,
        );
      }
      return;
    }

    if (getNested(fields, 11)) {
      const encoding = [
        ...encodeVarintField(1, 3),
        ...encodeVarintField(2, 6),
      ];
      const options = [
        ...encodeLengthField(1, encoding),
        ...encodeVarintField(3, 1),
      ];
      await this.writeBytes(encodeOuterMessage(undefined, options));
      return;
    }

    if (getNested(fields, 20)) {
      const encoding = [
        ...encodeVarintField(1, 3),
        ...encodeVarintField(2, 6),
      ];
      const configuration = [
        ...encodeLengthField(1, encoding),
        ...encodeVarintField(2, 1),
      ];
      await this.writeBytes(
        encodeOuterMessage(undefined, undefined, configuration),
      );
      return;
    }

    if (getNested(fields, 31)) {
      this.callbacks?.onPinRequired();
      return;
    }

    if (getNested(fields, 41) && this.device) {
      const device: TVDevice = {
        ...this.device,
        pairingMetadata: {
          certReference: 'smarttvremote-client',
          pairedAt: Date.now(),
          serverCertificate: this.serverCertificate ?? undefined,
          serverFingerprint: this.serverFingerprint ?? undefined,
        },
      };
      this.callbacks?.onSuccess(device);
      await NativeModules.TVTLS.close();
      this.connected = false;
    }
  }

  async submitPairingPin(pin: string): Promise<TVDevice> {
    if (!this.connected || !this.device || !this.peerInfo) {
      throw new Error('Start pairing before submitting a PIN.');
    }

    const normalized = pin.trim().replace(/[^0-9A-Fa-f]/g, '');
    if (!/^[0-9A-Fa-f]{6}$/.test(normalized)) {
      throw new Error('The PIN must be exactly 6 hexadecimal characters.');
    }

    const peerCertificate = this.peerInfo;

    if (!peerCertificate?.modulus || !peerCertificate?.exponent) {
      throw new Error('The TV certificate could not be verified.');
    }

    if (typeof peerCertificate.certificatePem === 'string') {
      this.serverCertificate = peerCertificate.certificatePem;
    }
    if (typeof peerCertificate.fingerprint256 === 'string') {
      this.serverFingerprint = peerCertificate.fingerprint256;
    }

    if (this.serverCertificate && this.serverFingerprint) {
      await NativeModules.TVIdentity.storePinnedServerCertificate(
        this.device.ip,
        this.serverFingerprint,
        this.serverCertificate,
      );
    }

    const peerExponent = String(peerCertificate.exponent).replace(/^0x/i, '');
    const secretHex = await NativeModules.TVIdentity.computePairingSecret(
      normalized,
      peerCertificate.modulus,
      peerExponent,
    );

    await this.writeBytes(
      encodeOuterMessage(undefined, undefined, undefined, hexToBytes(secretHex)),
    );

    return new Promise((resolve, reject) => {
      const previousCallbacks = this.callbacks;
      this.callbacks = {
        onConnecting: previousCallbacks?.onConnecting ?? (() => undefined),
        onPinRequired: previousCallbacks?.onPinRequired ?? (() => undefined),
        onSuccess: device => {
          previousCallbacks?.onSuccess(device);
          resolve(device);
        },
        onError: message => {
          previousCallbacks?.onError(message);
          reject(new Error(message));
        },
      };
    });
  }

  cancel(): void {
    NativeModules.TVTLS.close().catch(() => undefined);
    this.connected = false;
    this.subscriptions.forEach(subscription => subscription.remove());
    this.subscriptions = [];
    this.receiveBuffer = new Uint8Array();
  }
}

export const pairingService = new PairingService();
