
import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "Golden Trust Network API",
    version: "0.2.0",
    status: "operational",
    message: "Trust • Connect • Prosper"
  });
});

export default router;
