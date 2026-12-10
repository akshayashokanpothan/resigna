import type {
  AuthUser,
  OAuthProvider,
  Session,
  SignUpCredentials,
  SignUpResult,
} from '../types/auth.types';

/**
 * Auth repository interface.
 * Application layer depends on this — never on Supabase directly.
 */
export interface AuthRepository {
  getSession(): Promise<Session | null>;
  getUser(): Promise<AuthUser | null>;
  signInWithEmail(email: string, password: string): Promise<Session>;
  signUp(credentials: SignUpCredentials): Promise<SignUpResult>;
  /** Send the user to Google, Microsoft or GitHub; they come back signed in at `next`. */
  signInWithOAuth(provider: OAuthProvider, next?: string): Promise<void>;
  /** Email a one-time sign-in link and 6-digit code. Creates the account if it doesn't exist. */
  sendMagicLink(email: string, next?: string): Promise<void>;
  /** Sign in with the 6-digit code from a magic link or confirmation email. */
  verifyEmailCode(email: string, code: string): Promise<Session>;
  /** Email a password reset link. Succeeds whether or not the address has an account. */
  sendPasswordReset(email: string): Promise<void>;
  /** Set a new password for the signed-in user (after opening the reset link). */
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
}
