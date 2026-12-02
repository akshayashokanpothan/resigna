export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Session {
  user: AuthUser;
  accessToken: string;
  expiresAt: number;
}

/** Supabase provider ids. 'azure' is Microsoft (work, school and personal accounts). */
export type OAuthProvider = 'google' | 'azure' | 'github';

export interface SignUpCredentials {
  email: string;
  password: string;
  metadata?: Record<string, unknown>;
}

export interface SignUpResult {
  user: AuthUser | null;
  session: Session | null;
}
