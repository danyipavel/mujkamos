import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, dbUrl } from "./app.js";

describe.skipIf(!dbUrl)("health", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.app.close());

  it("GET /v1/health vrací ok", async () => {
    const res = await request(t.server).get("/v1/health").expect(200);
    expect(res.body.status).toBe("ok");
  });
});
