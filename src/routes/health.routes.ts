import { Router } from "express";
import { database } from "../config/database";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    await database.query("SELECT 1");

    return res.status(200).json({
      success: true,
      service: "Golden Trust Network API",
      version: "0.2.0",
      status: "operational",
      message: "Trust • Connect • Prosper"
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
