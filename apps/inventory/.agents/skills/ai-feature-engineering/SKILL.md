---
name: ai-feature-engineering
description: Architect secure, useful AI features with server-side model access, structured outputs, tool permissions, evaluations, and cost controls.
---

# AI feature engineering skill

Use before adding any LLM, agent, embedding, retrieval, or model-provider integration.

## Architecture

- Keep all model calls and provider credentials server-side. Never use VITE_ variables for secrets.
- Prefer Vercel AI Gateway for centralized provider routing, observability, model selection, and cost controls when the app's server runtime is established.
- Use the current Vercel AI SDK APIs and read current official documentation before implementation; do not rely on remembered SDK signatures.
- Define typed input/output schemas and validate at runtime. Treat model output as untrusted until validated.
- Use deterministic application logic for permissions, policy, calculations, and final writes. The model may recommend; it must not grant itself authority.
- Give tools the minimum possible scope. Separate read tools from write tools and require explicit confirmation for consequential writes.
- Bound prompts, context size, tool loops, output tokens, retries, and request duration. Add per-user rate limits and spend budgets.
- Avoid sending personal or sensitive content to external providers unless the user explicitly authorizes it and the data flow is documented.
- Log operational metadata, latency, model, token/cost estimates, outcome, and trace IDs; avoid logging secrets or raw sensitive prompts.

## Product behavior

- Tell users when content is AI-generated or uncertain.
- Show sources or evidence for factual claims where possible.
- Provide graceful fallback, retry, cancellation, and a non-AI path for critical tasks.
- Make AI actions previewable. Require confirmation before writes, sending, deletion, or external side effects.
- Do not fabricate confidence scores or imply certainty where the model is probabilistic.

## Evaluation

- Create a small representative eval set before launch, including normal, ambiguous, adversarial, malformed, and refusal cases.
- Measure task success, factuality, schema validity, tool correctness, latency, and cost.
- Add regression cases for every discovered failure. Do not ship solely because a demo looks convincing.

## Current project boundary

This repository is presently a React/Vite client using Supabase RPCs. Do not add browser-side model calls. Before AI features, establish a server-side endpoint/runtime and threat model. Preserve the private-schema and account-allowlist boundaries; never use AI to bypass them.
