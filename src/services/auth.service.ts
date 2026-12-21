
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { database } from "../config/database";

interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
}

export class AuthenticationError extends Error {}

export class PiPlatformUnavailableError extends Error {}

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
};

const getJwtExpirySeconds = (): number => {
  const configuredExpiry = process.env.JWT_EXPIRES_IN ?? "24h";
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(configuredExpiry);

  if (!match) {
    throw new Error("JWT_EXPIRES_IN must be a positive duration such as 24h");
  }

  const unitSeconds: Record<string, number> = {
    s: 1,
    m: 60,
    h: 60 * 60,
    d: 24 * 60 * 60
  };
  const seconds = Number(match[1]) * unitSeconds[match[2]];

  if (!Number.isSafeInteger(seconds)) {
    throw new Error("JWT_EXPIRES_IN is too large");
  }

  return seconds;
};

const createToken = (
  user: { id: string; role: string },
  provider: "pi" | "email"
): string =>
  jwt.sign(
    {
      sub: user.id,
      role: user.role,
      provider
    },
    getJwtSecret(),
    { expiresIn: getJwtExpirySeconds() }
  );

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

export async function authenticatePiUser(accessToken: string) {
  let response: Response;

  try {
    const apiUrl = new URL(process.env.PI_API_URL ?? "https://api.minepi.com");
    if (process.env.NODE_ENV === "production" && apiUrl.protocol !== "https:") {
      throw new PiPlatformUnavailableError("Pi Platform API must use HTTPS");
    }

    response = await fetch(new URL("/v2/me", apiUrl), {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: "error",
      signal: AbortSignal.timeout(10_000)
    });
  } catch (error) {
    if (error instanceof PiPlatformUnavailableError) {
      throw error;
    }
    throw new PiPlatformUnavailableError("Unable to reach the Pi Platform API");
  }

  if (response.status === 401 || response.status === 403) {
    throw new AuthenticationError("Invalid Pi access token");
  }
  if (!response.ok) {
    throw new PiPlatformUnavailableError("The Pi Platform API could not verify the user");
  }

  let piUser: unknown;
  try {
    piUser = await response.json();
  } catch {
    throw new PiPlatformUnavailableError("The Pi Platform API returned an invalid response");
  }

  if (
    typeof piUser !== "object" ||
    piUser === null ||
    !("uid" in piUser) ||
    typeof piUser.uid !== "string" ||
    !piUser.uid.trim() ||
    ("username" in piUser &&
      piUser.username !== undefined &&
      typeof piUser.username !== "string")
  ) {
    throw new PiPlatformUnavailableError("The Pi Platform API returned an invalid user");
  }

  const username =
    "username" in piUser && typeof piUser.username === "string"
      ? piUser.username.trim().slice(0, 150)
      : "";
  const displayName = username || "Pi user";

  const result = await database.query(
    `INSERT INTO users (
       full_name, email, password_hash, pi_uid, pi_username,
       account_status, email_verified
     )
     VALUES ($1, NULL, NULL, $2, $3, 'active', FALSE)
     ON CONFLICT (pi_uid) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           pi_username = EXCLUDED.pi_username,
           updated_at = NOW()
     RETURNING id, full_name, email, pi_uid, pi_username, role`,
    [displayName, piUser.uid, username || null]
  );
  const user = result.rows[0];

  return {
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      piUid: user.pi_uid,
      piUsername: user.pi_username,
      role: user.role
    },
    token: createToken(user, "pi")
  };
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

  if (!user || typeof user.password_hash !== "string") {
    throw new AuthenticationError("Invalid email or password");
  }

  const passwordValid = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordValid) {
    throw new AuthenticationError("Invalid email or password");
  }

  if (user.account_status !== "active") {
    throw new AuthenticationError("Account is not active");
  }

  const token = createToken(user, "email");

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
