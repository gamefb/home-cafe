// Reads and saves menu.yml on GitHub, straight from the browser. Reading needs
// nothing (the repo is public). Saving needs an access token with write access to
// the repo: GitHub checks it on every save, so this page can't be used to change
// the menu without one. The token is kept in this browser and sent only to
// api.github.com.

const KEY = 'home-cafe:token';

export class GitHubError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // 'token' | 'permission' | 'conflict' | 'offline' | 'other'
  }
}

export class GitHubFile {
  #token;

  constructor({ repo, branch, path }) {
    Object.assign(this, { repo, branch, path });
    this.#token = read(KEY, 'sessionStorage') ?? read(KEY);
  }

  get token() {
    return this.#token;
  }

  get #signature() {
    return { name: 'Menu editor', email: `${this.repo.split('/')[0]}@users.noreply.github.com` };
  }

  /** Keep the token in this browser, or only until the tab is closed. */
  remember(token, stay) {
    this.forget();
    this.#token = token;
    write(KEY, token, stay ? 'localStorage' : 'sessionStorage');
  }

  forget() {
    this.#token = null;
    write(KEY, null);
    write(KEY, null, 'sessionStorage');
  }

  /** → { text, sha } */
  async load() {
    const res = await this.#request(`contents/${this.path}?ref=${encodeURIComponent(this.branch)}`);
    const { content, sha } = await res.json();
    return { text: decode(content), sha };
  }

  /** Save as a commit. `sha` is the version being replaced; GitHub refuses if it isn't the latest. */
  async save(text, sha, message) {
    const res = await this.#request(`contents/${this.path}`, {
      method: 'PUT',
      // Without this, GitHub signs the commit with the owner's own name and email,
      // and the history of a public repo is public.
      body: JSON.stringify({ message, content: encode(text), sha, branch: this.branch, author: this.#signature, committer: this.#signature }),
    });
    const body = await res.json();
    return { text, sha: body.content.sha };
  }

  /** Can the owner of this token change the repo? Throws a GitHubError if not. */
  async check(token = this.token) {
    const { permissions } = await (await this.#request('', {}, token)).json();
    if (!permissions?.push) {
      throw new GitHubError('permission', 'That token’s account isn’t allowed to change this menu.');
    }
  }

  async #request(path, options = {}, token = this.token) {
    if (token && !isSecureContext) {
      throw new GitHubError('other', 'This page isn’t on a secure connection, so the token wasn’t sent.');
    }
    let res;
    try {
      res = await fetch(`https://api.github.com/repos/${this.repo}${path && `/${path}`}`, {
        ...options,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      throw new GitHubError('offline', 'Couldn’t reach GitHub. Check your connection and try again.');
    }
    if (res.ok) return res;

    const detail = (await res.json().catch(() => ({}))).message ?? '';
    if (res.status === 401) {
      throw new GitHubError('token', 'GitHub didn’t accept that token. It may have expired or been deleted.');
    }
    if (res.status === 409 || (res.status === 422 && /sha/i.test(detail))) {
      throw new GitHubError('conflict', 'menu.yml was changed on GitHub after you opened it.');
    }
    if ((res.status === 403 || res.status === 404) && options.method === 'PUT') {
      throw new GitHubError('permission', `This token can’t change ${this.repo}. It needs that repository selected, with Contents set to “Read and write”.`);
    }
    throw new GitHubError('other', `GitHub answered with an error (${res.status}${detail && `: ${detail}`}).`);
  }
}

function encode(text) {
  let bytes = '';
  for (const b of new TextEncoder().encode(text)) bytes += String.fromCharCode(b);
  return btoa(bytes);
}

function decode(base64) {
  return new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
}

/** Browser storage that never throws (private windows, blocked storage). */
export function read(key, area = 'localStorage') {
  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
}
export function write(key, value, area = 'localStorage') {
  try {
    if (value) window[area].setItem(key, value);
    else window[area].removeItem(key);
  } catch { /* nothing to do */ }
}
