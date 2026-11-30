import globalErrorHandler from "@app/middlewares/globalErrorHandler";
import notFoundHandler from "@app/middlewares/notFoundHandler";
import { signToken } from "@shared/auth/tokens";
import cookieParser from "cookie-parser";
import express, { type Express, type Router } from "express";

/** A Cookie header carrying a valid access token, for tests that call protected routes. */
export const authCookie = () => `access_token=${signToken("access", "00000000-0000-7000-8000-000000000000")}`;

/** A small app serving one module's router behind the real parsers and error handler, so routes can run on fakes. */
export const moduleApp = (path: string, router: Router): Express => {
  const app = express();
  app.use(cookieParser());
  app.use(express.json({ limit: "100kb" }));
  app.use(`/api/v1${path}`, router);
  app.use(notFoundHandler);
  app.use(globalErrorHandler);
  return app;
};
