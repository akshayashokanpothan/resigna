/**
 * The plugin panel: sign in, pick a project, place it, and keep it fresh.
 * It talks to Resigna; the main thread (code.ts) changes the board.
 */
import { ApiError, createApi, type Api, type Project, type Study } from './api';
import type { ApplyResult, BoardOp } from './layout';
import {
  HELP_URL,
  SERVERS,
  type PageLink,
  type Saved,
  type Server,
  type SyncNode,
  type ToMain,
  type ToUi,
} from './messages';

/** How often the board and Resigna are compared, both ways. */
const REFRESH_MS = 3000;

interface State {
  saved: Saved;
  link: PageLink | null;
  fileKey: string;
  fileName: string;
  view: 'loading' | 'signed-out' | 'code' | 'pick' | 'linked';
  userCode: string | null;
  projects: Project[];
  studies: Study[];
  projectId: string;
  studyId: string;
  status: string;
  error: string | null;
  working: boolean;
}

const state: State = {
  saved: { serverId: 'ga', token: null },
  link: null,
  fileKey: '',
  fileName: '',
  view: 'loading',
  userCode: null,
  projects: [],
  studies: [],
  projectId: '',
  studyId: '',
  status: '',
  error: null,
  working: false,
};

let api: Api = createApi(SERVERS[0]!.url, () => state.saved.token);
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let signInRun = 0;

function post(message: ToMain) {
  parent.postMessage({ pluginMessage: message }, '*');
}

function server(): Server {
  return SERVERS.find((s) => s.id === state.saved.serverId) ?? SERVERS[0]!;
}

function selectServer(requested: Server['id']) {
  // A board linked from a development build may name a server this build doesn't offer.
  const id = SERVERS.some((s) => s.id === requested) ? requested : SERVERS[0]!.id;
  state.saved = { ...state.saved, serverId: id };
  api = createApi(server().url, () => state.saved.token);
}

function save() {
  post({ type: 'save', saved: state.saved });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function time() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function fail(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    state.saved = { ...state.saved, token: null };
    save();
    stopRefresh();
    state.view = 'signed-out';
    state.error = 'You were signed out. Sign in again to keep this board up to date.';
  } else if (error instanceof ApiError && error.code === 'not_configured') {
    state.error = `${server().label} isn’t ready for plugins yet. Try again later.`;
  } else if (error instanceof TypeError) {
    state.error = `Couldn’t reach ${server().label}. Check your connection.`;
  } else {
    state.error = error instanceof Error ? error.message : String(error);
  }
  state.working = false;
  render();
}

// ── Sign in ────────────────────────────────────────────────────────────────

async function signIn() {
  const run = ++signInRun;
  state.error = null;
  state.working = true;
  render();
  try {
    const start = await api.startSignIn();
    state.userCode = start.userCode;
    state.view = 'code';
    state.working = false;
    render();
    post({ type: 'open', url: start.verificationUriComplete });
    const until = Date.now() + start.expiresIn * 1000;
    const wait = Math.max(start.interval, 3) * 1000;
    while (run === signInRun && Date.now() < until) {
      await new Promise((r) => setTimeout(r, wait));
      if (run !== signInRun) return;
      const token = await api.finishSignIn(start.deviceCode);
      if (token) {
        state.saved = { ...state.saved, token };
        save();
        post({ type: 'notify', text: 'Signed in to Resigna' });
        await afterSignIn();
        return;
      }
    }
    if (run === signInRun) {
      state.view = 'signed-out';
      state.error = 'The code ran out. Start again.';
      render();
    }
  } catch (error) {
    if (run !== signInRun) return;
    state.view = 'signed-out';
    if (error instanceof ApiError && error.code === 'access_denied') {
      state.error = 'Sign-in was declined in Resigna.';
      state.working = false;
      render();
    } else fail(error);
  }
}

async function afterSignIn() {
  if (state.link && state.link.serverId === state.saved.serverId) {
    state.view = 'linked';
    render();
    await refresh(true);
    return;
  }
  await loadProjects();
}

async function signOut() {
  signInRun++;
  stopRefresh();
  try {
    if (state.saved.token) await api.signOut();
  } catch {
    // Signing out locally is enough; the token can also be removed in Settings.
  }
  state.saved = { ...state.saved, token: null };
  save();
  state.view = 'signed-out';
  render();
}

// ── Pick and place ─────────────────────────────────────────────────────────

async function loadProjects() {
  state.view = 'pick';
  state.working = true;
  render();
  try {
    state.projects = (await api.projects()).projects;
    state.projectId = state.projects[0]?.id ?? '';
    await loadStudies();
  } catch (error) {
    fail(error);
  }
}

