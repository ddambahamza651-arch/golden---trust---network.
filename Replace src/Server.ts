
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";

import { errorHandler } from "./middleware/errorHandler";
import healthRouter from "./routes/health.routes";
import authRouter from "./routes/auth.routes";

dotenv.config();

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// GTN API routes
app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);

// Centralized error handling
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`GTN Backend running on port ${PORT}`);
});

export default app;
