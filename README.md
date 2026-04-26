# Sagewai TypeScript/JavaScript Client

Official TypeScript/JavaScript client for the [Sagewai](https://sagewai.ai) agent infrastructure platform.

Sagewai's official client libraries exist to make integration seamless for developers in every language. They provide typed interfaces, proper authentication (API key, JWT, OAuth), error handling, and streaming support -- so you can build on Sagewai without needing to work directly with HTTP endpoints.

## Install

```bash
npm install sagewai
# or
pnpm add sagewai
# or
yarn add sagewai
```

Requires Node.js 22+ (uses native fetch API).


## Quick Start

```typescript
import { SagewaiClient } from "sagewai";

const client = new SagewaiClient({
  baseUrl: "http://localhost:8100",
  apiKey: "sk-harness-...",
});

// Chat through the harness (auto-routes to optimal model)
const response = await client.chat({
  model: "gpt-4o",
  messages: [{ role: "user", content: "What is Sagewai?" }],
});
console.log(response.content);
```

## Streaming

```typescript
const stream = await client.chatStream({
  model: "claude-sonnet-4-5-20250929",
  messages: [{ role: "user", content: "Explain binary search" }],
});

for await (const chunk of stream) {
  process.stdout.write(chunk.delta);
}
```

## API

### Harness (LLM Proxy)

```typescript
// Chat completion (OpenAI or Anthropic format)
const response = await client.chat({ model, messages, maxTokens, temperature });

// Streaming
const stream = await client.chatStream({ model, messages });

// List available models
const models = await client.listModels();
```

### Registry (Agent Governance)

```typescript
// List all registered agents
const agents = await client.listAgents();

// Get agent detail
const agent = await client.getAgent("support-agent");

// Update agent configuration
await client.updateAgentConfig("support-agent", { model: "gpt-4o" });
```

### Observatory (Cost Tracking)

```typescript
// Spend summary
const spend = await client.getSpend({ orgId: "acme-corp" });

// Cost breakdown by model
const breakdown = await client.getSpendBreakdown({ orgId: "acme-corp" });

// Audit log
const events = await client.getAuditLog({ limit: 100 });

// List agent runs
const runs = await client.listRuns({ agentName: "support-agent" });

// Run detail
const run = await client.getRun("run-id-123");
```

### Gateway (Token Management)

```typescript
// Create access token for an agent
const token = await client.createToken({
  agentName: "support-agent",
  grantorId: "admin",
  scopes: ["chat"],
});

// List tokens
const tokens = await client.listTokens();

// Revoke token
await client.revokeToken(token.tokenId);
```

### Harness Admin

```typescript
// Policies
const policies = await client.listPolicies({ orgId: "acme-corp" });
await client.createPolicy({ name: "intern-cap", scope: { orgId: "acme-corp" } });

// API Keys
const key = await client.createKey({ name: "alice", userId: "alice", orgId: "acme-corp" });

// Configuration
const config = await client.getHarnessConfig();
await client.updateHarnessConfig({ enabled: true });

// Test classification
const result = await client.testClassify({
  messages: [{ role: "user", content: "fix typo in README" }],
});
console.log(result.tier); // "SIMPLE"
```

## Authentication

Three authentication methods are supported:

```typescript
// API Key (simplest — for development and scripts)
const client = new SagewaiClient({
  baseUrl: "http://localhost:8100",
  apiKey: "sk-harness-...",
});

// JWT (for service-to-service and authenticated users)
const client = new SagewaiClient({
  baseUrl: "http://localhost:8100",
  auth: { type: "jwt", token: "eyJhbGciOi..." },
});

// OAuth (with automatic token refresh)
const client = new SagewaiClient({
  baseUrl: "http://localhost:8100",
  auth: {
    type: "oauth",
    accessToken: "ya29...",
    refreshToken: "1//0...",
    refreshUrl: "https://auth.sagewai.ai/token",
  },
});
```

## Error Handling

```typescript
import { SagewaiError, SagewaiAuthError } from "sagewai";

try {
  await client.chat({ model: "gpt-4o", messages });
} catch (error) {
  if (error instanceof SagewaiAuthError) {
    console.error("Authentication failed:", error.message);
  } else if (error instanceof SagewaiError) {
    console.error("API error:", error.status, error.message);
  }
}
```

## TypeScript

Full type definitions are included. All request/response types are exported:

```typescript
import type {
  ChatRequest,
  ChatResponse,
  AgentSummary,
  SpendSummary,
  PolicyRule,
} from "sagewai";
```


## Architecture & security model

This client is a **thin wrapper** over the Sagewai REST API. It does
not execute workflows itself — it submits enqueue requests to a
Sagewai control plane and queries run status. The server's worker
fleet does the actual work.

### Two credential tiers

Sagewai separates credentials into two tiers:

- **Tier-1 (orchestration)** — the LLM key the Sagewai Agent uses
  for planning and dispatch. Lives on the worker process. Operators
  manage it with their existing infrastructure. **Clients never see
  Tier-1 keys.**
- **Tier-2 (user-task)** — per-customer credentials (Anthropic API
  keys, GitHub tokens, AWS keys, customer database URLs) that CLI
  agents and tools use inside the sandbox. **Clients never see
  Tier-2 plaintext either** — clients only reference Sealed Identity
  profiles by name (`security_profile_ref`).

Your client code holds the Sagewai server's API key (which
authenticates it to the control plane) and a list of Sealed Identity
profile names. It never holds the credentials those profiles contain.

