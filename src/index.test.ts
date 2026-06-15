import { describe, it, expect, beforeEach, vi } from "vitest";
import { SagewaiClient, type EnqueueRequest } from "./index";

describe("SagewaiClient enqueueRun", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("posts {workflow_name, ...req} to /api/v1/workflows/enqueue", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ run_id: "abc123", status: "pending" }), {
        status: 202, headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new SagewaiClient({ baseUrl: "http://localhost:8000", apiKey: "test" });
    const req: EnqueueRequest = {
      input_data: { brief: "..." },
      execution_mode: "full",
      security_profile_ref: "customer-acme",
      artifact_destination: { type: "github", target: "acme/site" },
    };
    const resp = await client.enqueueRun("build-site", req);

    expect(resp.run_id).toBe("abc123");
    expect(resp.status).toBe("pending");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/v1/workflows/enqueue");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ workflow_name: "build-site", ...req });
  });

  it("getWorkflowRun fetches /workflows/runs/{id}", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        workflow_name: "build-site",
        run_id: "abc123",
        status: "completed",
        execution_mode: "full",
        effective_secret_keys: ["ANTHROPIC_API_KEY"],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new SagewaiClient({ baseUrl: "http://localhost:8000", apiKey: "test" });
    const run = await client.getWorkflowRun("abc123");

    expect(run.status).toBe("completed");
    expect(run.effective_secret_keys).toEqual(["ANTHROPIC_API_KEY"]);
  });
});
