
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { database } from "../config/database";

interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
}

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
};

export async function registerUser(input: RegisterInput) {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();

  if (!fullName || !email || !input.password) {
    throw new Error("All registration fields are required");
  }

  if (input.password.length < 12) {
    throw new Error("Password must be at least 12 characters");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const result = await database.query(
    `INSERT INTO users (full_name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, full_name, email, role, account_status`,
    [fullName, email, passwordHash]
  );

  return result.rows[0];
}

export async function authenticateUser(
  email: string,
  password: string
) {
  const result = await database.query(
    `SELECT id, full_name, email, password_hash,
            role, account_status
     FROM users
     WHERE email = $1`,
    [email.trim().toLowerCase()]
  );

  const user = result.rows[0];

  if (!user) {
    throw new Error("Invalid email or password");
  }

  const passwordValid = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordValid) {
    throw new Error("Invalid email or password");
  }

  if (user.account_status !== "active") {
    throw new Error("Account is not active");
  }

  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: "24h" }
  );

  return {
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role
    },
    token
  };
}
