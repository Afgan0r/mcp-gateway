import type { Transport } from '@modelcontextprotocol/server';
import type { ServerConfig } from '../types/index.js';

export const workspaceEnabled = (config?: ServerConfig) =>
  config?.env?.MCPHUB_WORKSPACE_PROTOCOL === '1';

export function workspaceConfig(config: ServerConfig, root: string): ServerConfig {
  return {
    ...config,
    env: { ...config.env, MCPHUB_WORKSPACE_REQUEST: Buffer.from(root).toString('base64url') },
  };
}

// The host sees both the filesystem and its trust policy. Never use a caller's
// raw path as an owner key. Recheck even when an existing owner can be reused.
export async function resolveWorkspace(transport: Transport, args: Record<string, unknown>) {
  const failure = new Error(
    'Workspace unavailable: check the absolute file path, workspace_root and host trust',
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await transport.start();
    return await new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(failure), 10000);
      transport.onerror = transport.onclose = () => reject(failure);
      transport.onmessage = (message) => {
        const root = 'result' in message && message.result?.root;
        if (typeof root !== 'string' || !root || root.length > 8192) reject(failure);
        else resolve(root);
      };
      void transport
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'workspace/resolve',
          params: { file_path: args.file_path, workspace_root: args.workspace_root },
        })
        .catch(() => reject(failure));
    });
  } finally {
    clearTimeout(timer);
    await transport.close();
  }
}
