# Validation

## Software checks

Run npm test for deterministic Node tests. The test suite covers exact matching (including exact candidates hidden behind lexical ties and stopword-only sentences), changed numbers, conservative negation handling, unsupported content, sentence boundaries, repeated-quote offsets including Unicode and mixed line endings, reusable retrieval, input bounds, model output validation, structured-output transport, and local HTTP boundaries.

Run npm run typecheck, npm run lint, and npm run build for the remaining release checks. Lint excludes the bundled component catalog and its mobile hook; application code is checked.

Model transport tests also verify refusal of HTTP redirects using two separate loopback test servers.

Numeric-conflict regressions cover opposite signs, changed mantissas and exponents, equivalent plus/minus notation, and hyphens in ranges and identifiers. Evidence quotes retain their original source offsets. These checks do not establish numeric equivalence or factual accuracy.

Exact-match regression cases distinguish questions from assertions, differently capitalized scientific terms, and punctuation-only passages while preserving original offsets and whitespace-tolerant matching.

Local HTTP regression checks also send malformed request targets directly to a loopback server and verify it remains healthy. JSON media type checks accept case-insensitive `application/json` with parameters, reject lookalike names, and never invoke the reviewer for rejected content types.

## What these checks do not establish

The fixtures are authored regression cases. They do not measure real-world accuracy, generalization, or hallucination-detection quality. No ALCE or RAGTruth benchmark has been run.

The model adapter is exercised with mock HTTP responses. A real Ollama inference run requires the user to install and serve a model. No real-model speed or quality claim is made.

Broad browser interaction testing and screenshot-based visual QA have not been performed. The preview route is checked for a successful HTTP response. Optional WebMCP contract validation is recorded separately when a supporting browser is available.

## Browser agent-tool contract

Verified in a supporting browser on 7 September 2026: review_evidence registered with the expected schema, a valid request updated the visible workspace and returned a supported claim with exact offsets, and an empty draft was rejected without changing the workspace. The sample workspace was restored afterward.