async function loadStudies() {
  state.studies = [];
  state.studyId = '';
  if (state.projectId) state.studies = (await api.studies(state.projectId)).studies;
  state.working = false;
  render();
}

async function placeProject() {
  const project = state.projects.find((p) => p.id === state.projectId);
  if (!project) return;
  state.error = null;
  state.working = true;
  render();
  try {
    const studyId = state.studyId || null;
    const study = state.studies.find((s) => s.id === studyId);
    const name = [state.fileName, study?.title].filter(Boolean).join(' · ') || 'FigJam board';
    const { canvas } = await api.linkCanvas(project.id, {
      fileKey: state.fileKey,
      name: name.slice(0, 200),
      studyId,
    });
    state.link = {
      serverId: state.saved.serverId,
      projectId: project.id,
      projectName: study ? `${project.name} · ${study.title}` : project.name,
      studyId,
      canvasId: canvas.id,
      cursor: 0,
    };
    post({ type: 'link', link: state.link });
    state.view = 'linked';
    await refresh(true);
  } catch (error) {
    fail(error);
  }
}

async function unlinkPage() {
  stopRefresh();
  post({ type: 'unlink' });
  state.link = null;
  await loadProjects();
}

// ── Keep fresh ─────────────────────────────────────────────────────────────

function stopRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

function scheduleRefresh() {
  stopRefresh();
  refreshTimer = setTimeout(() => void refresh(false), REFRESH_MS);
}

let placing = false;
let sent = 0;

let collecting: ((ops: BoardOp[]) => void) | null = null;

/** Asks the main thread what people changed on the board. */
function collect(): Promise<BoardOp[]> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish([]), 5000);
    function finish(ops: BoardOp[]) {
      clearTimeout(timer);
      collecting = null;
      resolve(ops);
    }
    collecting = finish;
    post({ type: 'collect' });
  });
}

/**
 * One round: sends what people changed on the board to Resigna, then places
 * the board again when anything changed there (or when asked).
 */
async function refresh(force: boolean, again = false) {
  const link = state.link;
  if (!link || !state.saved.token || placing) return;
  stopRefresh();
  try {
    const ops = await collect();
    let applied: { ops: BoardOp[]; results: ApplyResult[] } | undefined;
    if (ops.length > 0) {
      const { results } = await api.applyChanges(link.projectId, link.canvasId, ops);
      applied = { ops, results };
      sent = results.filter((r) => r.applied).length;
      force = true;
    }
    if (!force) {
      const { changes } = await api.changes(link.projectId, link.cursor);
      clearError();
      if (changes.length === 0) {
        scheduleRefresh();
        return;
      }
    }
    placing = true;
    state.working = true;
    state.status = 'Updating the board…';
    render();
    const board = await api.board(link.projectId, link.studyId);
    post({ type: 'place', board, serverUrl: server().url, again, applied });
    state.link = { ...link, cursor: board.cursor };
  } catch (error) {
    placing = false;
    fail(error);
    if (state.view === 'linked') scheduleRefresh();
  }
}

async function syncLayout(nodes: SyncNode[]) {
  const link = state.link;
  if (!link || !state.saved.token) return;
  try {
    await api.syncNodes(link.projectId, link.canvasId, nodes);
    clearError();
  } catch (error) {
    if (error instanceof TypeError) {
      state.error = `The board is up to date, but its layout couldn’t be saved to ${server().label}.`;
      render();
    } else fail(error);
  }
}

/** A later call worked, so an earlier problem is over. */
function clearError() {
  if (!state.error) return;
  state.error = null;
  render();
}

// ── Messages from the main thread ──────────────────────────────────────────

onmessage = (event: MessageEvent<{ pluginMessage?: ToUi }>) => {
  const message = event.data.pluginMessage;
  if (!message) return;
  switch (message.type) {
    case 'init': {
      stopRefresh();
      state.saved = message.saved;
      selectServer(message.saved.serverId);
      state.link = message.link;
      state.fileKey = message.fileKey;
      state.fileName = message.fileName;
      state.error = null;
      if (state.link && state.link.serverId !== state.saved.serverId) {
        selectServer(state.link.serverId);
        state.saved = { ...state.saved, token: null };
      }
      if (!state.saved.token) {
        state.view = 'signed-out';
        render();
      } else void afterSignIn();
      break;
    }
    case 'placed': {
      placing = false;
      state.working = false;
      const changed = message.created + message.updated + message.removed;
      const toResigna = sent
        ? ` Sent ${sent} ${sent === 1 ? 'change' : 'changes'} to Resigna.`
        : '';
      sent = 0;
      state.status = changed
        ? `Updated at ${time()}: ${message.created} added, ${message.updated} changed, ${message.removed} removed.${toResigna}`
        : `Up to date at ${time()}.${toResigna}`;
      render();
      void syncLayout(message.nodes);
      scheduleRefresh();
      break;
    }
    case 'layout':
      void syncLayout(message.nodes);
      break;
    case 'collected':
      collecting?.(message.ops);
      break;
    case 'failed':
      placing = false;
      state.working = false;
      state.error = message.message;
      render();
      if (state.view === 'linked') scheduleRefresh();
      break;
  }
};

