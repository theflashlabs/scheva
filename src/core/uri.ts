export interface ParsedUri {
  scheme?: string;
  authority?: string;
  host?: string;
  path: string;
  query?: string;
  fragment?: string;
}

const URI_REGEX = /^(?:([a-z][a-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i;

export function parseUri(uri: string): ParsedUri {
  const match = uri.match(URI_REGEX);
  if (!match) {
    return { path: uri };
  }
  return {
    scheme: match[1]?.toLowerCase(),
    authority: match[2],
    host: match[2],
    path: match[3] || '',
    query: match[4],
    fragment: match[5],
  };
}

export function serializeUri(parsed: ParsedUri): string {
  let result = '';
  if (parsed.scheme !== undefined) {
    result += parsed.scheme + ':';
  }
  if (parsed.authority !== undefined) {
    result += '//' + parsed.authority;
  }
  result += parsed.path;
  if (parsed.query !== undefined) {
    result += '?' + parsed.query;
  }
  if (parsed.fragment !== undefined) {
    result += '#' + parsed.fragment;
  }
  return result;
}

function removeDotSegments(path: string): string {
  const input = path.split('/');
  const output: string[] = [];
  for (const segment of input) {
    if (segment === '.') {
      continue;
    } else if (segment === '..') {
      output.pop();
    } else {
      output.push(segment);
    }
  }
  return output.join('/');
}

export function resolveUri(base: string, ref: string): string {
  const r = parseUri(ref);

  // Absolute URI — use as-is
  if (r.scheme !== undefined) {
    return serializeUri({ ...r, path: removeDotSegments(r.path) });
  }

  const b = parseUri(base);

  if (r.authority !== undefined) {
    return serializeUri({
      scheme: b.scheme,
      authority: r.authority,
      host: r.host,
      path: removeDotSegments(r.path),
      query: r.query,
      fragment: r.fragment,
    });
  }

  if (r.path === '') {
    return serializeUri({
      scheme: b.scheme,
      authority: b.authority,
      host: b.host,
      path: b.path,
      query: r.query !== undefined ? r.query : b.query,
      fragment: r.fragment,
    });
  }

  let targetPath: string;
  if (r.path.startsWith('/')) {
    targetPath = removeDotSegments(r.path);
  } else {
    const basePath = b.authority !== undefined && b.path === '' ? '/' : b.path;
    const lastSlash = basePath.lastIndexOf('/');
    targetPath = removeDotSegments(
      (lastSlash >= 0 ? basePath.slice(0, lastSlash + 1) : '') + r.path,
    );
  }

  return serializeUri({
    scheme: b.scheme,
    authority: b.authority,
    host: b.host,
    path: targetPath,
    query: r.query,
    fragment: r.fragment,
  });
}
