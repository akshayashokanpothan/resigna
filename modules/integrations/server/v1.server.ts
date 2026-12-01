import 'server-only';
import { isUuid, pageParams } from '../domain/api.domain';
import { ApiRepository } from './api.repository';
import { ApiFailure, apiJson, authenticate, handle, type ApiCaller } from './http.server';

/**
 * Route bodies for /api/v1/projects/…: check the token (read or write), check
 * the project is the caller's, then run. Each route file is a thin wrapper.
 */

export interface ProjectContext {
  caller: ApiCaller;
  repo: ApiRepository;
  projectId: string;
  params: Record<string, string>;
  search: URLSearchParams;
}

type ProjectParams = { params: Promise<Record<string, string>> };

export function projectRoute(
  label: string,
  need: 'read' | 'write',
  run: (ctx: ProjectContext, request: Request) => Promise<unknown>,
  status = 200,
) {
  return async (request: Request, { params }: ProjectParams): Promise<Response> =>
    handle(label, async () => {
      const auth = await authenticate(request, need);
      if (!auth.ok) return auth.response;
      const resolved = await params;
      const projectId = resolved.projectId;
      for (const value of Object.values(resolved)) {
        if (!isUuid(value)) throw new ApiFailure('not_found', 'Not found.');
      }
      const repo = new ApiRepository(auth.caller.supabase);
      await repo.requireProject(projectId!);
      const body = await run(
        {
          caller: auth.caller,
          repo,
          projectId: projectId!,
          params: resolved,
          search: new URL(request.url).searchParams,
        },
        request,
      );
      return apiJson(body, status);
    });
}

/** An optional uuid query parameter; a malformed one is a 400. */
export function optionalId(search: URLSearchParams, name: string): string | null {
  const value = search.get(name);
  if (value === null || value === '') return null;
  if (!isUuid(value)) throw new ApiFailure('invalid_request', `${name} must be an id.`);
  return value;
}

/** An optional uuid in a JSON body. */
export function bodyId(body: Record<string, unknown>, name: string): string | null {
  const value = body[name];
  if (value === undefined || value === null) return null;
  if (!isUuid(value)) throw new ApiFailure('invalid_request', `${name} must be an id.`);
  return value;
}

/** A required string in a JSON body, trimmed, within a length limit. */
export function bodyText(body: Record<string, unknown>, name: string, max: number): string {
  const value = body[name];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiFailure('invalid_request', `${name} is required.`);
  }
  const text = value.trim();
  if (text.length > max) {
    throw new ApiFailure('invalid_request', `${name} can be at most ${max} characters.`);
  }
  return text;
}

export { pageParams };
