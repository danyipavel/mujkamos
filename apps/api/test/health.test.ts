import "reflect-metadata";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { AppModule } from "../src/app.module.js";

let app: INestApplication;

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  app.setGlobalPrefix("v1");
  await app.init();
});
afterAll(() => app.close());

it("GET /v1/health vrací ok", async () => {
  const res = await request(app.getHttpServer()).get("/v1/health").expect(200);
  expect(res.body.status).toBe("ok");
});
