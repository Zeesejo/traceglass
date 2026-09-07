# Why Traceglass?

Research date: 6 September 2026.

## The problem

AI-generated text often appears well supported because it is fluent or contains citations. A useful review tool needs to distinguish the presence of a citation from evidence that actually supports a claim.

[ALCE — Enabling Large Language Models to Generate Text with Citations](https://aclanthology.org/2023.emnlp-main.398/) studies citation generation and evaluation. It motivates inspecting attribution and support separately from answer fluency.

[RAGTruth](https://aclanthology.org/2024.acl-long.585/) provides a corpus for analyzing hallucinations in retrieval-augmented generation. Its existence motivates concrete, inspectable error cases rather than treating retrieval as a guarantee of faithfulness.

These are research motivations, not validations of Traceglass.

## Project candidates

| Candidate                 | Practical value                   | Showcase opportunity          | Main constraint                                          |
| ------------------------- | --------------------------------- | ----------------------------- | -------------------------------------------------------- |
| Another document chat app | Convenient question answering     | Familiar interaction          | Crowded category; needs careful grounding                |
| Autonomous research agent | Multi-step research               | Impressive tool use           | Search cost, reliability, and long-running orchestration |
| Evidence review workbench | Review material before publishing | Visible claim-to-source links | Must communicate uncertainty clearly                     |

The selected direction is an evidence workbench because it gives visitors a useful action in seconds and makes the technical design visible through the product. This is a product judgment, not a measured market-demand finding.

## Related open-source work

[DeepEval](https://github.com/confident-ai/deepeval) provides developer-oriented LLM evaluation tooling. [Its faithfulness documentation](https://deepeval.com/docs/metrics-faithfulness) distinguishes grounding in retrieved context from broader factual correctness.

[The RAGTruth repository](https://github.com/ParticleMedia/RAGTruth) contains the research corpus and related code.

Traceglass complements this space with a small, visual manual-review workflow. It does not claim to invent hallucination detection or outperform existing tools.

## Implementation decisions

1. **Preserve provenance.** Evidence is stored as exact source text with character offsets.
2. **Use a conservative baseline.** Lexical overlap retrieves candidates. Exact matches alone receive baseline support. This avoids presenting a simplistic overlap score as semantic certainty.
3. **Make AI optional.** [Ollama structured outputs](https://ollama.com/blog/structured-outputs) and the [chat API](https://docs.ollama.com/api/chat) support schema-constrained responses from locally served models.
4. **Validate after generation.** JSON shape does not establish factual support. The application additionally checks quotation provenance and downgrades invalid evidence.
5. **Keep retrieval limitations visible.** [Anthropic's contextual retrieval discussion](https://www.anthropic.com/engineering/contextual-retrieval) explains why passages can lose context. Traceglass starts with transparent lexical retrieval; it does not implement or claim the gains of contextual retrieval.

## Deliberate exclusions

No fabricated accuracy scores, model-confidence percentages, autonomous web crawling, paid API requirement, or “truth certified” badges. No claim to reproduce ALCE or RAGTruth experiments.

## Future evaluation

Add a pinned, licensed dataset subset with explicit train/evaluation separation, an annotation protocol, recorded model and prompt versions, per-class precision/recall, and comparisons against the baseline. Report both retrieval failures and judgment failures. This is future work.
