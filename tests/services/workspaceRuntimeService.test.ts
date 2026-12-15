import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  resolveWorkspace,
  workspaceConfig,
  workspaceEnabled,
} from '../../src/services/workspaceRuntimeService.js';

describe('workspace host protocol', () => {
  const config = { command: process.execPath, env: { MCPHUB_WORKSPACE_PROTOCOL: '1' } };
  const host = () =>
    new StdioClientTransport({
      command: process.execPath,
      args: [
        '-e',
        `
      process.stdin.once('data', data => {
        const {id, method, params} = JSON.parse(data);
        if (method !== 'workspace/resolve' || params.extra || params.file_path !== '/trusted/a.ts') process.exit(1);
        console.log(JSON.stringify({jsonrpc:'2.0', id, result:{root:'/trusted'}}));
      });
    `,
      ],
      env: workspaceConfig(config, 'resolve').env,
    });

  it('resolves only paths and releases the short lived resolver', async () => {
    const transport = host();
    expect(workspaceEnabled(config)).toBe(true);
    expect(workspaceEnabled({ command: 'node' })).toBe(false);
    await expect(
      resolveWorkspace(transport, { file_path: '/trusted/a.ts', extra: true }),
    ).resolves.toBe('/trusted');
    expect(transport.pid).toBeNull();
    expect(config.env).toEqual({ MCPHUB_WORKSPACE_PROTOCOL: '1' });
  });

  it('fails closed on host denial', async () => {
    await expect(resolveWorkspace(host(), { file_path: '/other/a.ts' })).rejects.toThrow(
      'Workspace unavailable',
    );
  });
});
