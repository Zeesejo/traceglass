export type Verdict = 'supported' | 'conflict' | 'missing' | 'review';
export type Source = { id: string; title: string; text: string };
export type Evidence = {
  sourceId: string;
  quote: string;
  start: number;
  end: number;
};
export type Claim = {
  id: string;
  text: string;
  verdict: Verdict;
  reason: string;
  evidence: Evidence[];
};
export type Review = {
  mode: 'baseline' | 'ai';
  claims: Claim[];
  createdAt: string;
  model?: string;
};
export type ReviewInput = { draft: string; sources: Source[] };
export const LIMITS = {
  draft: 12000,
  source: 30000,
  sources: 8,
  total: 100000,
  claims: 60,
};
export const verdictLabels: Record<Verdict, string> = {
  supported: 'Supported',
  conflict: 'Possible conflict',
  missing: 'No evidence',
  review: 'Needs review',
};

export function validateInput(value: unknown): ReviewInput {
  if (!value || typeof value !== 'object')
    throw new Error('Provide a draft and source documents.');
  const { draft, sources } = value as ReviewInput;
  if (typeof draft !== 'string' || !draft.trim() || draft.length > LIMITS.draft)
    throw new Error('The draft must contain 1–12,000 characters.');
  if (
    !Array.isArray(sources) ||
    !sources.length ||
    sources.length > LIMITS.sources
  )
    throw new Error('Add between 1 and 8 source documents.');
  const ids = new Set<string>();
  for (const s of sources) {
    if (
      !s ||
      typeof s.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(s.id) ||
      ids.has(s.id)
    )
      throw new Error(
        'Source IDs must be unique and use letters, numbers, underscores or hyphens.',
      );
    if (
      typeof s.title !== 'string' ||
      !s.title.trim() ||
      s.title.length > 160 ||
      typeof s.text !== 'string' ||
      !s.text.trim() ||
      s.text.length > LIMITS.source
    )
      throw new Error(
        'Each source needs a title and 1–30,000 characters of text.',
      );
    ids.add(s.id);
  }
  if (sources.reduce((n, s) => n + s.text.length, 0) > LIMITS.total)
    throw new Error('Sources exceed the 100,000-character limit.');
  if (sentences(draft).length > LIMITS.claims)
    throw new Error('Please review at most 60 sentences at once.');
  return { draft, sources };
}

export function sentences(text: string): string[] {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  return text
    .split(/\n+/)
    .flatMap((p) => [...segmenter.segment(p)].map((s) => s.segment.trim()))
    .filter(Boolean);
}

const stop = new Set(
  'a an the and or in on at to for of is are was were be been it its that this with by as from has have had will can'.split(
    ' ',
  ),
);
function tokens(text: string) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        (t) => !stop.has(t),
      ),
    ),
  ];
}
function numbers(text: string): string[] {
  return text.match(/\b\d+(?:[.,]\d+)*(?:%|\b)/g) ?? [];
}
function overlap(a: string[], b: ReadonlySet<string>) {
  return a.filter((t) => b.has(t)).length / Math.max(1, a.length);
}
function normalize(text: string) {
  // Only ignore layout whitespace. Case and punctuation can change meaning
  // (e.g. Co vs CO or a question vs a declarative statement).
  const normalized = text.replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(normalized) ? normalized : '';
}

/** Index a snapshot of source passages once for a multi-claim review. */
export function createRetriever(sources: Source[]) {
  const passages = sources.flatMap((source) => {
    let cursor = 0;
    return sentences(source.text).map((quote) => {
      const start = source.text.indexOf(quote, cursor);
      cursor = start + quote.length;
      return {
        evidence: { sourceId: source.id, quote, start, end: cursor },
        normalized: normalize(quote),
        terms: new Set(tokens(quote)),
      };
    });
  });
  return (claim: string, limit = 3): Evidence[] => {
    const query = tokens(claim);
    const normalized = normalize(claim);
    return passages
      .map((passage) => ({
        evidence: passage.evidence,
        exact: normalized !== '' && passage.normalized === normalized,
        score: overlap(query, passage.terms),
      }))
      .filter((e) => e.exact || e.score >= 0.25)
      .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score)
      .slice(0, limit)
      .map(({ evidence }) => ({ ...evidence }));
  };
}

