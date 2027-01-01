import { it, expect, describe } from 'vitest';

// ----------------------------------------------------------------------

const files = import.meta.glob<object>('../locales/langs/*/*.json', {
  eager: true,
  import: 'default',
});

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keys(child, `${prefix}${key}.`)
      : `${prefix}${key}`
  );
}

function namespaces(lang: string) {
  const folder = `/langs/${lang}/`;
  return Object.fromEntries(
    Object.entries(files)
      .filter(([path]) => path.includes(folder))
      .map(([path, json]) => [path.split(folder)[1], keys(json).sort()])
  );
}

describe('locales', () => {
  it('has identical en and id keys in every namespace', () => {
    expect(Object.keys(namespaces('en'))).not.toHaveLength(0);
    expect(namespaces('id')).toEqual(namespaces('en'));
  });
});
