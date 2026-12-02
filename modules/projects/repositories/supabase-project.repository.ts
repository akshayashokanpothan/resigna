import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  TrashedProject,
} from '../types/project.types';
import type { ProjectDeleteSummary } from '../domain/project-delete.domain';
import type { ProjectRepository } from './project.repository';

function mapRow(row: Record<string, unknown>): Project {
  return {
    id: row['id'] as string,
    workspaceId: row['workspace_id'] as string,
    name: row['name'] as string,
    description: (row['description'] as string | null) ?? null,
    status: (row['status'] as 'active' | 'archived') ?? 'active',
    createdBy: (row['created_by'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    updatedAt: row['updated_at'] as string,
  };
}

export class SupabaseProjectRepository implements ProjectRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(workspaceId: string): Promise<Project[]> {
    const { data, error } = await this.supabase
      .from('projects')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_NOT_FOUND,
        message: error.message,
        cause: error,
      });
    }

    return (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
  }

  async findById(id: string): Promise<Project | null> {
    const { data, error } = await this.supabase.from('projects').select('*').eq('id', id).single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw new AppError({ code: ErrorCode.PROJECT_NOT_FOUND, message: error.message });
    }

    return data ? mapRow(data as Record<string, unknown>) : null;
  }

  async create(input: CreateProjectInput): Promise<Project> {
    const { data, error } = await this.supabase
      .from('projects')
      .insert({
        workspace_id: input.workspaceId,
        name: input.name,
        description: input.description ?? null,
        created_by: input.createdBy,
      })
      .select()
      .single();

    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_CREATION_FAILED,
        message: error.message,
        cause: error,
      });
    }

    return mapRow(data as Record<string, unknown>);
  }

  async update(id: string, input: UpdateProjectInput): Promise<Project> {
    const { data, error } = await this.supabase
      .from('projects')
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_UPDATE_FAILED,
        message: error.message,
        cause: error,
      });
    }

    return mapRow(data as Record<string, unknown>);
  }

  async deleteSummary(id: string): Promise<ProjectDeleteSummary> {
    const { data, error } = await this.supabase.rpc('project_delete_summary', {
      p_project_id: id,
    });
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_NOT_FOUND,
        message: error.message,
        cause: error,
      });
    }
    const row = (data ?? {}) as Record<string, unknown>;
    const n = (key: string) => Number(row[key] ?? 0);
    return {
      canDelete: row['can_delete'] === true,
      isArchived: row['is_archived'] === true,
      trashDays: n('trash_days') || 30,
      studies: n('studies'),
      sources: n('sources'),
      files: n('files'),
      participants: n('participants'),
      quotes: n('quotes'),
      observations: n('observations'),
      themes: n('themes'),
      insights: n('insights'),
      opportunities: n('opportunities'),
      artifacts: n('artifacts'),
    };
  }

  async trash(id: string, confirmation: string): Promise<string> {
    const { data, error } = await this.supabase.rpc('trash_project', {
      p_project_id: id,
      p_confirmation: confirmation,
    });
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_DELETE_FAILED,
        message: deleteErrorMessage(error.message),
        cause: error,
      });
    }
    return data as string;
  }

  async restore(id: string): Promise<void> {
    const { error } = await this.supabase.rpc('restore_project', { p_project_id: id });
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_UPDATE_FAILED,
        message: error.message,
        cause: error,
      });
    }
  }

  async findTrashed(workspaceId: string): Promise<TrashedProject[]> {
    const { data, error } = await this.supabase.rpc('trashed_projects', {
      p_workspace_id: workspaceId,
    });
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_NOT_FOUND,
        message: error.message,
        cause: error,
      });
    }
    return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: row['id'] as string,
      name: row['name'] as string,
      description: (row['description'] as string | null) ?? null,
      deletedAt: row['deleted_at'] as string,
      deletedByEmail: (row['deleted_by_email'] as string | null) ?? null,
      purgeAfter: row['purge_after'] as string,
      canRestore: row['can_restore'] === true,
    }));
  }
}

/** Turns trash_project's refusals into something the person can act on. */
function deleteErrorMessage(message: string): string {
  if (message.includes('owners and admins')) {
    return 'Only workspace owners and admins can delete projects.';
  }
  if (message.includes('archive the project')) return 'Archive the project before deleting it.';
  if (message.includes('to confirm'))
    return 'The confirmation text does not match the project name.';
  return 'Could not delete the project. Please try again.';
}
