import { it, expect, describe } from 'vitest';

import { tokens } from './tokens';

describe('token totals', () => {
  it('counts input, output and cache', () => {
    const row = {
      tokens_input: 10,
      tokens_output: 5,
      tokens_cache_read: 100,
      tokens_cache_write: null,
    };
    expect(tokens([row, row])).toEqual({ direct: 30, cache: 200, total: 230 });
  });

  it('stays unknown when nothing was reported', () => {
    expect(tokens([{ tokens_input: null, tokens_output: null }])).toEqual({
      direct: null,
      cache: null,
      total: null,
    });
  });
});
