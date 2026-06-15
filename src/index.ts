/**
 * Sagewai TypeScript/JavaScript Client
 *
 * Official thin API client for the Sagewai agent infrastructure platform.
 * Calls the Sagewai REST/WebSocket API — does NOT embed the full SDK.
 *
 * @license AGPL-3.0
 * @see https://docs.sagewai.ai
 * @see https://docs.sagewai.ai/docs/api-reference/rest-api
 */

export type AuthMethod =
  | { type: "api-key"; key: string }
  | { type: "jwt"; token: string }
  | { type: "oauth"; accessToken: string; refreshToken?: string; refreshUrl?: string };

export interface SagewaiClientOptions {
  baseUrl: string;
  /** API key string (shorthand for { type: "api-key", key: "..." }) */
  apiKey?: string;
  /** Full auth configuration — API key, JWT, or OAuth */
  auth?: AuthMethod;
  timeout?: number;
}

// ── Types (match API snake_case for zero-mapping deserialization) ──

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  max_tokens?: number;
  temperature?: number;
}

export interface ChatResponse {
  id: string;
  model: string;
  content: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export interface AgentSummary {
  name: string;
  model: string;
  capabilities: string[];
  strategy: string;
}

export interface AgentDetail extends AgentSummary {
  system_prompt: string;
  max_iterations: number;
  tools: string[];
  total_runs: number;
  tags: string[];
}

export interface SpendSummary {
  daily_usd: number;
  monthly_usd: number;
  total_usd: number;
  total_requests: number;
  total_tokens: number;
}

export interface TokenInfo {
  token_id: string;
  agent_name: string;
  status: string;
  scopes: string[];
  created_at: string;
  expires_at: string | null;
}

export interface CreateTokenResponse {
  token: string;
  token_id: string;
  agent_name: string;
}

// ── Workflow runs (Sagewai 1.0 architecture) ────────────────

/** Per-run execution mode (Mode 0/1/2/3/3b).
 *  See https://docs.sagewai.ai/docs/architecture/execution-modes */
export type ExecutionMode = "bare" | "sandboxed" | "identity" | "full" | "full_jit";

/** Where Mode 3+ CLI outputs are uploaded. */
export interface ArtifactDestination {
  type: "github" | "s3" | "local" | "none";
  target?: string;
  extra?: Record<string, unknown>;
}

/** Body of POST /api/v1/workflows/enqueue. The workflow_name is supplied
 *  separately to enqueueRun() and merged into the request body. */
export interface EnqueueRequest {
  input_data?: unknown;
  execution_mode: ExecutionMode;
  security_profile_ref?: string;
  security_overrides?: Record<string, string>;
  artifact_destination?: ArtifactDestination;
}

export interface EnqueueResponse {
  run_id: string;
  status: string;
}

/** Run-status payload. effective_env_keys / effective_secret_keys are
 *  NAMES only — plaintext values never cross the control plane
 *  (see https://docs.sagewai.ai/docs/architecture/security-tiers). */
export interface WorkflowRun {
  workflow_name: string;
  run_id: string;
  status: string;
  input_data?: unknown;
  output_data?: unknown;
  started_at?: string;
  completed_at?: string;
  project_id?: string;
  execution_mode: ExecutionMode;
  security_profile_ref?: string;
  effective_env_keys?: string[];
  effective_secret_keys?: string[];
  artifact_destination?: ArtifactDestination;
}

export class SagewaiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "SagewaiError";
  }
}

export class SagewaiClient {
  private baseUrl: string;
  private auth: AuthMethod;
  private timeout: number;

  constructor(options: SagewaiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.timeout = options.timeout ?? 30_000;

    if (options.auth) {
      this.auth = options.auth;
    } else if (options.apiKey) {
      this.auth = { type: "api-key", key: options.apiKey };
    } else {
      throw new Error("Either apiKey or auth must be provided");
    }
  }

  // ── Harness (LLM Proxy) ───────────────────────────────────

