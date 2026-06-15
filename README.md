# Sagewai TypeScript/JavaScript Client

Official TypeScript/JavaScript client for the [Sagewai](https://sagewai.ai) agent infrastructure platform.

This is a **thin RPC wrapper**. It does not execute work — it submits enqueue requests to a Sagewai control plane and queries run status. The worker fleet is the only executor; the wrapper never holds Tier-2 secrets.

> Architecture: see [runtime topology](https://docs.sagewai.ai/docs/architecture/runtime-topology), [security tiers](https://docs.sagewai.ai/docs/architecture/security-tiers), [execution modes](https://docs.sagewai.ai/docs/architecture/execution-modes), [execution backends](https://docs.sagewai.ai/docs/architecture/sandbox-backends). Those docs are the contract.

## Security model

Sagewai has two credential tiers (see [security-tiers.md](https://docs.sagewai.ai/docs/architecture/security-tiers)). The wrapper sees **neither** in plaintext:

- **Tier 1** — orchestration keys, in worker process env. The wrapper never references these.
- **Tier 2** — user-task keys (Claude Code, GitHub tokens, AWS), in the sandbox's environment variables only. The wrapper only references Sealed *profile refs* (e.g. `acme-prod`).

`WorkflowRun.effective_env_keys` and `effective_secret_keys` are **names only** — never values.

## Execution modes

Per [execution-modes.md](https://docs.sagewai.ai/docs/architecture/execution-modes):

- `bare` — Mode 0 — pure orchestration on the worker, no sandbox.
- `sandboxed` — Mode 1 — untrusted code, no customer creds.
- `identity` — Mode 2 — sandbox + Sealed identity (DB / API / S3 with customer creds).
- `full` — Mode 3 — CLI agent (Claude Code, Codex) + artifact destination.
- `full_jit` — Mode 3b — Mode 3 + JIT credential callbacks.

The wrapper exposes all five via the `ExecutionMode` string union.

## Install

```bash
npm install sagewai
# or
pnpm add sagewai
```

Requires Node.js 22+ (uses native fetch API).

## Quick Start (Mode 0 — planning)

```typescript
import { SagewaiClient } from "sagewai";

const client = new SagewaiClient({
  baseUrl: "http://localhost:8000",
  apiKey: "sk-...",
});

const resp = await client.enqueueRun("summarise-brief", {
  input_data: { brief: "Quarterly OKR draft for engineering" },
  execution_mode: "bare",
});
console.log(`enqueued run ${resp.run_id} (${resp.status})`);
```

## Mode 3 example — CLI agent (Claude Code building a portfolio site)

```typescript
const resp = await client.enqueueRun("build-portfolio-site", {
  input_data: { brief: "minimalist Next.js portfolio" },
  execution_mode: "full",
  security_profile_ref: "customer-acme",
  artifact_destination: { type: "github", target: "acme/portfolio" },
});
console.log(`enqueued Mode 3 run ${resp.run_id}`);
```

## Polling for completion

```typescript
const run = await client.getWorkflowRun(resp.run_id);
console.log(`status: ${run.status} | secret keys (names only): ${run.effective_secret_keys}`);
```

## Legacy harness API

Chat / agent registry / spend / token methods still exist on the client unchanged. The reference below documents them, but a few signatures and types in the legacy sections may have drifted from the actual `index.ts` surface and will be reconciled in a follow-up. The Pillar Examples further down reflect the current API.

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
  baseUrl: "http://localhost:8000",
  apiKey: "sk-harness-...",
});

// JWT (for service-to-service and authenticated users)
const client = new SagewaiClient({
  baseUrl: "http://localhost:8000",
  auth: { type: "jwt", token: "eyJhbGciOi..." },
});

// OAuth (with automatic token refresh)
const client = new SagewaiClient({
  baseUrl: "http://localhost:8000",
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


## Pillar Examples

### SDK Pillar -- Create and chat with an agent

```typescript
import { SagewaiClient } from "sagewai";

const client = new SagewaiClient({ baseUrl: "http://localhost:8000", apiKey: "sk-..." });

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
- [REST API reference](https://docs.sagewai.ai/docs/api-reference/rest-api)
- [Sagewai docs](https://docs.sagewai.ai)

## Disclaimer

This software is provided **"AS IS", without warranty of any kind**, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose, and noninfringement. In no event shall Sagecurator or any contributor be liable for any claim, damages, or other liability, whether in an action of contract, tort, or otherwise, arising from, out of, or in connection with the software or the use or other dealings in the software. You use it entirely at your own risk. See [LICENSE](LICENSE) (AGPL-3.0, sections 15 and 16) for the full warranty disclaimer and limitation of liability.

## License

AGPL-3.0. See [LICENSE](LICENSE).

Built by [Sagecurator](https://sagewai.ai).
