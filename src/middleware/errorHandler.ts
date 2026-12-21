
import { Request, Response, NextFunction } from "express";

export function errorHandler(
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error("GTN API Error:", error.message);

  const errorType =
    "type" in error && typeof error.type === "string" ? error.type : undefined;
  const status =
    errorType === "entity.parse.failed" ? 400 :
    errorType === "entity.too.large" ? 413 :
    500;
  const message =
    status === 400 ? "Invalid JSON request body." :
    status === 413 ? "Request body is too large." :
    "An internal server error occurred.";

  res.status(status).json({
    success: false,
    message
  });
}