export function retrieve(
  claim: string,
  sources: Source[],
  limit = 3,
): Evidence[] {
  return createRetriever(sources)(claim, limit);
}

export function baselineReview(value: unknown): Review {
  const { draft, sources } = validateInput(value);
  const findEvidence = createRetriever(sources);
  const claims = sentences(draft).map((text, i): Claim => {
    const evidence = findEvidence(text);
    const normalized = normalize(text);
    const exact = normalized
      ? evidence.find((e) => normalize(e.quote) === normalized)
      : undefined;
    if (exact)
      return {
        id: 'c' + (i + 1),
        text,
        verdict: 'supported',
        reason:
          'This sentence matches a source passage. Exact matching checks attribution, not whether the source itself is true.',
        evidence: [exact],
      };
    const best = evidence[0];
    if (!best)
      return {
        id: 'c' + (i + 1),
        text,
        verdict: 'missing',
        reason:
          'No passage met the lexical retrieval threshold. Evidence may be absent or expressed using different words.',
        evidence: [],
      };
    const nums = numbers(text);
    const mismatch =
      overlap(tokens(text), new Set(tokens(best.quote))) >= 0.6 &&
      nums.length > 0 &&
      numbers(best.quote).length > 0 &&
      nums.some((n) => !numbers(best.quote).includes(n));
    return {
      id: 'c' + (i + 1),
      text,
      verdict: mismatch ? 'conflict' : 'review',
      reason: mismatch
        ? 'A related passage contains different numbers. Check that the figures refer to the same quantity, time period and population.'
        : 'Related language was found, but word overlap cannot establish support. Review the passage or run local AI.',
      evidence,
    };
  });
  return { mode: 'baseline', claims, createdAt: new Date().toISOString() };
}

/** Escape supplied text without modifying the underlying claim or evidence. */
function markdownLiteral(value: string): string {
  return value
    .split(/\r\n|\r|\n/)
    .map((line) =>
      line
        // Escape inline and block syntax, including GFM URI/email autolinks.
        .replace(/[\\`*_[\]{}()<>#+=!~|&:@-]/g, '\\$&')
        .replace(/(^[ \t]*\d{1,9})\./, '$1\\.')
        .replace(/www\./gi, (match) => match.slice(0, -1) + '\\.')
        // Leading indentation must not introduce code blocks. Escaping edge
        // whitespace also keeps a multiline title inside its generated bold span.
        .replace(/^[ \t]+|[ \t]+$/g, (space) =>
          [...space].map((c) => (c === ' ' ? '&#32;' : '&#9;')).join(''),
        ),
    )
    .join('<br>');
}

export function reportMarkdown(review: Review, sources: Source[]): string {
  return [
    '# Traceglass evidence review',
    '',
    'Generated: ' + markdownLiteral(review.createdAt),
    'Mode: ' +
      (review.mode === 'ai'
        ? 'AI · ' + markdownLiteral(review.model ?? 'Unknown model')
        : 'Rule-based baseline'),
    '',
    '> This is a source-grounding review, not a fact-check. All verdicts require human judgment.',
    '',
    ...review.claims.flatMap((c, i) => [
      '## ' + (i + 1) + '. ' + verdictLabels[c.verdict],
      '',
      markdownLiteral(c.text),
      '',
      markdownLiteral(c.reason),
      '',
      ...c.evidence.flatMap((e) => [
        '**' +
          markdownLiteral(
            sources.find((s) => s.id === e.sourceId)?.title ?? e.sourceId,
          ) +
          '** · characters ' +
          e.start +
          '–' +
          e.end,
        '',
        '> ' + markdownLiteral(e.quote),
        '',
      ]),
    ]),
  ].join('\n');
}
