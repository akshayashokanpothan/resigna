import { describe, expect, it } from 'vitest';
import { canEditResearch, canManageTeam, memberActions, peopleLimitText } from './roles';

describe('roles', () => {
  it('lets viewers read only', () => {
    expect(canEditResearch('viewer')).toBe(false);
    expect(canEditResearch('member')).toBe(true);
    expect(canEditResearch(null)).toBe(false);
    expect(canManageTeam('member')).toBe(false);
    expect(canManageTeam('admin')).toBe(true);
  });

  it('shows the owner every action on others, never on themselves', () => {
    const me = { userId: 'o', role: 'owner' as const };
    expect(memberActions(me, { userId: 'o', role: 'owner' })).toEqual({
      changeRole: [],
      remove: false,
      leave: false,
      transfer: false,
    });
    expect(memberActions(me, { userId: 'a', role: 'admin' })).toMatchObject({
      remove: true,
      transfer: true,
      changeRole: ['admin', 'member', 'viewer'],
    });
    expect(memberActions(me, { userId: 'v', role: 'viewer' }).transfer).toBe(false);
  });

  it('stops admins from touching admins or the owner', () => {
    const me = { userId: 'a1', role: 'admin' as const };
    expect(memberActions(me, { userId: 'a2', role: 'admin' }).remove).toBe(false);
    expect(memberActions(me, { userId: 'o', role: 'owner' }).remove).toBe(false);
    expect(memberActions(me, { userId: 'm', role: 'member' })).toMatchObject({
      remove: true,
      changeRole: ['member', 'viewer'],
    });
  });

  it('lets everyone but the owner leave', () => {
    expect(
      memberActions({ userId: 'm', role: 'member' }, { userId: 'm', role: 'member' }).leave,
    ).toBe(true);
    expect(
      memberActions({ userId: 'o', role: 'owner' }, { userId: 'o', role: 'owner' }).leave,
    ).toBe(false);
    expect(
      memberActions({ userId: 'm', role: 'member' }, { userId: 'x', role: 'member' }).remove,
    ).toBe(false);
  });

  it('words the free-plan limit', () => {
    expect(peopleLimitText(null, 5)).toBeNull();
    expect(peopleLimitText(3, 2)).toContain('2 of 3');
  });
});
