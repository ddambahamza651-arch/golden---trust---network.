import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { errorHandler } from "./middleware/errorHandler";

const app = express();
const demoModeSetting = process.env.DEMO_MODE;
const demoMode = demoModeSetting === "true";

function validateRuntimeConfig(): void {
  if (
    demoModeSetting !== undefined &&
    demoModeSetting !== "true" &&
    demoModeSetting !== "false"
  ) {
    throw new Error("DEMO_MODE must be set to true or false");
  }

  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  if (demoMode) {
    return;
  }

  const missingSettings = ["DATABASE_URL", "JWT_SECRET", "NODE_ENV", "PI_SANDBOX"]
    .filter((name) => !process.env[name]?.trim());

  if (missingSettings.length > 0) {
    throw new Error(`Missing required runtime settings: ${missingSettings.join(", ")}`);
  }

  if (!["development", "production", "test"].includes(process.env.NODE_ENV ?? "")) {
    throw new Error("NODE_ENV must be development, test, or production");
  }

  if (Buffer.byteLength(process.env.JWT_SECRET ?? "", "utf8") < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes");
  }

  if (process.env.PI_SANDBOX !== "true" && process.env.PI_SANDBOX !== "false") {
    throw new Error("PI_SANDBOX must be set to true or false");
  }

  let piApiUrl: URL;
  try {
    piApiUrl = new URL(process.env.PI_API_URL ?? "https://api.minepi.com");
  } catch {
    throw new Error("PI_API_URL must be a valid absolute URL");
  }

  if (process.env.NODE_ENV === "production" && piApiUrl.protocol !== "https:") {
    throw new Error("PI_API_URL must use HTTPS in production");
  }
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      connectSrc: ["'self'", "https://api.minepi.com"],
      scriptSrc: ["'self'", "https://sdk.minepi.com"]
    }
  }
}));
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/public-config", (_req, res) => {
  res.json({
    demoMode,
    piSandbox: !demoMode && process.env.PI_SANDBOX === "true"
  });
});

async function start(): Promise<void> {
  validateRuntimeConfig();

  if (demoMode) {
    app.get("/api/health", (_req, res) => {
      res.json({
        success: true,
        service: "Golden Trust Network API",
        version: "0.2.0",
        status: "demo"
      });
    });
    app.use("/api/auth", (_req, res) => {
      res.status(503).json({
        success: false,
        message: "Authentication is disabled in demo mode."
      });
    });
  } else {
    const [{ default: authRouter }, { default: healthRouter }] = await Promise.all([
      import("./routes/auth.routes"),
      import("./routes/health.routes")
    ]);
    app.use("/api/health", healthRouter);
    app.use("/api/auth", authRouter);
  }

  app.use(express.static(path.resolve(__dirname, "../public")));

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: "Route not found"
    });
  });

  app.use(errorHandler);

  const port = Number(process.env.PORT ?? 5000);

  app.listen(port, "0.0.0.0", () => {
    console.log(`GTN Backend running on port ${port}`);
  });
}

start().catch((error: unknown) => {
  console.error("GTN server failed to start:", error);
  process.exitCode = 1;
});

export default app;
