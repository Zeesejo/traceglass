<div align="center">

# Traceglass

### Good claims leave a trail.

An open-source AI evidence workbench that connects every sentence to its source.

**[Try the live demo — no signup](https://traceglass-zeesejo.zeesejobs.chatgpt.site/)** · [Example review](examples/workweek-review.md) · [Quick start](#quick-start) · [How it works](docs/ARCHITECTURE.md) · [Research](docs/RESEARCH.md)

![MIT License](https://img.shields.io/badge/license-MIT-365334?style=flat-square)
![Local AI](https://img.shields.io/badge/AI-Ollama-365334?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-365334?style=flat-square)

</div>

---

**Your AI summary sounds convincing. Does the evidence actually say that?**

Traceglass turns a draft and a handful of source documents into an inspectable evidence review. Select a sentence, follow its source trail, and export the findings. It is built for researchers, writers, students, and anyone reviewing AI-generated text.

The included fictional workweek study makes the problem tangible:

| Draft claim                                               | Source passage                               | Baseline result             |
| --------------------------------------------------------- | -------------------------------------------- | --------------------------- |
| Burnout fell by **42%**                                   | Burnout fell by **24%**                      | Possible conflict           |
| The pilot included 240 participants across three offices. | The same sentence appears in the source.     | Supported                   |
| Every employee preferred the shorter week.                | No passage establishes this universal claim. | Needs review or no evidence |

**Source grounding is not fact-checking.** A supported statement can still come from an incorrect source. Traceglass shows evidence to help a human decide; it does not certify truth.

## What makes it useful

- **An evidence-first interface.** The source library, annotated draft, and passage inspector sit together.
- **A trace for every sentence.** Exact quotations include source IDs and character offsets.
- **An instant, private baseline.** No account, API key, model download, or upload needed.
- **Real local AI integration.** Ollama assesses paraphrases and semantic support using structured output.
- **Verified quotations.** Invented, missing, or inconsistent AI evidence downgrades a verdict to “Needs review.”
- **Portable review reports.** Export Markdown with claims, explanations, quotations, and provenance.
- **Editable inputs.** Paste text, import Markdown or plain text, and review up to eight sources.
- **Accessible foundations.** Keyboard-operable controls, labeled dialogs, status icons plus text, responsive layouts, and reduced-motion support.

## Try it in 30 seconds

1. [Open the demo](https://traceglass-zeesejo.zeesejobs.chatgpt.site/). No account or API key needed.
2. Select claim 02: the draft says burnout fell by **42%**, but its source says **24%**.
3. Click **Try the correction** to see the sentence become an exact source match.
4. Add your own text, inspect the evidence, and export a Markdown review.

The example is fictional. The browser demo uses rule-based checks; semantic AI review runs locally with Ollama.

## Quick start

Use **Node.js 24 LTS** and npm.

```bash
git clone https://github.com/Zeesejo/traceglass.git
cd traceglass
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The fictional example is ready immediately. Change “42%” to “24%,” run **Check evidence**, and inspect the new result.

The development command runs the browser baseline. For a built version with the local AI API:

```bash
npm run local
```

Open **http://127.0.0.1:4173**. This command builds the app and starts the local server.

## Add local AI

Install [Ollama](https://ollama.com), start it, and pull a locally running model:

```bash
ollama pull qwen3:4b
npm run local
```

Choose **Local AI → Run local AI review** in the app. The model is configurable; `.env.example` lists the settings. Copy it to `.env` to customize them.

```dotenv
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:4b
PORT=4173
```

The server accepts only loopback Ollama endpoints and rejects model names containing “cloud.” Use a model you have downloaded for local inference. The hosted static demo runs only the baseline; it cannot reach Ollama on your computer.

AI speed and quality depend on the model and hardware. The integration is tested with deterministic mock responses; no model-quality or latency benchmark is claimed.

## Two modes, explicit tradeoffs

|                    | Browser baseline                    | Local AI                                    |
| ------------------ | ----------------------------------- | ------------------------------------------- |
| Requires a model   | No                                  | Yes, through Ollama                         |
| Sentence handling  | Sentence segmentation               | Same sentences, model assessment            |
| Retrieval          | Lexical overlap, top three passages | Same bounded candidate passages             |
| Support criterion  | Normalized exact sentence match     | Model-assessed entailment                   |
| Changed numbers    | Heuristic flag                      | Model judgment                              |
| Quotations         | Copied from source                  | Validated against retrieved source text     |
| Input transmission | None                                | Local Node server → configured local Ollama |
| Verdict guarantee  | None                                | None                                        |

“Supported” in baseline mode means an exact match after case, whitespace, and terminal punctuation normalization. “No evidence” means retrieval found no candidate above its threshold; it does not prove that support is absent from the full document.

## Development

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

CI runs the tests, strict type checks, application lint, and production build on pushes and pull requests. Vendored Shadcn components are excluded from lint because the starter includes unrelated upstream lint violations; they remain covered by TypeScript and the application build.

The tests cover numerical changes, negation, unsupported claims, quote offsets, input limits, invalid model output, and HTTP boundaries. See [validation notes](docs/VALIDATION.md). These are software regression tests, not a hallucination-detection benchmark.

## Architecture

- `app/`: React workbench and design tokens.
- `lib/engine.ts`: input validation, segmentation, retrieval, baseline, and report export.
- `lib/ai.ts`: bounded prompts, Ollama transport, schema, and evidence validation.
- `server/local.ts`: loopback-only static server and review API.
- `tests/`: deterministic engine, model-contract, and API tests.
- `docs/`: research rationale, architecture, limitations, and contribution context.

Built with React, TypeScript, Vite, Base UI/Shadcn, and Lucide. The site exports static assets; the optional AI server uses Node's built-in HTTP API.

## Limitations

The current version handles English plain text and Markdown as text, not PDFs, OCR, tables, or live web search. Retrieval is lexical rather than semantic and can miss paraphrases. It checks sentences rather than decomposing compound statements into atomic claims. The baseline does not resolve negation or contradictions between sources. AI sees only retrieved candidates, can miss context, and can still make incorrect judgments even when its quotations are valid.

Inputs live in memory and are lost on refresh. Export your review before leaving. The app does not include authentication or multi-user hosting for its local AI endpoint; do not expose the local server to the public internet.

## Contribute

A useful contribution includes a concrete draft, source, observed verdict, and expected behavior. See [CONTRIBUTING.md](CONTRIBUTING.md). Promising next steps include semantic retrieval, atomic claim decomposition, conflicting-source analysis, and a reproducible public-dataset evaluation.

## Research & attribution

Inspired by [ALCE](https://aclanthology.org/2023.emnlp-main.398/) and [RAGTruth](https://aclanthology.org/2024.acl-long.585/). Neither paper endorses this project, and no results from those papers are presented as Traceglass performance. See the [research brief](docs/RESEARCH.md) for the project choice and design tradeoffs.

Created by [Zeeshan Modi](https://github.com/Zeesejo). [MIT licensed](LICENSE).
