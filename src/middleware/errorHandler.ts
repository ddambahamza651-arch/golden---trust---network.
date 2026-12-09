
import { Request, Response, NextFunction } from "express";

export function errorHandler(
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error("GTN API Error:", error.message);

  res.status(500).json({
    success: false,
    message: "An internal server error occurred."
  });
}
