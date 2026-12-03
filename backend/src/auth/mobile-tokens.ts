import { createHash, randomBytes, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

const issuer = "baseauth-api";
const audience = "baseauth-mobile";
const accessTokenLifetime = "10m";
export const accessTokenLifetimeSeconds = 600;
export const refreshTokenLifetimeMs = 30 * 24 * 60 * 60 * 1000;

export interface MobileAccessClaims {
  userId: number;
  sessionId: string;
}

function getSigningKey(): Uint8Array {
  const secret = process.env.MOBILE_ACCESS_TOKEN_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("Mobile access token signing is not configured");
  }
  return new TextEncoder().encode(secret);
}

export function createOpaqueRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export async function createAccessToken(
  userId: number,
  sessionId: string
): Promise<string> {
  return new SignJWT({ sid: sessionId, tokenUse: "access" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(String(userId))
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(accessTokenLifetime)
    .sign(getSigningKey());
}

export async function verifyAccessToken(
  token: string
): Promise<MobileAccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSigningKey(), {
      algorithms: ["HS256"],
      issuer,
      audience,
    });
    const userId =
      typeof payload.sub === "string" && /^[1-9]\d{0,9}$/.test(payload.sub)
        ? Number(payload.sub)
        : NaN;
    if (
      !Number.isSafeInteger(userId) ||
      userId > 2_147_483_647 ||
      payload.tokenUse !== "access" ||
      typeof payload.sid !== "string"
    ) {
      return null;
    }
    return { userId, sessionId: payload.sid };
  } catch {
    return null;
  }
}
