// TMDB identifiers such as "/<hash>.jpg" are not files on flixie.co.uk.
// Escape only the leading slash of an exact artwork string in static data.
// Both JSON.parse and JS string literals recover the original identifier,
// so the existing image resolvers can still choose the right CDN size.
export function escapeArtworkPaths(data) {
  return data.replace(/(["'])\/(?=[A-Za-z0-9_-]{20,}\.(?:jpe?g|png|webp)\1)/g, '$1\\u002f');
}

export function embeddedData(value) {
  return escapeArtworkPaths(JSON.stringify(value).replace(/</g, '\\u003c'));
}
