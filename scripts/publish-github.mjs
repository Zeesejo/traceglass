// Maintainer utility. Creates this public repository using an existing Git
// Credential Manager login; the token remains in memory and is never logged.
import { spawnSync } from 'node:child_process';
const result = spawnSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n',
  encoding: 'utf8',
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
});
if (result.status !== 0)
  throw new Error(
    'GitHub authentication is unavailable. Sign in through Git Credential Manager.',
  );
const credentials = Object.fromEntries(
  result.stdout
    .trim()
    .split('\n')
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);
const headers = {
  Authorization: 'Bearer ' + credentials.password,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json',
};
const repo = 'Zeesejo/traceglass';
async function api(path, method = 'GET', body) {
  const options = { method, headers };
  if (body && method !== 'GET') options.body = JSON.stringify(body);
  const response = await fetch('https://api.github.com' + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      'GitHub HTTP ' +
        response.status +
        ': ' +
        (data.message ?? 'Request failed'),
    );
  return data;
}
const user = await api('/user');
if (user.login.toLowerCase() !== 'zeesejo')
  throw new Error('GitHub account does not match Zeesejo.');
const check = await fetch('https://api.github.com/repos/' + repo, { headers });
if (check.status === 404) {
  const created = await api('/user/repos', 'POST', {
    name: 'traceglass',
    description:
      'Good claims leave a trail. An AI evidence workbench with exact source citations, a private baseline, and local Ollama review.',
    private: false,
    auto_init: false,
    homepage: '',
    has_issues: true,
    has_projects: false,
    has_wiki: false,
  });
  console.log('Created ' + created.html_url);
} else if (check.ok) {
  console.log(
    'Repository already exists; no repository was created or overwritten.',
  );
} else throw new Error('Could not inspect repository: HTTP ' + check.status);
await api('/repos/' + repo + '/topics', 'PUT', {
  names: [
    'ai',
    'llm',
    'ollama',
    'rag',
    'explainable-ai',
    'fact-checking',
    'typescript',
    'react',
    'local-first',
    'open-source',
    'citations',
  ],
});
console.log('Repository topics configured.');
