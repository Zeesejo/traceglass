import {
  baselineReview,
  validateInput,
  type Review,
  type ReviewInput,
} from './engine.ts';

type Registry = {
  registerTool: (
    tool: {
      name: string;
      title: string;
      description: string;
      inputSchema: object;
      annotations: object;
      execute: (input: unknown) => unknown;
    },
    options: { signal: AbortSignal },
  ) => void | Promise<void>;
};
export function registerReviewTool(
  apply: (input: ReviewInput, result: Review) => void,
) {
  const context = (document as Document & { modelContext?: Registry })
    .modelContext;
  if (!context?.registerTool) return;
  const lifecycle = new AbortController();
  try {
    void Promise.resolve(
      context.registerTool(
        {
          name: 'review_evidence',
          title: 'Review draft against sources',
          description:
            'Replace the visible workspace with the supplied draft and sources and complete a private rule-based evidence review. Returns sentence verdicts and exact source quotations. Replaces unsaved workspace input.',
          inputSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['draft', 'sources'],
            properties: {
              draft: { type: 'string', maxLength: 12000 },
              sources: {
                type: 'array',
                minItems: 1,
                maxItems: 8,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['id', 'title', 'text'],
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    text: { type: 'string', maxLength: 30000 },
                  },
                },
              },
            },
          },
          annotations: { readOnlyHint: false, untrustedContentHint: true },
          execute(value) {
            const input = validateInput(value);
            const result = baselineReview(input);
            apply(input, result);
            return { mode: result.mode, claims: result.claims };
          },
        },
        { signal: lifecycle.signal },
      ),
    ).catch(() => {
      /* Optional browser capability; ordinary UI remains available. */
    });
  } catch {
    /* Older browsers may expose an incompatible registry. */
  }
  return () => lifecycle.abort();
}
