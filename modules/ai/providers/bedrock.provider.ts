import 'server-only';
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk';
import type Anthropic from '@anthropic-ai/sdk';
import type { AIProvider, AIProviderResult, AIRepair, AITask, ModelTier } from '../types';
import { AnthropicProvider, ProviderError } from './anthropic.provider';

/**
 * Chorus on Amazon Bedrock: the same Claude models, billed to AWS (so AWS Activate credits
 * pay for them). From Mumbai only the global cross-Region profiles exist for the 5.5 models,
 * which cost the same as Anthropic's own API. Override the IDs with BEDROCK_MODEL_FAST /
 * _BALANCED / _DEEP if AWS names them differently.
 */
export const BEDROCK_MODELS: Record<ModelTier, string> = {
  fast: 'global.anthropic.claude-haiku-5-5',
  balanced: 'global.anthropic.claude-sonnet-5-5',
  deep: 'global.anthropic.claude-opus-5-5',
};

/** Whether the server has AWS credentials for Bedrock: a Bedrock API key, or an access key pair. */
export function bedrockConfigured(env: Record<string, string | undefined>): boolean {
  return (
    !!env.AWS_BEARER_TOKEN_BEDROCK?.trim() ||
    (!!env.AWS_ACCESS_KEY_ID?.trim() && !!env.AWS_SECRET_ACCESS_KEY?.trim())
  );
}

export function createBedrockProvider(env: Record<string, string | undefined>): AIProvider {
  const bearer = env.AWS_BEARER_TOKEN_BEDROCK?.trim();
  const common = {
    awsRegion: env.AWS_REGION?.trim() || 'ap-south-1',
    maxRetries: 2,
    timeout: 110_000,
  };
  const client = bearer
    ? new AnthropicBedrock({ ...common, apiKey: bearer })
    : new AnthropicBedrock({
        ...common,
        apiKey: null,
        awsAccessKey: env.AWS_ACCESS_KEY_ID!.trim(),
        awsSecretKey: env.AWS_SECRET_ACCESS_KEY!.trim(),
        ...(env.AWS_SESSION_TOKEN ? { awsSessionToken: env.AWS_SESSION_TOKEN.trim() } : {}),
      });
  return new AnthropicProvider('', {
    // The Bedrock client has the same message calls as the Anthropic one.
    client: client as unknown as Anthropic,
    id: 'bedrock',
    bedrock: true,
    models: {
      fast: env.BEDROCK_MODEL_FAST || BEDROCK_MODELS.fast,
      balanced: env.BEDROCK_MODEL_BALANCED || BEDROCK_MODELS.balanced,
      deep: env.BEDROCK_MODEL_DEEP || BEDROCK_MODELS.deep,
    },
  });
}

/**
 * Runs on the primary route and, when it fails for a reason that another route could fix
 * (no credit, bad key, rate limit, outage, no connection), once on the secondary. A refusal or
 * a cut-off reply is the model's answer, not a route problem, so it is not retried.
 */
export class FallbackProvider implements AIProvider {
  readonly id: string;
  readonly name: string;
  readonly repairs: boolean | undefined;

  constructor(
    private readonly primary: AIProvider,
    private readonly secondary: AIProvider,
  ) {
    this.id = primary.id;
    this.name = primary.name;
    this.repairs = primary.repairs;
  }

  async runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult> {
    try {
      return await this.primary.runTask(task, input, repair);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      const status = (error as { status?: number } | null)?.status;
      console.warn(
        `[ai] ${this.primary.id} failed (${status ?? 'no status'}), trying ${this.secondary.id}`,
      );
      return this.secondary.runTask(task, input, repair);
    }
  }
}
