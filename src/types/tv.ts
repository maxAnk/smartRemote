export interface PairingMetadata {
  certReference?: string;
  clientCertificate?: string;
  clientKey?: string;
  certificate?: string;
  privateKey?: string;
  pairedAt?: number;
  serverCertificate?: string;
  serverFingerprint?: string;
  [key: string]: unknown;
}

export interface TVDevice {
  name: string;
  ip: string;
  port: number;
  host: string;
  fullName?: string;
  pairingMetadata?: PairingMetadata;
}
