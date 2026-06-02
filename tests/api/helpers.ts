import { BRIDGE_URL, bridgeHeaders } from './setup';

export async function sendChatMessage(
  message: string,
  systemPrompt?: string,
): Promise<{ text: string; toolCalls?: Array<{ name: string; args: Record<string, unknown> }> }> {
  const response = await fetch(`${BRIDGE_URL}/ai/claude/query`, {
    method: 'POST',
    headers: bridgeHeaders(),
    body: JSON.stringify({
      messages: [{ role: 'user', content: message }],
      systemPrompt: systemPrompt || 'You are a helpful life coach assistant. Use tool calls when the user asks you to perform actions.',
      model: 'sonnet',
    }),
  });
  if (!response.ok) {
    throw new Error(`Bridge returned ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

export async function bridgeGet(path: string): Promise<Response> {
  return fetch(`${BRIDGE_URL}${path}`, {
    headers: bridgeHeaders(),
  });
}

export async function bridgePost(path: string, body: unknown): Promise<Response> {
  return fetch(`${BRIDGE_URL}${path}`, {
    method: 'POST',
    headers: bridgeHeaders(),
    body: JSON.stringify(body),
  });
}
