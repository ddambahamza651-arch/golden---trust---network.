import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { errorHandler } from "./middleware/errorHandler";
import authRouter from "./routes/auth.routes";
import healthRouter from "./routes/health.routes";

const app = express();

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
    piSandbox: process.env.PI_SANDBOX === "true"
  });
});

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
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

export default app;
