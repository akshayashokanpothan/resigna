import { describe, expect, it } from 'vitest';
import { resolveAdminHost, resolveDesignHost, resolveHostRoute } from './host-routing';

const prod = {
  appUrl: 'https://app.resigna.space',
  landingUrl: 'https://resigna.space',
};
const preview = {
  appUrl: 'https://beta.app.resigna.space',
  landingUrl: 'https://beta.resigna.space',
};

describe('resolveHostRoute', () => {
  it('serves the landing page at / on the landing host', () => {
    expect(
      resolveHostRoute({
        ...prod,
        host: 'resigna.space',
        pathname: '/',
        search: '',
      }),
    ).toEqual({ kind: 'landing', rewriteTo: '/landing' });
    expect(
      resolveHostRoute({
        ...preview,
        host: 'beta.resigna.space',
        pathname: '/',
        search: '',
      }),
    ).toEqual({ kind: 'landing', rewriteTo: '/landing' });
  });

  it('sends app paths on the landing host to the app host, keeping the query', () => {
    expect(
      resolveHostRoute({
        ...prod,
        host: 'resigna.space',
        pathname: '/projects/123',
        search: '?tab=notes',
      }),
    ).toEqual({
      kind: 'redirect',
      to: 'https://app.resigna.space/projects/123?tab=notes',
    });
    expect(
      resolveHostRoute({
        ...preview,
        host: 'beta.resigna.space',
        pathname: '/login',
        search: '',
      }),
    ).toEqual({ kind: 'redirect', to: 'https://beta.app.resigna.space/login' });
  });

  it('serves the app on the app host', () => {
    for (const pathname of ['/', '/login', '/projects']) {
      expect(
        resolveHostRoute({
          ...prod,
          host: 'app.resigna.space',
          pathname,
          search: '',
        }),
      ).toEqual({ kind: 'app' });
    }
  });

  it('sends /landing on the app host to the landing host', () => {
    expect(
      resolveHostRoute({
        ...preview,
        host: 'beta.app.resigna.space',
        pathname: '/landing',
        search: '',
      }),
    ).toEqual({ kind: 'redirect', to: 'https://beta.resigna.space/' });
  });

  it('treats unknown hosts (per-branch previews) as the app, with /landing viewable', () => {
    const host = 'resigna-git-feature-x.vercel.app';
    expect(resolveHostRoute({ ...preview, host, pathname: '/projects', search: '' })).toEqual({
      kind: 'app',
    });
    expect(resolveHostRoute({ ...preview, host, pathname: '/landing', search: '' })).toEqual({
      kind: 'landing',
      rewriteTo: null,
    });
  });

  it('does not split when no landing URL is set', () => {
    const base = { appUrl: 'http://localhost:3000', landingUrl: undefined, host: 'localhost:3000' };
    expect(resolveHostRoute({ ...base, pathname: '/', search: '' })).toEqual({ kind: 'app' });
    expect(resolveHostRoute({ ...base, pathname: '/landing', search: '' })).toEqual({
      kind: 'landing',
      rewriteTo: null,
    });
  });
  it('serves the privacy, terms and FigJam help pages publicly on the landing host', () => {
    for (const pathname of ['/privacy', '/terms', '/figjam']) {
      expect(
        resolveHostRoute({
          ...prod,
          host: 'resigna.space',
          pathname,
          search: '',
        }),
      ).toEqual({ kind: 'landing', rewriteTo: null });
    }
  });

  it('sends the public pages on the app host to the landing host', () => {
    expect(
      resolveHostRoute({
        ...prod,
        host: 'app.resigna.space',
        pathname: '/privacy',
        search: '',
      }),
    ).toEqual({ kind: 'redirect', to: 'https://resigna.space/privacy' });
  });

  it('serves the public pages without a split and on per-branch previews', () => {
    const base = { appUrl: 'http://localhost:3000', landingUrl: undefined, host: 'localhost:3000' };
    expect(resolveHostRoute({ ...base, pathname: '/figjam', search: '' })).toEqual({
      kind: 'landing',
      rewriteTo: null,
    });
    expect(
      resolveHostRoute({
        ...preview,
        host: 'resigna-git-feature-x.vercel.app',
        pathname: '/privacy',
        search: '',
      }),
    ).toEqual({ kind: 'landing', rewriteTo: null });
  });
});

describe('resolveAdminHost', () => {
  const adminUrl = 'https://admin.resigna.space';
  it('sends the root and app pages on the admin host to /admin', () => {
    expect(resolveAdminHost({ host: 'admin.resigna.space', pathname: '/', adminUrl })).toBe(
      'https://admin.resigna.space/admin',
    );
    expect(resolveAdminHost({ host: 'admin.resigna.space', pathname: '/overview', adminUrl })).toBe(
      'https://admin.resigna.space/admin',
    );
  });
  it('lets the panel, sign-in and api through', () => {
    for (const pathname of ['/admin', '/admin/users', '/login', '/api/analytics/collect']) {
      expect(resolveAdminHost({ host: 'admin.resigna.space', pathname, adminUrl })).toBeNull();
    }
  });
  it('ignores other hosts and an unset admin url', () => {
    expect(resolveAdminHost({ host: 'app.resigna.space', pathname: '/', adminUrl })).toBeNull();
    expect(
      resolveAdminHost({ host: 'admin.resigna.space', pathname: '/', adminUrl: undefined }),
    ).toBeNull();
  });
});

describe('resolveDesignHost', () => {
  const designUrl = 'https://evidence.resigna.space';
  const base = { designUrl, host: 'evidence.resigna.space' };
  it('ignores other hosts and an unset URL', () => {
    expect(resolveDesignHost({ ...base, host: 'resigna.space', pathname: '/' })).toBeNull();
    expect(resolveDesignHost({ ...base, designUrl: undefined, pathname: '/' })).toBeNull();
  });
  it('shows the site at / and serves /design pages', () => {
    expect(resolveDesignHost({ ...base, pathname: '/' })).toEqual({
      kind: 'rewrite',
      to: '/design',
    });
    expect(resolveDesignHost({ ...base, pathname: '/design/themes' })).toEqual({ kind: 'next' });
  });
  it('sends everything else home', () => {
    expect(resolveDesignHost({ ...base, pathname: '/projects' })).toEqual({
      kind: 'redirect',
      to: '/',
    });
  });
});
