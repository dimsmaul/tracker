import type { ToolCall, SessionRequest } from '../types';

// ----------------------------------------------------------------------

export type PromptGroup = { id: string | null; prompt: string | null; requests: SessionRequest[] };

export type Step =
  | { kind: 'text'; text: string }
  | { kind: 'tools'; tools: ToolCall[] }
  | { kind: 'problem'; status: string; error: string | null };

function groupOf(groups: PromptGroup[], request: SessionRequest) {
  if (request.prompt_id) return groups.find((group) => group.id === request.prompt_id);
  return request.prompt === null ? groups.at(-1) : undefined;
}

export function byPrompt(requests: SessionRequest[]) {
  const groups: PromptGroup[] = [];
  for (const request of requests) {
    const group = groupOf(groups, request);
    if (group) {
      group.prompt ??= request.prompt;
      group.requests.push(request);
    } else {
      groups.push({ id: request.prompt_id, prompt: request.prompt, requests: [request] });
    }
  }
  return groups;
}

function addTools(result: Step[], tools: ToolCall[] | null) {
  if (!tools?.length) return;
  const last = result.at(-1);
  if (last?.kind === 'tools') last.tools.push(...tools);
  else result.push({ kind: 'tools', tools: [...tools] });
}

export function steps(requests: SessionRequest[]) {
  const result: Step[] = [];
  for (const request of requests) {
    if (request.response !== null) result.push({ kind: 'text', text: request.response });
    addTools(result, request.tools);
    if (request.status !== null && request.status !== 'ok') {
      result.push({ kind: 'problem', status: request.status, error: request.error });
    }
  }
  return result;
}
