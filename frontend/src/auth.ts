import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";

type UserRole = "writer" | "admin";

class RoleMismatchError extends CredentialsSignin {
  code = "role_mismatch";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },

  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        requestedRole: { label: "Login as", type: "text" },
      },

      async authorize(credentials) {
        if (
          typeof credentials.email !== "string" ||
          typeof credentials.password !== "string" ||
          (credentials.requestedRole !== "writer" &&
            credentials.requestedRole !== "admin") ||
          !credentials.email.trim() ||
          !credentials.password
        ) {
          return null;
        }

        const backendUrl = process.env.EXPRESS_API_URL;
        if (!backendUrl) {
          throw new Error("EXPRESS_API_URL must be configured");
        }

        const response = await fetch(`${backendUrl.replace(/\/+$/, "")}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
            requestedRole: credentials.requestedRole,
          }),
          cache: "no-store",
        });

        if (response.status === 403) {
          throw new RoleMismatchError();
        }
        if (response.status === 400 || response.status === 401) {
          return null;
        }
        if (!response.ok) {
          throw new Error("Authentication service is unavailable");
        }

        const payload: unknown = await response.json();
        if (!isRecord(payload) || !isRecord(payload.user)) {
          throw new Error("Authentication service returned an invalid response");
        }

        const user = payload.user;
        if (
          (typeof user.id !== "string" && typeof user.id !== "number") ||
          typeof user.name !== "string" ||
          typeof user.email !== "string" ||
          (user.role !== "writer" && user.role !== "admin")
        ) {
          throw new Error("Authentication service returned an invalid user");
        }

        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role as UserRole,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user && (user.role === "writer" || user.role === "admin")) {
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) {
        session.user.id = token.sub;
      }
      if (token.role === "writer" || token.role === "admin") {
        session.user.role = token.role;
      }
      return session;
    },
  },
});