import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { errorHandler } from "./middleware/errorHandler";

const app = express();
const demoMode = process.env.DEMO_MODE === "true";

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
