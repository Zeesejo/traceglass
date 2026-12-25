# Architecture

## Data flow

Draft + sources → validate bounds → split into sentences → retrieve candidate passages → baseline or local model judgment → validate provenance → inspect and export.

## Baseline

The engine segments English sentences using Intl.Segmenter, then tokenizes Unicode letters and numbers. It removes a small English stopword list and computes unique query-token overlap against each source sentence. Nonempty normalized exact matches rank ahead of lexical matches (even when all tokens are stopwords); other candidates need at least 0.25 overlap. The three highest-ranked candidates are retained.

Exact sentence equality after collapsing whitespace produces “Supported.” Exact matching preserves capitalization and punctuation; otherwise a question could be treated as an assertion, or differently capitalized scientific symbols could be conflated. Punctuation-only passages are excluded from exact matching. Case-insensitive lexical retrieval still supplies related passages for manual review. With at least 0.6 overlap, a claim number absent from a candidate containing numbers produces “Possible conflict.” This is only a heuristic: differences may refer to distinct metrics or periods. Remaining matches require review. No match produces “No evidence.”

Ties within the same rank preserve source order. A review builds a temporary index of original passage offsets, normalized text and unique token sets once and reuses it across claims in both baseline and AI modes. The index is not persisted; there is no vector database.

## AI path

The same retrieved candidates are passed to Ollama with a JSON Schema. The model labels each original sentence and supplies short reasoning plus verbatim quotes. Input text is explicitly treated as untrusted data in the system prompt. The model has no tools, credentials, or file access through this application.

The output validator enforces claim identity, completeness, allowed verdicts, evidence limits, and quote provenance within the retrieved candidates for that claim. Invalid provenance downgrades the claim. Original draft text is never taken from model output.

Correct quotes do not prove entailment. Prompt injection and semantic mistakes remain possible; human inspection remains essential.

## Markdown export

The export formats only report-generated headings, verdicts and annotations as Markdown. Claims, source titles, evidence quotations and model-provided text are escaped for literal display in CommonMark/GFM renderers; generated line breaks preserve multiline content. The escaping is an export-only transformation: evidence strings and their UTF-16 start/end offsets still refer to the unchanged original source. Renderers that apply additional linkification or strip inline HTML can display the exported text differently.

## Bounds

- Draft: 12,000 characters and at most 60 sentences.
- Sources: 1–8, at most 30,000 characters each and 100,000 total.
- Candidate passages: top 3 per sentence; AI omits passages longer than 3,500 characters.
- AI prompt data: at most 60,000 serialized characters. Larger inputs fail explicitly.
- Local HTTP request: at most 500 KB; one active review at a time.
- Model request timeout: 150 seconds; browser timeout: 180 seconds.
- Ollama context request: 32,768 tokens, model output: up to 8,000 tokens. Character caps are approximate safeguards; tokenization varies.

## Privacy and deployment

The baseline runs entirely in browser memory. It uses no analytics, remote fonts, cookies, or persistence. The static host still sees ordinary page requests.

The optional Node server binds to 127.0.0.1, checks Host and Origin, accepts only JSON review requests, and serves files only from the exported static directory. It does not accept endpoint URLs from browser requests. Ollama configuration comes from local environment variables and must use a loopback HTTP URL. HTTP redirects are not followed, even to another local endpoint; configure the direct Ollama address. No model credentials are needed.

The static export is deployable independently of the local server. The hosted demo intentionally lacks the local AI endpoint.

## Optional WebMCP

On supporting browsers, the page registers review_evidence to validate and review an entire supplied workspace using the same baseline engine. This replaces the visible inputs, reports the result, and unregisters on unmount. Ordinary controls work without this experimental capability.
