import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

vi.mock("./routes/health", () => ({
  health: new Hono().get("/", () => {
    throw new Error("boom");
  }),
}));

const { app } = await import("./app");

describe("unhandled errors", () => {
  it("logs the stack and keeps it out of the response", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await app.request("/api/health");
    const body = await res.text();
    expect(res.status).toBe(500);
    expect(body).not.toContain("boom");
    expect(body).not.toContain("onError.test");
    expect(String(log.mock.calls[0]?.[0])).toContain("Error: boom\\n    at ");
    log.mockRestore();
  });
});
