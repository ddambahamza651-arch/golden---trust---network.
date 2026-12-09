
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { errorHandler } from "./middleware/errorHandler";

dotenv.config();

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

app.get("/", (_req, res) => {
  res.json({
    name: "Golden Trust Network",
    version: "0.2.0",
    status: "Backend operational",
    message: "Trust • Connect • Prosper"
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "GTN Backend",
    status: "healthy"
  });
});

// Centralized error handling
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`GTN Backend running on port ${PORT}`);
});
