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
