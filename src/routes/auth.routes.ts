
import { NextFunction, Request, Response, Router } from "express";
import { database } from "../config/database";
import { authenticateToken } from "../middleware/auth.middleware";
import {
  AuthenticationError,
  authenticatePiUser,
  authenticateUser,
  PiPlatformUnavailableError,
  registerUser
} from "../services/auth.service";

const router = Router();

const hasErrorCode = (error: unknown, code: string): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === code;

router.post("/pi", async (req: Request, res: Response, next: NextFunction) => {
  const { accessToken } = req.body ?? {};

  if (
    typeof accessToken !== "string" ||
    accessToken.length < 1 ||
    accessToken.length > 8192
  ) {
    return res.status(400).json({
      success: false,
      message: "A valid Pi access token is required"
    });
  }

  try {
    const result = await authenticatePiUser(accessToken);

    return res.status(200).json({
      success: true,
      message: "Pi authentication successful",
      ...result
    });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return res.status(401).json({
        success: false,
        message: "Pi authentication failed. Please sign in again."
      });
    }
    if (error instanceof PiPlatformUnavailableError) {
      return res.status(502).json({
        success: false,
        message: "Pi authentication is temporarily unavailable"
      });
    }

    return next(error);
  }
});

router.post("/register", async (req: Request, res: Response, next: NextFunction) => {
  const { fullName, email, password } = req.body ?? {};

  if (
    typeof fullName !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !fullName.trim() ||
    fullName.trim().length > 150 ||
    email.trim().length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    password.length < 12
  ) {
    return res.status(400).json({
      success: false,
      message: "Provide a valid name, email, and password of at least 12 characters"
    });
  }

  try {
    const user = await registerUser({ fullName, email, password });

    return res.status(201).json({
      success: true,
      message: "Account created. An administrator must activate it before email sign-in.",
      user
    });
  } catch (error) {
    if (hasErrorCode(error, "23505")) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    return next(error);
  }
});

router.post("/login", async (req: Request, res: Response, next: NextFunction) => {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required"
    });
  }

  try {
    const result = await authenticateUser(email, password);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      ...result
    });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return res.status(401).json({
        success: false,
        message: "Login failed. Check your credentials or account status."
      });
    }

    return next(error);
  }
});

router.get("/me", authenticateToken, async (_req, res: Response, next: NextFunction) => {
  try {
    const result = await database.query(
      `SELECT id, full_name, email, pi_uid, pi_username, role,
              account_status, email_verified, created_at
       FROM users
       WHERE id = $1`,
      [res.locals.user.sub]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User account not found"
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0]
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
