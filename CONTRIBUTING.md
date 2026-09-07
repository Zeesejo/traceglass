# Contributing

Thanks for helping make AI evidence easier to inspect.

1. Install Node 24 and run npm ci.
2. Create a branch for a focused change.
3. Add a regression case when changing retrieval, model validation, or HTTP behavior.
4. Run npm test, npm run typecheck, npm run lint, and npm run build.
5. Open a pull request explaining the problem, resulting behavior, and validation.

Prefer small, inspectable functions. Keep the browser baseline separate from model calls. Never introduce a confidence score without a defensible calibration method. Keep quotations tied to original source offsets. Avoid adding analytics or sending source content to external services by default.

For incorrect verdict reports, supply a minimal, non-sensitive draft and source excerpt. Include the selected mode and model name if applicable.

## Good first contributions

- Expand multilingual sentence-segmentation regression cases.
- Add an opt-in semantic retriever behind the existing evidence interface.
- Preserve paragraph context without losing original quote offsets.
- Evaluate accessibility with keyboard and screen-reader testing.
- Build a reproducible public-dataset evaluation with transparent limitations.
