// Mock Supabase GoTrue (/auth/v1/*) and bearer-token resolution.
//
// The student UI talks to GoTrue directly from the browser
// (app/lib/auth.ts: token?grant_type=password, signup,
// token?grant_type=refresh_token), sending `apikey` + JSON, so every call is
// preceded by a CORS preflight. The backend endpoints then receive
// `Authorization: Bearer <access_token>`.
//
// Tokens this mock mints look like `mock.<persona>.<random>`; the persona is
// the local part of the sign-in email (maya@..., new@..., nobody@...).

import { config } from "./config.mjs";
import { readJson, sendEmpty, sendJson } from "./http.mjs";
import { randomId, stableUuid } from "./util.mjs";
import { personaFor } from "../fixtures/classes.mjs";

function personaFromEmail(email) {
  const local = String(email || "").split("@")[0].split("+")[0].toLowerCase();
  return personaFor(local);
}

function gotrueUser(email) {
  const now = new Date().toISOString();
  return {
    id: stableUuid(email),
    aud: "authenticated",
    role: "authenticated",
    email,
    email_confirmed_at: now,
    phone: "",
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: "2026-09-01T12:00:00.000000Z",
    updated_at: now,
  };
}

function encodeEmail(email) {
  return Buffer.from(String(email), "utf8").toString("base64url");
}

function decodeEmail(part) {
  try {
    return Buffer.from(part, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

/** Access token: mock.<persona>.<b64url email>.<random>. */
function mintSession(email) {
  const persona = personaFromEmail(email);
  const access = `mock.${persona}.${encodeEmail(email)}.${randomId(8)}`;
  const refresh = `mock-refresh.${encodeEmail(email)}.${randomId(8)}`;
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    access_token: access,
    token_type: "bearer",
    expires_in: config.tokenTtlSec,
    expires_at: nowSec + Math.round(config.tokenTtlSec),
    refresh_token: refresh,
    user: gotrueUser(email),
  };
}

/**
 * Resolve the caller of a backend endpoint.
 * Returns `{ persona, email, userId }` or `{ error: {status, detail} }`.
 */
export function resolveBearer(req) {
  const header = String(req.headers.authorization || "");
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match ? match[1].trim() : "";
  if (token.startsWith("mock.")) {
    const [, persona, emailPart] = token.split(".");
    const email = decodeEmail(emailPart || "") || `${persona}@hoot.test`;
    const p = personaFor(persona);
    return { persona: p, email, userId: stableUuid(email) };
  }
  if (config.auth === "strict") {
    // Faithful backend copy (auth.py): no header vs. a token GoTrue rejects.
    if (!token) return { error: { status: 401, detail: "Missing bearer token" } };
    return { error: { status: 401, detail: "Invalid bearer token" } };
  }
  // Lenient: the anon key (apolloHeaders' fallback) or a hand-seeded token.
  const persona = personaFor(config.persona);
  const email = `${persona}@hoot.test`;
  return { persona, email, userId: stableUuid(email) };
}

/** Handle /auth/v1/*. Returns true when the request was handled. */
export async function handleGotrue(req, res, url) {
  if (!url.pathname.startsWith("/auth/v1/")) return false;
  const path = url.pathname.slice("/auth/v1/".length);

  if (req.method === "OPTIONS") {
    sendEmpty(res, 204);
    return true;
  }

  if (path === "health" || path === "settings") {
    sendJson(res, 200, {
      external: { email: true },
      disable_signup: false,
      mailer_autoconfirm: true,
      name: "GoTrue (mock)",
      version: "mock",
    });
    return true;
  }

  if (path === "token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    const body = await readJson(req);
    if (grant === "password") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email || !password) {
        sendJson(res, 400, {
          error: "invalid_request",
          error_description: "missing email or phone",
        });
        return true;
      }
      if (password === "wrong") {
        sendJson(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" });
        return true;
      }
      sendJson(res, 200, mintSession(email));
      return true;
    }
    if (grant === "refresh_token") {
      const rt = String(body.refresh_token || "");
      if (!rt.startsWith("mock-refresh.")) {
        sendJson(res, 400, {
          error: "invalid_grant",
          error_description: "Invalid Refresh Token: Refresh Token Not Found",
        });
        return true;
      }
      const email = decodeEmail(rt.split(".")[1] || "") || "maya@hoot.test";
      sendJson(res, 200, mintSession(email));
      return true;
    }
    sendJson(res, 400, { error: "unsupported_grant_type", error_description: `grant_type ${grant} is not supported` });
    return true;
  }

  if (path === "signup" && req.method === "POST") {
    const body = await readJson(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email) {
      sendJson(res, 422, { code: 422, msg: "Unable to validate email address: invalid format" });
      return true;
    }
    if (password.length < 6) {
      sendJson(res, 422, { code: 422, msg: "Password should be at least 6 characters" });
      return true;
    }
    if (email.startsWith("taken@")) {
      sendJson(res, 400, { code: 400, msg: "User already registered" });
      return true;
    }
    if (email.startsWith("confirm@")) {
      // Email confirmation on: a user, no session.
      const user = gotrueUser(email);
      user.email_confirmed_at = null;
      user.confirmed_at = null;
      sendJson(res, 200, user);
      return true;
    }
    sendJson(res, 200, mintSession(email));
    return true;
  }

  if (path === "user") {
    const who = resolveBearer(req);
    if (who.error) {
      sendJson(res, 401, { code: 401, msg: "invalid JWT" });
      return true;
    }
    sendJson(res, 200, gotrueUser(who.email));
    return true;
  }

  if (path === "logout") {
    sendEmpty(res, 204);
    return true;
  }

  sendJson(res, 404, { code: 404, msg: `mock GoTrue has no route for ${req.method} /auth/v1/${path}` });
  return true;
}
