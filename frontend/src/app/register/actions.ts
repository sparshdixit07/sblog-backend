"use server";

interface RegistrationResult {
  ok: boolean;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<RegistrationResult> {
  const backendUrl = process.env.EXPRESS_API_URL;
  if (!backendUrl) {
    console.error("EXPRESS_API_URL is not configured");
    return { ok: false, message: "Registration is temporarily unavailable." };
  }

  let response: Response;
  try {
    response = await fetch(`${backendUrl.replace(/\/+$/, "")}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch {
    console.error("Registration API could not be reached");
    return { ok: false, message: "Registration is temporarily unavailable." };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    console.error("Registration API returned an invalid response");
    return { ok: false, message: "Registration is temporarily unavailable." };
  }

  if (response.ok) {
    return { ok: true, message: "Account created successfully. Please sign in." };
  }
  if (response.status === 409) {
    return { ok: false, message: "An account with this email already exists." };
  }
  if (response.status === 400 && isRecord(payload) && typeof payload.message === "string") {
    return { ok: false, message: payload.message };
  }

  console.error("Registration API returned an unexpected error");
  return { ok: false, message: "Registration is temporarily unavailable." };
}
