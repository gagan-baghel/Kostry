import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const port = process.env.E2E_PORT || '3100';
const baseURL = `http://localhost:${port}`;

function flipCase(value) {
  return value
    .split('')
    .map((char) => {
      if (char >= 'a' && char <= 'z') return char.toUpperCase();
      if (char >= 'A' && char <= 'Z') return char.toLowerCase();
      return char;
    })
    .join('');
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function fetchWithTimeout(url, init = {}) {
  const signal = AbortSignal.timeout(5000);
  return fetch(url, { ...init, signal });
}

function startServer() {
  const hasBuild = existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'));
  const command = hasBuild
    ? ['run', 'start', '--', '--hostname', 'localhost', '--port', port]
    : ['run', 'dev', '--', '--hostname', 'localhost', '--port', port];
  const child = spawn(
    'npm',
    command,
    {
      cwd: process.cwd(),
      env: { ...process.env, PORT: port },
      stdio: ['ignore', 'pipe', 'pipe'],
      // Own process group. `npm run dev|start` execs the real server as a
      // GRANDCHILD, so signalling `npm` alone leaves it running, still holding
      // the stdout/stderr pipes this process is reading. Node then keeps those
      // handles alive and never exits — the script finishes its assertions and
      // hangs forever, which is exactly how it stalled on CI.
      detached: true,
    }
  );

  let output = '';
  const capture = (chunk) => {
    output += chunk.toString();
    if (output.length > 12000) {
      output = output.slice(-12000);
    }
  };

  child.stdout.on('data', capture);
  child.stderr.on('data', capture);

  return {
    child,
    getOutput() {
      return output;
    },
  };
}

// Signal the whole process group (negative pid) so the real server dies with
// npm. Falls back to the direct child if the group is already gone.
function signalTree(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    try { child.kill(signal); } catch { /* already dead */ }
  }
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  signalTree(child, 'SIGTERM');
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (child.exitCode !== null) break;
    await delay(250);
  }
  if (child.exitCode === null) signalTree(child, 'SIGKILL');
  // Detach the pipes explicitly. Even after the group dies, a lingering open
  // fd would keep the event loop alive and hold the process open.
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
}

async function waitForServer(child, getOutput) {
  let lastError = null;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}\n${getOutput()}`);
    }
    try {
      const response = await fetchWithTimeout(`${baseURL}/`);
      if (response.ok) {
        return;
      }
      lastError = new Error(`Server responded with ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(1000);
  }
  throw new Error(`Timed out waiting for server.\n${lastError}\n${getOutput()}`);
}

async function getJson(pathname) {
  const response = await fetchWithTimeout(`${baseURL}${pathname}`);
  return {
    response,
    body: await response.json().catch(() => null),
  };
}

async function run() {
  const { child, getOutput } = startServer();

  try {
    await waitForServer(child, getOutput);

    const [home, stories, chapters] = await Promise.all([
      fetchWithTimeout(`${baseURL}/`),
      getJson('/api/stories?limit=10'),
      getJson('/api/chapters/recent?limit=1'),
    ]);

    assert(home.ok, `GET / failed with ${home.status}`);
    assert(stories.response.ok, `GET /api/stories failed with ${stories.response.status}: ${JSON.stringify(stories.body)}`);
    assert(chapters.response.ok, `GET /api/chapters/recent failed with ${chapters.response.status}: ${JSON.stringify(chapters.body)}`);

    const storyList = Array.isArray(stories.body?.stories) ? stories.body.stories : [];
    const candidate = storyList.find((story) => {
      const username = story?.author?.username;
      return typeof username === 'string' && /[A-Za-z]/.test(username);
    });

    if (candidate) {
      const originalUsername = candidate.author.username;
      const alternateCasing = flipCase(originalUsername);

      assert(alternateCasing !== originalUsername, `Unable to derive alternate casing from "${originalUsername}"`);

      const [filteredStories, profile, followers] = await Promise.all([
        getJson(`/api/stories?author=${encodeURIComponent(alternateCasing)}&limit=10`),
        getJson(`/api/users/${encodeURIComponent(alternateCasing)}`),
        getJson(`/api/users/${encodeURIComponent(alternateCasing)}/followers`),
      ]);

      assert(
        filteredStories.response.ok,
        `Case-insensitive author filter failed with ${filteredStories.response.status}: ${JSON.stringify(filteredStories.body)}`
      );
      assert(
        profile.response.ok,
        `Case-insensitive profile lookup failed with ${profile.response.status}: ${JSON.stringify(profile.body)}`
      );
      assert(
        followers.response.ok,
        `Case-insensitive followers lookup failed with ${followers.response.status}: ${JSON.stringify(followers.body)}`
      );

      const filteredList = Array.isArray(filteredStories.body?.stories) ? filteredStories.body.stories : [];
      assert(filteredList.length > 0, 'Case-insensitive author filter returned no stories');
      assert(
        filteredList.every((story) => story?.author?._id === candidate.author._id),
        'Case-insensitive author filter returned stories from the wrong author'
      );
    } else {
      console.warn('Skipping case-insensitive author smoke check because no visible author username with letters was available.');
    }

    process.stdout.write('E2E smoke checks passed.\n');
  } finally {
    await stopServer(child);
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