// ── View ───────────────────────────────────────────────────────────────────

const app = document.getElementById('app')!;

function render() {
  const busy = state.working ? 'disabled' : '';
  const error = state.error ? `<p class="error" role="alert">${esc(state.error)}</p>` : '';
  let body = '';
  switch (state.view) {
    case 'loading':
      body = `<p class="muted">Loading…</p>`;
      break;
    case 'signed-out':
      body = `
        <h1>Bring your research into FigJam</h1>
        <p class="muted">Place a project’s themes as sections and its observations and quotes as stickies. The board stays up to date while this plugin is open.</p>
        ${
          SERVERS.length > 1
            ? `<label>Server
          <select id="server" ${busy}>
            ${SERVERS.map((s) => `<option value="${s.id}" ${s.id === state.saved.serverId ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
        </label>`
            : ''
        }
        <p class="muted small">You need a free Resigna account. <button id="help" class="link">How this works</button></p>
        <button id="sign-in" class="primary" ${busy}>Sign in with ${esc(server().label)}</button>`;
      break;
    case 'code':
      body = `
        <h1>Approve in your browser</h1>
        <p class="muted">A ${esc(server().label)} page opened. Check that it shows this code, then choose Allow.</p>
        <p class="code">${esc(state.userCode ?? '')}</p>
        <p class="muted small">Waiting for you to approve…</p>
        <button id="cancel">Cancel</button>`;
      break;
    case 'pick':
      body = `
        <h1>Choose what to place</h1>
        ${
          state.projects.length === 0 && !state.working
            ? `<p class="muted">You don’t have any projects in ${esc(server().label)} yet.</p>`
            : `<label>Project
                <select id="project" ${busy}>
                  ${state.projects.map((p) => `<option value="${p.id}" ${p.id === state.projectId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </label>
              <label>Study
                <select id="study" ${busy}>
                  <option value="">All studies</option>
                  ${state.studies.map((s) => `<option value="${s.id}" ${s.id === state.studyId ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
                </select>
              </label>
              <p class="muted small">Accepted themes and observations are placed, plus ones made on this board that are waiting for review. Quotes from people who withdrew consent or from sensitive sources stay in Resigna.</p>
              <button id="place" class="primary" ${busy || (state.projectId ? '' : 'disabled')}>Place on this page</button>`
        }
        <button id="sign-out" class="link">Sign out</button>`;
      break;
    case 'linked':
      body = `
        <h1>${esc(state.link?.projectName ?? '')}</h1>
        <p class="muted">This page and ${esc(server().label)} stay in step while the plugin is open. Move a sticky to another section to move it to that theme (hold Alt to copy it); rename a section to rename the theme. New named sections and stickies you add to a section wait in Resigna for review.</p>
        <p class="status" aria-live="polite">${esc(state.status)}</p>
        <button id="refresh" class="primary" ${busy}>Update now</button>
        <button id="again" ${busy}>Put back removed stickies</button>
        <div class="row">
          <button id="unlink" class="link" ${busy}>Unlink this page</button>
          <button id="sign-out" class="link">Sign out</button>
        </div>`;
      break;
  }
  app.innerHTML = body + error;
  bind();
}

function on(id: string, event: string, handler: (e: Event) => void) {
  document.getElementById(id)?.addEventListener(event, handler);
}

function bind() {
  on('server', 'change', (e) => {
    selectServer((e.target as HTMLSelectElement).value as Server['id']);
    save();
    render();
  });
  on('sign-in', 'click', () => void signIn());
  on('help', 'click', () => post({ type: 'open', url: HELP_URL }));
  on('cancel', 'click', () => {
    signInRun++;
    state.view = 'signed-out';
    render();
  });
  on('project', 'change', (e) => {
    state.projectId = (e.target as HTMLSelectElement).value;
    state.working = true;
    render();
    loadStudies().catch(fail);
  });
  on('study', 'change', (e) => {
    state.studyId = (e.target as HTMLSelectElement).value;
  });
  on('place', 'click', () => void placeProject());
  on('refresh', 'click', () => void refresh(true));
  on('again', 'click', () => void refresh(true, true));
  on('unlink', 'click', () => void unlinkPage());
  on('sign-out', 'click', () => void signOut());
}

render();
post({ type: 'ready' });
