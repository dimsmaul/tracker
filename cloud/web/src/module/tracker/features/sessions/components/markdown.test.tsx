import { it, expect, describe } from 'vitest';
import { screen } from '@testing-library/react';

import { renderWithAppProviders } from 'src/test/render';

import { Markdown } from './markdown';

// ----------------------------------------------------------------------

const TEXT = `| Name | Total |
| --- | --- |
| Ana | 3 |

**bold**

<system-reminder>
keep me
</system-reminder>

<browser_instruction>go</browser_instruction> <script>alert(1)</script>

[bad](javascript:alert(1)) [good](https://example.com) ![chart](https://example.com/a.png)

first
second`;

describe('Markdown', () => {
  it('renders markdown and keeps untrusted content inert', async () => {
    renderWithAppProviders(<Markdown>{TEXT}</Markdown>);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    const text = document.body.textContent;
    expect(text).toContain('<system-reminder>');
    expect(text).toContain('<browser_instruction>go</browser_instruction>');
    expect(text).toContain('<script>alert(1)</script>');
    expect(document.querySelector('system-reminder, browser_instruction, script, img')).toBeNull();
    expect(screen.getByText('bad').closest('a')).toBeNull();
    const good = screen.getByRole('link', { name: 'good' });
    expect(good).toHaveAttribute('target', '_blank');
    expect(good).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('chart')).toBeInTheDocument();
    expect(screen.getByText(/first/).querySelector('br')).not.toBeNull();
  });
});
