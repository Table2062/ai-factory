import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DockerRunner, parseToolsEnv, toolsToml } from '../src/runner/docker';
import type { WorkspaceSpec } from '../src/runner/types';

const SCRIPT = `#!/bin/sh
d="$(dirname "$0")"
printf '%s\\n' "$*" | tr '\\n' ' ' >> "$d/log"
echo >> "$d/log"
case "$*" in
  *printenv*) echo /usr/local/bin:/usr/bin:/bin ;;
  *FACTORY_TOOLS*)
    [ -f "$d/install.err" ] && { cat "$d/install.err" >&2; exit 1; }
    echo 'mise noise'
    echo '{"path":"/opt/mise/installs/java/21/bin:/opt/mise/installs/node/24/bin","env":{"JAVA_HOME":"/opt/mise/installs/java/21","MISE_SHELL":"sh","bad-key":"x"}}' ;;
  run*) echo abcdef1234567890 ;;
esac
exit 0
`;

let dir: string;
function setup(files: Record<string, string> = {}) {
  dir = mkdtempSync(join(tmpdir(), 'fake-docker-tools-'));
  writeFileSync(join(dir, 'docker'), SCRIPT);
  chmodSync(join(dir, 'docker'), 0o755);
  for (const [k, v] of Object.entries(files)) writeFileSync(join(dir, k), v);
  return new DockerRunner('test', 'local', 1, { ...process.env, PATH: `${dir}:${process.env.PATH}` }, 'missing', 300);
}
const log = () =>
  existsSync(join(dir, 'log'))
    ? readFileSync(join(dir, 'log'), 'utf8')
        .trim()
        .split('\n')
        .map((x) => x.trimEnd())
    : [];
const emit = (() => undefined) as never;

const spec: WorkspaceSpec = {
  taskId: 7,
  runId: 'abcd1234-run',
  image: 'agent-img',
  env: {},
  vars: { GRADLE_USER_HOME: '/cache/gradle' },
  tools: {
    image: 'base-img',
    volume: 'factory-toolcache',
    tools: { java: 'zulu-21', 'aqua:anthropics/claude-code': '2.1.323' },
  },
};

describe('DockerRunner tools', () => {
  it('installs the tools in a run volume and gives their paths to the agent container', async () => {
    const r = setup();
    await r.start(spec, emit);
    const l = log();
    expect(l[0]).toBe('run --rm --pull=missing --entrypoint printenv agent-img PATH');
    expect(l[1]).toBe(
      'volume create --label ai-factory.run=abcd1234-run --label ai-factory.task=7 factory-7-abcd1234-tools',
    );
    const install = l[2] ?? '';
    expect(install).toContain('--name factory-7-abcd1234-tools');
    expect(install).toContain('--volume factory-toolcache:/opt/mise --volume factory-7-abcd1234-tools:/out');
    expect(install).toContain('--user root');
    expect(install).toMatch(/base-img -c .* sh java aqua:anthropics\/claude-code$/);
    const agent = l[3] ?? '';
    expect(agent).toContain('--volume factory-7-abcd1234-tools:/opt/mise');
    expect(agent).toContain('--env GRADLE_USER_HOME=/cache/gradle');
    expect(agent).toContain('--env JAVA_HOME=/opt/mise/installs/java/21');
    expect(agent).toContain(
      '--env PATH=/opt/mise/installs/java/21/bin:/opt/mise/installs/node/24/bin:/usr/local/bin:/usr/bin:/bin',
    );
    expect(agent).not.toContain('MISE_SHELL');
    expect(agent).toMatch(/ agent-img sleep infinity$/);
  });

  it('gives no tool volume and no installer to a run with no tools', async () => {
    const r = setup();
    await r.start({ ...spec, tools: undefined }, emit);
    expect(log()).toHaveLength(1);
    expect(log()[0]).not.toContain('/opt/mise');
  });

  it('fails the start with the last lines of the installer and removes the run', async () => {
    const r = setup({ 'install.err': 'mise ERROR no such tool: jaav\n' });
    await expect(r.start(spec, emit)).rejects.toThrow(
      /Cannot install the tools \(exit code 1\): mise ERROR no such tool/,
    );
    expect(log().some((x) => x.startsWith('volume ls --quiet --filter label=ai-factory.run=abcd1234-run'))).toBe(true);
  });
});

describe('toolsToml', () => {
  it('quotes the names and the versions', () => {
    expect(toolsToml({ java: 'zulu-21', 'aqua:anthropics/claude-code': '2.1.323' })).toBe(
      '[tools]\n"java" = "zulu-21"\n"aqua:anthropics/claude-code" = "2.1.323"\n',
    );
  });
});

describe('parseToolsEnv', () => {
  it('puts the tool paths before the image path', () => {
    expect(parseToolsEnv('{"path":"/opt/mise/a/bin","env":{}}', '/usr/bin')).toEqual({
      PATH: '/opt/mise/a/bin:/usr/bin',
    });
  });

  it('refuses an output with no JSON', () => {
    expect(() => parseToolsEnv('oops', '/usr/bin')).toThrow(/no tool environment: oops/);
  });
});
