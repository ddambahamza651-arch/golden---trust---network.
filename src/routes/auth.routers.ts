
import { Router, Request, Response } from "express";
import {
  registerUser,
  authenticateUser
} from "../services/auth.service";

const router = Router();

// User registration
router.post("/register", async (req: Request, res: Response) => {
  try {
    const user = await registerUser({
      fullName: req.body.fullName,
      email: req.body.email,
      password: req.body.password
    });

    return res.status(201).json({
      success: true,
      message: "Registration submitted successfully",
      user
    });
  } catch (error: any) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message || "Registration failed"
    });
  }
});

// User login
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const result = await authenticateUser(email, password);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      ...result
    });
  } catch {
    return res.status(401).json({
      success: false,
      message: "Login failed. Check your credentials or account status."
    });
  }
});

export default router;
