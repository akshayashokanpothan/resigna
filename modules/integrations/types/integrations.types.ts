/** What a token may do. Every token can read; write adds the plugin's edits. */
export type ApiScope = 'read' | 'write';

/** personal = made in Settings for scripts; plugin = made by the FigJam plugin's sign-in. */
export type ApiTokenKind = 'personal' | 'plugin';

export interface ApiToken {
  id: string;
  name: string;
  kind: ApiTokenKind;
  /** The first characters of the token, so a person can tell tokens apart. */
  prefix: string;
  scopes: ApiScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/** A token as it is shown once, right after it is made. */
export interface NewApiToken {
  id: string;
  token: string;
  prefix: string;
}

export interface CreateApiTokenInput {
  name: string;
  access: 'read' | 'read_write';
  /** null = never expires. */
  expiresInDays: number | null;
}

export type DeviceRequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'used';

/** A plugin sign-in waiting on the approval page. */
export interface DeviceRequest {
  clientName: string;
  scopes: ApiScope[];
  status: DeviceRequestStatus;
  expiresAt: string;
}
