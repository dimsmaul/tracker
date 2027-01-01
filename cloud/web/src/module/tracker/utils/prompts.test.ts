import type { ToolCall, SessionRequest } from '../types';

import { it, expect, describe } from 'vitest';

import { steps, byPrompt } from './prompts';

const request = (fields: Partial<SessionRequest>) =>
  ({
    prompt_id: null,
    prompt: null,
    response: null,
    tools: null,
    status: 'ok',
    error: null,
    ...fields,
  }) as SessionRequest;
const tool = (name: string) => ({ name }) as ToolCall;

describe('requests per prompt', () => {
  it('groups by prompt id, even when prompts overlap', () => {
    const groups = byPrompt([
      request({ prompt_id: 'a', prompt: 'one' }),
      request({ prompt_id: 'b', prompt: 'two' }),
      request({ prompt_id: 'a' }),
    ]);
    expect(groups.map((g) => [g.prompt, g.requests.length])).toEqual([
      ['one', 2],
      ['two', 1],
    ]);
  });

  it('takes the prompt from whichever request carries it', () => {
    expect(
      byPrompt([request({ prompt_id: 'a' }), request({ prompt_id: 'a', prompt: 'one' })])[0]?.prompt
    ).toBe('one');
  });

  it('starts a group at each prompt when older data has no prompt id', () => {
    const groups = byPrompt([request({ prompt: 'one' }), request({}), request({ prompt: 'two' })]);
    expect(groups.map((g) => g.requests.length)).toEqual([2, 1]);
  });

  it('lists answers, tools and problems in order, without empty steps', () => {
    const list = steps([
      request({ response: 'hi', tools: [tool('Read')] }),
      request({ tools: [tool('Bash')] }),
      request({}),
      request({ status: 'error', error: 'overloaded' }),
      request({ response: 'done' }),
    ]);
    expect(list).toEqual([
      { kind: 'text', text: 'hi' },
      { kind: 'tools', tools: [{ name: 'Read' }, { name: 'Bash' }] },
      { kind: 'problem', status: 'error', error: 'overloaded' },
      { kind: 'text', text: 'done' },
    ]);
  });
});
