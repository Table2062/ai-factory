import { describe, expect, it } from 'vitest';
import { workspaceSpec } from '../src/temporal/workspace-spec';

const environment = { image: 'env-img', volumes: [], files: [], env: {}, docker: false, tools: {} };
const config = {
  toolcache: { image: 'base-img', volume: 'factory-toolcache' },
  environments: {
    plain: environment,
    java: { ...environment, tools: { java: 'zulu-21', 'aqua:anthropics/claude-code': '2.1.400' } },
  },
};
const agent = { defaultImage: 'agent-img', tools: { 'aqua:anthropics/claude-code': '2.1.323' } };

describe('workspaceSpec', () => {
  it('gives no tools to a repository with no environment', () => {
    expect(workspaceSpec(config, {}, agent, 1, 'r')).toEqual({
      taskId: 1,
      runId: 'r',
      image: 'agent-img',
      env: {},
      volumes: [],
      docker: false,
    });
  });

  it('gives no tools to an environment with no tools', () => {
    expect(workspaceSpec(config, { environment: 'plain' }, agent, 1, 'r').tools).toBeUndefined();
  });

  it('adds the agent CLI to the tools of the environment, and the environment wins', () => {
    expect(workspaceSpec(config, { environment: 'java' }, agent, 1, 'r').tools).toEqual({
      image: 'base-img',
      volume: 'factory-toolcache',
      tools: { 'aqua:anthropics/claude-code': '2.1.400', java: 'zulu-21' },
    });
  });
});
