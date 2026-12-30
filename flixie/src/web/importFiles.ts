import type { MediaKind } from './models';
const limit = 20 * 1024 * 1024;
const decode = (data: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(data);
export interface ImportRow {
  title: string;
  year?: number;
  imdbId?: string;
  mediaType: MediaKind;
  rating?: number;
  ratingDate?: string;
  watchlist: boolean;
}
function* records(csv: string) {
  let row: string[] = [],
    cell = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= csv.length; i++) {
    const c = csv[i] ?? '\n';
    if (quoted) {
      if (c !== '"') cell += c;
      else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(cell.trim());
      cell = '';
      closed = false;
      if (row.length > 256) throw Error('Too many columns in this export.');
      if (c !== ',') {
        if (row.some(Boolean)) yield row;
        row = [];
      }
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (closed && !/\s/.test(c)) throw Error('Check the quotation marks in this CSV.');
    else cell += c;
  }
  if (quoted) throw Error('This file ends inside a quoted field. Try exporting it again.');
}
export function parseFiles(files: { name: string; csv: string }[]) {
  const merged = new Map<string, ImportRow>();
  let skipped = 0,
    count = 0,
    conflicts = 0;
  for (const { name, csv } of files) {
    const rows = records(csv.replace(/^\uFEFF/, '')),
      header: string[] = (rows.next().value || []).map((s: string) => s.toLowerCase());
    const imdb = header.includes('const') && header.includes('title');
    const letter = header.includes('name') && header.includes('letterboxd uri');
    const ratings = imdb
      ? header.includes('your rating') && !header.includes('created')
      : header.includes('rating');
    if (
      !(imdb || letter) ||
      (letter &&
        ((!ratings && !/^watchlist( \(\d+\))?\.csv$/i.test(name)) ||
          header.includes('review') ||
          header.includes('watched date')))
    )
      throw Error('Choose a ratings or watchlist CSV from Letterboxd or IMDb.');
    for (const row of rows) {
      if (++count > 30000) throw Error('Choose up to 30,000 rows at a time.');
      const get = (s: string) => row[header.indexOf(s)] || '';
      const type = get('title type').toLowerCase().replace(/\s/g, ''),
        series = ['tvseries', 'tvminiseries', 'tvmini-series'].includes(type);
      const title = get(imdb ? 'title' : 'name'),
        imdbId = imdb ? get('const') : undefined;
      const year = get('year') ? Number(get('year')) : undefined;
      const rating = ratings ? Number(get(imdb ? 'your rating' : 'rating')) * (imdb ? 1 : 2) : undefined;
      if (
        row.length !== header.length ||
        !title ||
        title.length > 500 ||
        (imdb &&
          (!/^tt\d{5,12}$/.test(imdbId) ||
            (!series &&
              !['', 'movie', 'short', 'tvshort', 'tvmovie', 'video', 'documentary'].includes(type)))) ||
        (year !== undefined && (!Number.isInteger(year) || year < 1870 || year > 2200)) ||
        (ratings && (!Number.isInteger(rating) || rating < 1 || rating > 10))
      ) {
        skipped++;
        continue;
      }
      const date = get(imdb ? 'date rated' : 'date');
      const ratingDate =
        ratings &&
        /^\d{4}-\d\d-\d\d$/.test(date) &&
        Date.parse(date) <= Date.now() &&
        new Date(date).toISOString().startsWith(date)
          ? date
          : undefined;
      const key = imdbId || get('letterboxd uri').replace(/\/$/, '') || title.toLowerCase() + '-' + year;
      const previous = merged.get(key);
      if (previous?.rating && rating && previous.rating !== rating) conflicts++;
      merged.set(key, {
        title,
        imdbId,
        year,
        mediaType: series ? 'show' : 'movie',
        watchlist: !ratings || !!previous?.watchlist,
        rating: previous?.rating ?? rating,
        ratingDate: previous?.rating ? previous.ratingDate : ratingDate,
      });
    }
  }
  if (!merged.size)
    throw Error('No supported titles found. Choose ratings or watchlist exports with films or TV series.');
  return { rows: Array.from(merged.values()), skipped, conflicts };
}

// Read only the two account CSV entries. Nothing is extracted to disk.
async function archive(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const word = (offset: number) => view.getUint16(offset, true),
    uint = (offset: number) => view.getUint32(offset, true);
  let end = data.length - 22;
  const invalid = () => Error('Couldn’t read this ZIP. Choose ratings.csv and watchlist.csv separately.');
  while (end >= 0 && end >= data.length - 65557 && uint(end) !== 0x06054b50) end--;
  if (end < 0 || uint(end) !== 0x06054b50 || word(end + 10) > 5000) throw invalid();
  let pos = uint(end + 16),
    total = 0;
  const files: { name: string; csv: string }[] = [];
  for (let i = 0; i < word(end + 10); i++) {
    if (uint(pos) !== 0x02014b50) throw invalid();
    const size = uint(pos + 24),
      compressed = uint(pos + 20),
      method = word(pos + 10),
      local = uint(pos + 42);
    total += size;
    if (total > limit) throw Error('This export expands to over 20 MB. Choose the two CSV files separately.');
    const path = decode(data.subarray(pos + 46, pos + 46 + word(pos + 28)))
      .replaceAll('\\', '/')
      .toLowerCase()
      .split('/');
    const name = path.pop();
    const crc = uint(pos + 16),
      encrypted = word(pos + 8) & 1,
      symlink = (word(pos + 40) & 0xf000) === 0xa000;
    pos += 46 + word(pos + 28) + word(pos + 30) + word(pos + 32);
    if (
      !['ratings.csv', 'watchlist.csv'].includes(name) ||
      path.some((p) => ['..', 'lists', '__macosx'].includes(p)) ||
      symlink
    )
      continue;
    if (
      encrypted ||
      ![0, 8].includes(method) ||
      uint(local) !== 0x04034b50 ||
      files.some((f) => f.name === name)
    )
      throw invalid();
    const start = local + 30 + word(local + 26) + word(local + 28);
    if (start + compressed > end) throw invalid();
    const input = data.slice(start, start + compressed);
    let bytes: Uint8Array = input;
    if (method === 8) {
      const reader = new Blob([input])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader();
      bytes = new Uint8Array(size);
      let written = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        if (part.value.length + written > size) {
          await reader.cancel();
          throw invalid();
        }
        bytes.set(part.value, written);
        written += part.value.length;
      }
      if (written !== size) throw invalid();
    }
    let check = -1;
    for (const b of bytes) {
      check ^= b;
      for (let j = 0; j < 8; j++) check = (check >>> 1) ^ (check & 1 ? 0xedb88320 : 0);
    }
    if (size !== bytes.length || ~check >>> 0 !== crc) throw invalid();
    files.push({ name, csv: decode(bytes) });
  }
  if (!files.length) throw invalid();
  return { files, total };
}
export async function readExports(files: File[]) {
  if (files.length > 20 || files.reduce((sum, f) => sum + f.size, 0) > limit)
    throw Error('Choose up to 20 files totalling 20 MB or less.');
  const values: { name: string; csv: string }[] = [];
  let total = 0;
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) {
      const result = await archive(bytes);
      total += result.total;
      values.push(...result.files);
    } else if (/\.csv$/i.test(f.name)) {
      total += bytes.length;
      values.push({ name: f.name, csv: decode(bytes) });
    } else throw Error('Choose CSV files or a Letterboxd ZIP.');
    if (total > limit) throw Error('Choose exports totalling 20 MB or less when expanded.');
  }
  return parseFiles(values);
}
