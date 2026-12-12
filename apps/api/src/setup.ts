import type { INestApplication } from "@nestjs/common";
import { toNodeHandler } from "better-auth/node";
import express, { type NextFunction, type Request, type Response } from "express";
import { AUTH, AUTH_BASE_PATH, type Auth } from "./auth/auth.js";

/** Cesty, které obsluhuje naše API, ne Better Auth. */
const OWN_AUTH_ROUTES = new Set(["/register"]);

/**
 * Společné nastavení pro server i testy. Aplikace se musí vytvořit s `bodyParser: false`,
 * protože Better Auth čte tělo požadavku sám.
 */
export function configureApp(app: INestApplication) {
  const auth = app.get<Auth>(AUTH);
  const authHandler = toNodeHandler(auth);
  app.use(AUTH_BASE_PATH, (req: Request, res: Response, next: NextFunction) => {
    if (OWN_AUTH_ROUTES.has(req.path)) return next();
    // Registrace jde jen přes /v1/auth/register, kde se kontroluje věk a souhlasy.
    if (req.path.startsWith("/sign-up")) return res.status(404).json({ code: "not_found" });
    return authHandler(req, res);
  });
  app.use(express.json({ limit: "100kb" }));
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  return app;
}