For the full architecture model — five execution modes (0 / 1 / 2 /
3 / 3b), the trust boundary, audit and revocation primitives — see:

- <https://docs.sagewai.ai/docs/architecture> — user-facing
- <https://github.com/sagewai/platform/tree/main/docs/architecture> — canonical contract

### Enqueue API surface

A workflow run is enqueued with:

- `input_data` — the workflow input
- `execution_mode` — Mode 0 (Bare) / 1 (Sandboxed) / 2 (Identity) /
  3 (Full + CLI agent) / 3b (Full + JIT callback, planned)
- `security_profile_ref` (optional) — name of the Sealed Identity
  profile to inject into the sandbox at start
- `artifact_destination` (optional, Mode 3+) — where CLI agent
  output goes (GitHub repo, S3 bucket, mounted folder)

This client may not yet expose all of these fields. See the
[client-libraries tracking issue](https://github.com/sagewai/platform/issues/166)
for rollout status across all 17 wrapper repos.

## Pillar Examples

### SDK Pillar -- Create and chat with an agent

```typescript
import { SagewaiClient } from "sagewai";

const client = new SagewaiClient({ baseUrl: "http://localhost:8100", apiKey: "sk-..." });

// Create a chat completion through the harness
const response = await client.chat({
  model: "gpt-4o",
  messages: [
    { role: "system", content: "You are a legal contract analyst." },
    { role: "user", content: "Summarize the key risks in this NDA." },
  ],
});
console.log(response.content);
console.log(`Tokens used: ${response.usage.total_tokens}`);
```

### Harness Pillar -- Cost governance for your dev team

```typescript
// Check team spend
const spend = await client.getSpend("acme-corp");
console.log(`Monthly spend: $${spend.monthly_usd}`);

// See which models are costing the most
const breakdown = await client.getSpendBreakdown("acme-corp");
console.log("Cost by model:", breakdown);
```

### Registry Pillar -- Discover and use registered agents

```typescript
const agents = await client.listAgents();
for (const agent of agents) {
  console.log(`${agent.name} (${agent.model}) -- ${agent.capabilities.join(", ")}`);
}

const detail = await client.getAgent("support-agent");
console.log(`Total runs: ${detail.total_runs}, Tools: ${detail.tools.join(", ")}`);
```

### Observatory Pillar -- Track every LLM interaction

```typescript
// The harness automatically logs all interactions.
// Query the audit trail:
const health = await client.health();
console.log(`Server status: ${health.status}, Backends: ${health.backends.join(", ")}`);
```

## Documentation

- [Sagewai Docs](https://docs.sagewai.ai)
- [OpenAPI Spec](https://github.com/sagewai/sagewai/blob/main/openapi/sagewai.yaml)
- [GitHub](https://github.com/sagewai/sagewai)

## License

AGPL-3.0. See [LICENSE](https://github.com/sagewai/sagewai/blob/main/LICENSE).

Built by [Ali Arda Diri](https://sagecurator.com)(https://sagewai.ai).