  /** Send a chat completion through the Sagewai harness. */
  async chat(request: ChatRequest): Promise<ChatResponse> {
    const data = await this.post<{
      id: string;
      model: string;
      choices: { message: ChatMessage }[];
      usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    }>("/v1/chat/completions", request);
    return {
      id: data.id,
      model: data.model,
      content: data.choices?.[0]?.message?.content ?? "",
      usage: data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  }

  /** List available models from the harness. */
  async listModels(): Promise<string[]> {
    const data = await this.get<{ data: { id: string }[] }>("/v1/models");
    return (data.data ?? []).map((m) => m.id);
  }

  // ── Registry (Agent Governance) ───────────────────────────

  /** List all registered agents. */
  async listAgents(): Promise<AgentSummary[]> {
    return this.get<AgentSummary[]>("/admin/agents");
  }

  /** Get full detail for a specific agent. */
  async getAgent(name: string): Promise<AgentDetail> {
    return this.get<AgentDetail>(`/admin/agents/${encodeURIComponent(name)}`);
  }

  // ── Observatory (Cost Tracking) ───────────────────────────

  /** Get spend summary for an organization. */
  async getSpend(orgId?: string): Promise<SpendSummary> {
    const params = orgId ? `?org_id=${encodeURIComponent(orgId)}` : "";
    return this.get<SpendSummary>(`/api/v1/harness/spend${params}`);
  }

  /** Get cost breakdown by model. */
  async getSpendBreakdown(orgId?: string): Promise<Record<string, unknown>> {
    const params = orgId ? `?org_id=${encodeURIComponent(orgId)}` : "";
    return this.get<Record<string, unknown>>(`/api/v1/harness/spend/breakdown${params}`);
  }

  // ── Gateway (Token Management) ────────────────────────────

  /** Create an access token for an agent. */
  async createToken(agentName: string, grantorId: string): Promise<CreateTokenResponse> {
    return this.post<CreateTokenResponse>("/gateway/tokens", {
      agent_name: agentName,
      grantor_id: grantorId,
    });
  }

  /** List access tokens. */
  async listTokens(agentName?: string): Promise<TokenInfo[]> {
    const params = agentName ? `?agent_name=${encodeURIComponent(agentName)}` : "";
    return this.get<TokenInfo[]>(`/gateway/tokens${params}`);
  }

  /** Revoke an access token. */
  async revokeToken(tokenId: string): Promise<void> {
    await this.post(`/gateway/tokens/${encodeURIComponent(tokenId)}/revoke`, {});
  }

  // ── Workflow runs ─────────────────────────────────────────

  /** Submit a new run for a registered workflow via the canonical
   *  POST /api/v1/workflows/enqueue endpoint. The workflowName is merged into
   *  the request body (it is NOT a path segment). Returns 202 on success. */
  async enqueueRun(workflowName: string, req: EnqueueRequest): Promise<EnqueueResponse> {
    return this.post<EnqueueResponse>("/api/v1/workflows/enqueue", {
      workflow_name: workflowName,
      ...req,
    });
  }

  /** Get the current state of a workflow run.
   *  Effective env/secret keys are NAMES only — never plaintext. */
  async getWorkflowRun(runId: string): Promise<WorkflowRun> {
    return this.get<WorkflowRun>(`/workflows/runs/${encodeURIComponent(runId)}`);
  }

  // ── Health ────────────────────────────────────────────────

  /** Check if the Sagewai server is healthy. */
  async health(): Promise<{ status: string; sdk_version: string }> {
    return this.get<{ status: string; sdk_version: string }>("/api/v1/health/summary");
  }

  // ── HTTP helpers ──────────────────────────────────────────

  private async get<T>(path: string): Promise<T> {
    const response = await this.request("GET", path);
    return response.json() as Promise<T>;
  }

  private async post<T = unknown>(path: string, body: unknown): Promise<T> {
    const response = await this.request("POST", path, body);
    return response.json() as Promise<T>;
  }

  private async request(method: string, path: string, body?: unknown): Promise<Response> {
    const headers: Record<string, string> = { ...this.authHeaders() };
    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(this.timeout),
    };

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    const response = await fetch(`${this.baseUrl}${path}`, init);

    if (response.status === 401 && this.auth.type === "oauth" && this.auth.refreshToken) {
      // Attempt token refresh on 401
      await this.refreshAccessToken();
      headers.Authorization = `Bearer ${(this.auth as { accessToken: string }).accessToken}`;
      const retry = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
      if (!retry.ok) throw new SagewaiError(retry.status, await retry.text());
      return retry;
    }

    if (!response.ok) {
      throw new SagewaiError(response.status, await response.text());
    }
    return response;
  }

  private async refreshAccessToken(): Promise<void> {
    if (this.auth.type !== "oauth" || !this.auth.refreshToken || !this.auth.refreshUrl) return;
    const resp = await fetch(this.auth.refreshUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: this.auth.refreshToken }),
    });
    if (!resp.ok) throw new SagewaiError(resp.status, "Token refresh failed");
    const data = await resp.json();
    this.auth = { ...this.auth, accessToken: data.access_token };
  }

  private authHeaders(): Record<string, string> {
    switch (this.auth.type) {
      case "api-key":
        return { "X-API-Key": this.auth.key };
      case "jwt":
        return { Authorization: `Bearer ${this.auth.token}` };
      case "oauth":
        return { Authorization: `Bearer ${this.auth.accessToken}` };
    }
  }
}

export default SagewaiClient;
