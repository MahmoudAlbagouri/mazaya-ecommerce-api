import { SelectQueryBuilder } from 'typeorm';

/**
 * Arabic-aware search, shared by the search term (`normalizeSearchText`) and
 * the SQL side (`normalizedSql`) so both compare text the same way:
 * - lower case, Arabic-Indic digits → 0-9
 * - أ إ آ ٱ → ا, ة → ه, ى → ي, ؤ → و, ئ → ي
 * - tashkeel and tatweel removed
 * - the article "ال" dropped from words (السرير → سرير), spaces collapsed
 */

/** Mapped one-to-one by `translate()`; the tail of FROM (tashkeel, tatweel) has no counterpart, so it is deleted. */
const TASHKEEL_AND_TATWEEL = String.fromCharCode(
  0x064b,
  0x064c,
  0x064d,
  0x064e,
  0x064f,
  0x0650,
  0x0651,
  0x0652,
  0x0670,
  0x0640,
);
const FROM = 'أإآٱةىؤئ٠١٢٣٤٥٦٧٨٩' + TASHKEEL_AND_TATWEEL;
const TO = 'ااااهيوي0123456789';

const CHAR_MAP = new Map([...FROM].map((char, i) => [char, TO[i] ?? '']));
const ARTICLE = /(^|\s)ال(\S{3,})/g;
const MAX_TOKENS = 6;

export const escapeLike = (term: string) =>
  term.replace(/[\\%_]/g, (c) => `\\${c}`);

export function normalizeSearchText(text: string): string {
  const mapped = [...text.toLowerCase()]
    .map((char) => CHAR_MAP.get(char) ?? char)
    .join('');
  return mapped.replace(ARTICLE, '$1$2').replace(/\s+/g, ' ').trim();
}

export interface ParsedSearch {
  /** The whole normalized term. */
  phrase: string;
  /** Distinct words; each one must match somewhere, in any order. */
  tokens: string[];
}

export function parseSearch(term: string | undefined): ParsedSearch | null {
  const phrase = normalizeSearchText(term ?? '');
  if (!phrase) return null;
  const words = [...new Set(phrase.split(' '))];
  // Single letters ("و") narrow nothing; keep them only when they are all there is.
  const meaningful = words.filter((word) => word.length > 1);
  return {
    phrase,
    tokens: (meaningful.length ? meaningful : words).slice(0, MAX_TOKENS),
  };
}

/** SQL twin of `normalizeSearchText` (needs `searchParams` on the query). */
export const normalizedSql = (expr: string) =>
  `btrim(regexp_replace(regexp_replace(translate(lower(${expr}), :searchFrom, :searchTo), '(^|\\s)ال(\\S{3,})', '\\1\\2', 'g'), '\\s+', ' ', 'g'))`;

/** True when the normalized `expr` contains every search word. */
export const matchesAllSql = (normalizedExpr: string) =>
  `${normalizedExpr} LIKE ALL (ARRAY[:...searchPatterns])`;

/**
 * Rank of one normalized name (lower is better): exact name, name starts with
 * the phrase, a word starts with it, contains it, contains every word, then
 * anything matched only elsewhere (description, SKU, brand, category).
 * Ties go to the earlier match, then to the shorter name.
 */
const rankSql = (n: string) =>
  `(CASE WHEN ${n} = :searchPhrase THEN 0 WHEN ${n} LIKE :searchPrefix THEN 1 ` +
  `WHEN ${n} LIKE :searchWordPrefix THEN 2 WHEN ${n} LIKE :searchContains THEN 3 ` +
  `WHEN ${matchesAllSql(n)} THEN 4 ELSE 5 END) * 1000000 ` +
  `+ LEAST(strpos(${n}, :searchPhrase), 999) * 1000 + LEAST(length(${n}), 999)`;

/** Ranks at or above this matched outside the names (see `rankSql`). */
export const OUTSIDE_NAME_RANK = 5_000_000;

/**
 * Best (lowest) rank among the names of correlated rows, e.g. every
 * translation of a product: `rows` adds the FROM/WHERE, `nameColumn` is the
 * quoted column holding the name.
 */
export function bestRankSql(
  qb: SelectQueryBuilder<any>,
  nameColumn: string,
  rows: (sub: SelectQueryBuilder<any>) => SelectQueryBuilder<any>,
): string {
  return qb
    .subQuery()
    .select(`MIN(${rankSql('ranked.n')})`)
    .from((sub) => rows(sub).select(normalizedSql(nameColumn), 'n'), 'ranked')
    .getQuery();
}

export function searchParams(search: ParsedSearch) {
  const phrase = escapeLike(search.phrase);
  return {
    searchFrom: FROM,
    searchTo: TO,
    searchPhrase: search.phrase,
    searchPrefix: `${phrase}%`,
    searchWordPrefix: `% ${phrase}%`,
    searchContains: `%${phrase}%`,
    searchPatterns: search.tokens.map((token) => `%${escapeLike(token)}%`),
  };
}
