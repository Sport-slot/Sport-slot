import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";
import { createProxyMiddleware } from "http-proxy-middleware";
import { routes } from "./routes.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { requireRole } from "./middleware/roles.js";
import { AppError, errorHandler, notFound } from "@sportslot/api-format";

// Nastavení __dirname pro ES Moduly
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Načtení OpenAPI specifikace
const openapiDocument = YAML.load(
  path.join(__dirname, "../../docs/openapi.yaml"),
);

const PUBLIC_ENDPOINTS = new Set([
  "POST /api/auth/googleCallback",
  "GET /api/venue/list",
  "GET /api/venue/get",
  "GET /api/venueImage/get",
  "GET /api/court/list",
  "GET /api/court/availability",
  "GET /api/priceRule/listByCourt",
  "GET /api/review/listByVenue",
]);

const MANAGER_ENDPOINTS = new Set([
  "POST /api/venue/create",
  "POST /api/venue/setActive",
  "POST /api/venue/update",
  "GET /api/venue/listMine",
  "POST /api/venueImage/upload",
  "POST /api/court/create",
  "POST /api/court/update",
  "POST /api/court/delete",
  "POST /api/priceRule/create",
  "GET /api/reservation/listByVenue",
]);

const LOCAL_DEV_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];

export function allowedOriginsFrom(frontendOrigin) {
  const configured = (frontendOrigin ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set([...configured, ...LOCAL_DEV_ORIGINS]);
}

export function createApp(
  serviceUrls,
  {
    jwtSecret = process.env.JWT_SECRET,
    gatewaySecret = process.env.GATEWAY_SECRET,
    frontendOrigin = process.env.FRONTEND_ORIGIN,
  } = {},
) {
  const app = express();
  app.disable("x-powered-by");

  const authenticate = jwtSecret ? createAuthMiddleware(jwtSecret) : null;
  const allowedOrigins = allowedOriginsFrom(frontendOrigin);

  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });

  // CORS for the frontend
  app.use((req, res, next) => {
    const origin = req.get("origin");
    const originAllowed = Boolean(origin) && allowedOrigins.has(origin);

    if (origin) {
      res.vary("Origin");
    }

    if (originAllowed) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PATCH, DELETE, OPTIONS",
      );
      res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    }

    if (req.method === "OPTIONS" && req.path.startsWith("/api/")) {
      if (!originAllowed) {
        return next(new AppError("notAuthorized", "Nemáte oprávnění.", 403));
      }

      return res.status(204).end();
    }

    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "gateway" });
  });

  // Swagger UI (musí být před 404 handlerem)
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapiDocument));

  // Authentication and authorization
  app.use((req, res, next) => {
    const path = req.path;
    const endpoint = `${req.method} ${path}`;

    const isServiceRoute = routes.some(
      ({ prefix }) => path === prefix || path.startsWith(`${prefix}/`),
    );

    if (!isServiceRoute) {
      return next();
    }

    delete req.headers["x-user-id"];
    delete req.headers["x-user-roles"];
    delete req.headers["x-gateway-secret"];

    if (typeof gatewaySecret !== "string" || gatewaySecret.length < 32) {
      return next(
        new AppError(
          "gatewayUnavailable",
          "Ověření gateway není nakonfigurováno.",
          503,
        ),
      );
    }

    if (PUBLIC_ENDPOINTS.has(endpoint)) {
      if (authenticate && req.get("authorization")?.startsWith("Bearer ")) {
        return authenticate(req, res, (error) => {
          if (error) delete req.auth;
          next();
        });
      }

      return next();
    }

    if (!authenticate) {
      return next(
        new AppError(
          "authUnavailable",
          "Autentizace není nakonfigurována.",
          503,
        ),
      );
    }

    authenticate(req, res, (error) => {
      if (error) {
        return next(error);
      }

      if (MANAGER_ENDPOINTS.has(endpoint)) {
        return requireRole("MANAGER")(req, res, next);
      }

      return next();
    });
  });

  // Proxy verified requests to backend services
  for (const { prefix, service } of routes) {
    app.use(
      createProxyMiddleware({
        target: serviceUrls[service],
        pathFilter: (path) => path === prefix || path.startsWith(`${prefix}/`),
        pathRewrite: { "^/api": "" },
        changeOrigin: true,

        on: {
          proxyRes(proxyRes) {
            delete proxyRes.headers["x-powered-by"];
          },
          error(error, req, res) {
            console.error(`${service} service: ${error.code ?? error.message}`);
            if (typeof res.status !== "function" || res.headersSent) {
              res.destroy();
              return;
            }
            errorHandler(
              new AppError(
                "serviceUnavailable",
                "Služba je dočasně nedostupná. Zkuste to za chvíli znovu.",
                503,
              ),
              req,
              res,
            );
          },
          proxyReq(proxyReq, req) {
            // Remove any untrusted identity headers
            proxyReq.removeHeader("x-user-id");
            proxyReq.removeHeader("x-user-roles");
            proxyReq.removeHeader("x-gateway-secret");

            // Identify the trusted gateway to backend services
            proxyReq.setHeader("x-gateway-secret", gatewaySecret);

            // Forward identity only after successful JWT verification
            if (req.auth) {
              proxyReq.setHeader("x-user-id", req.auth.userId);
              proxyReq.setHeader("x-user-roles", req.auth.roles.join(","));
            }
          },
        },
      }),
    );
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
