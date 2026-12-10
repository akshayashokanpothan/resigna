import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthError } from '@/shared/errors';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  AuthUser,
  OAuthProvider,
  Session,
  SignUpCredentials,
  SignUpResult,
} from '../types/auth.types';
import type { AuthRepository } from './auth.repository';
import { env } from '@/config/env';
import { toAuthError } from '../utils/auth-errors';
import { buildEmailRedirectUrl } from '../utils/email-link';
import { buildOAuthRedirectUrl, providerOptions } from '../utils/oauth-providers';
import { ROUTES } from '@/shared/constants/routes';

function mapUser(user: {
  id: string;
  email?: string;
  user_metadata?: { name?: string; full_name?: string; avatar_url?: string; picture?: string };
  created_at?: string;
}): AuthUser {
  return {
    id: user.id,
    email: user.email ?? '',
    // Google and Microsoft sign-ins may only fill full_name / picture.
    name: user.user_metadata?.name || user.user_metadata?.full_name || null,
    avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
    createdAt: user.created_at ?? new Date().toISOString(),
  };
}

/**
 * Supabase implementation of AuthRepository.
 * The only place in the codebase that touches Supabase auth APIs.
 */
export class SupabaseAuthRepository implements AuthRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async getSession(): Promise<Session | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) throw new AuthError(error.message, ErrorCode.SESSION_EXPIRED);
    if (!data.session) return null;

    return {
      user: mapUser(data.session.user),
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? 0,
    };
  }

  async getUser(): Promise<AuthUser | null> {
    const { data, error } = await this.supabase.auth.getUser();
    if (error) throw new AuthError(error.message);
    if (!data.user) return null;
    return mapUser(data.user);
  }

  async signInWithEmail(email: string, password: string): Promise<Session> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) throw toAuthError(error, ErrorCode.INVALID_CREDENTIALS);
    if (!data.session) throw new AuthError('No session returned', ErrorCode.UNAUTHORIZED);

    return {
      user: mapUser(data.session.user),
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? 0,
    };
  }

  async signUp(credentials: SignUpCredentials): Promise<SignUpResult> {
    const { email, password, metadata } = credentials;
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: {
        data: metadata,
        // Confirmation links land on /api/auth/confirm, which signs the user in
        // (otherwise the link would land on the Site URL root).
        emailRedirectTo: buildEmailRedirectUrl(env.NEXT_PUBLIC_APP_URL, ROUTES.overview),
      },
    });
    if (error) throw toAuthError(error, ErrorCode.SIGNUP_FAILED);

    // With email confirmation on, Supabase hides "already registered" by
    // returning a fake user with no identities. Surface it instead.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new AuthError('User already registered', ErrorCode.EMAIL_ALREADY_REGISTERED);
    }

    const user = data.user ? mapUser(data.user) : null;
    const session = data.session
      ? {
          user: mapUser(data.session.user),
          accessToken: data.session.access_token,
          expiresAt: data.session.expires_at ?? 0,
        }
      : null;

    return { user, session };
  }

  async signInWithOAuth(provider: OAuthProvider, next: string = ROUTES.overview): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: buildOAuthRedirectUrl(env.NEXT_PUBLIC_APP_URL, next),
        ...providerOptions(provider),
      },
    });
    if (error) throw toAuthError(error, ErrorCode.OAUTH_FAILED);
  }

  async sendMagicLink(email: string, next: string = ROUTES.overview): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: buildEmailRedirectUrl(env.NEXT_PUBLIC_APP_URL, next),
      },
    });
    if (error) throw toAuthError(error, ErrorCode.UNKNOWN);
  }

  async verifyEmailCode(email: string, code: string): Promise<Session> {
    const { data, error } = await this.supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'email',
    });
    if (error) throw toAuthError(error, ErrorCode.INVALID_OTP);
    if (!data.session) throw new AuthError('No session returned', ErrorCode.INVALID_OTP);

    return {
      user: mapUser(data.session.user),
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? 0,
    };
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
      // The link lands on /api/auth/confirm, which verifies it and opens the reset page.
      redirectTo: buildEmailRedirectUrl(env.NEXT_PUBLIC_APP_URL, ROUTES.resetPassword),
    });
    if (error) throw toAuthError(error, ErrorCode.UNKNOWN);
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await this.supabase.auth.updateUser({ password });
    if (error) throw toAuthError(error, ErrorCode.UNKNOWN);
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw new AuthError(error.message);
  }
}
