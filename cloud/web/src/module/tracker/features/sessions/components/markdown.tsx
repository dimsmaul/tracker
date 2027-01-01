import type { Components } from 'react-markdown';

import remarkGfm from 'remark-gfm';
import ReactMarkdown from 'react-markdown';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';

// ----------------------------------------------------------------------

type Node = { type: string; value?: string; children?: Node[] };

const FLOW = ['root', 'blockquote', 'listItem', 'footnoteDefinition'];

function lines(value: string): Node[] {
  return value
    .split('\n')
    .flatMap((line, index) => [
      ...(index ? [{ type: 'break' }] : []),
      { type: 'text', value: line },
    ]);
}

function asTyped(node: Node, parent: string): Node[] {
  if (node.type === 'text') return lines(node.value ?? '');
  if (node.type === 'html') {
    const children = lines(node.value ?? '');
    return FLOW.includes(parent) ? [{ type: 'paragraph', children }] : children;
  }
  return [keepTyped(node)];
}

function keepTyped(node: Node): Node {
  if (!node.children) return node;
  return { ...node, children: node.children.flatMap((child) => asTyped(child, node.type)) };
}

const remarkAsTyped = () => keepTyped;

// ----------------------------------------------------------------------

const components: Components = {
  a: ({ href, children }) =>
    href ? (
      <Link href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </Link>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt, src }) => <span>{alt || String(src ?? '')}</span>,
  table: ({ children }) => (
    <Box sx={{ overflowX: 'auto' }}>
      <table>{children}</table>
    </Box>
  ),
};

const styles = {
  minWidth: 0,
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  '& > :first-of-type': { mt: 0 },
  '& > :last-child': { mb: 0 },
  '& p, & ul, & ol, & pre, & blockquote, & table': { my: 1 },
  '& ul, & ol': { pl: 3 },
  '& h1, & h2, & h3, & h4, & h5, & h6': { mt: 2, mb: 1, typography: 'subtitle2' },
  '& h1, & h2': { typography: 'subtitle1' },
  '& code': {
    px: 0.5,
    borderRadius: 0.5,
    fontFamily: 'monospace',
    bgcolor: 'action.selected',
  },
  '& pre': {
    p: 1.5,
    borderRadius: 1,
    overflowX: 'auto',
    whiteSpace: 'pre',
    overflowWrap: 'normal',
    bgcolor: 'action.selected',
  },
  '& pre code': { p: 0, bgcolor: 'transparent' },
  '& table': { borderCollapse: 'collapse', overflowWrap: 'normal' },
  '& th, & td': { px: 1, py: 0.5, border: 1, borderColor: 'divider', textAlign: 'left' },
  '& blockquote': {
    mx: 0,
    pl: 1.5,
    borderLeft: 3,
    borderColor: 'divider',
    color: 'text.secondary',
  },
} as const;

export function Markdown({ children }: { children: string }) {
  return (
    <Box sx={styles}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkAsTyped]} components={components}>
        {children}
      </ReactMarkdown>
    </Box>
  );
}
