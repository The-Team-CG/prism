import { createHmac } from "node:crypto";
import { PRISM_PRIVACY_NOTICE_VERSION } from "@prism/types";

const TRUSTED_DEVICE_COOKIE = "prism_api_trusted_device";

function base32(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/[\s=]+/g, "").toUpperCase()) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}

export function totp(secret, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hmac = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export function apiClient(apiUrl) {
  return async function call(method, path, { body, token, cookie } = {}) {
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(30_000),
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json;
    try { json = text ? JSON.parse(text) : undefined; } catch { json = text; }
    const payload = json && typeof json === "object" && "data" in json ? json.data : json;
    return { status: response.status, body: payload, setCookies: response.headers.getSetCookie?.() ?? [] };
  };
}

function trustedDeviceCookie(setCookies) {
  const cookie = setCookies.find((value) => value.startsWith(`${TRUSTED_DEVICE_COOKIE}=`));
  return cookie ? cookie.split(";")[0] : undefined;
}

function failure(step, result) {
  const message = typeof result.body === "object" ? result.body?.message ?? result.body?.code : result.body;
  return new Error(`${step} failed with HTTP ${result.status}: ${String(message ?? "").slice(0, 160)}`);
}

export async function signIn(call, account) {
  const login = await call("POST", "/auth/login", { body: { email: account.email, password: account.password }, cookie: account.trustedDevice });
  if (login.status !== 200) throw failure(`Sign-in for ${account.email}`, login);
  let session = login.body;
  let trustedDevice = account.trustedDevice;

  if (session.kind === "two_factor_setup_required") {
    const setup = await call("POST", "/auth/2fa/setup", { body: { token: session.token } });
    if (setup.status !== 200) throw failure("Authenticator setup", setup);
    account.onTotpSecret?.(setup.body.secret);
    const verify = await call("POST", "/auth/2fa/verify", { body: { token: setup.body.token ?? session.token, code: totp(setup.body.secret), trustDevice: true } });
    if (verify.status !== 200) throw failure("Authenticator enrolment", verify);
    session = verify.body;
    trustedDevice = trustedDeviceCookie(verify.setCookies) ?? trustedDevice;
  } else if (session.kind === "two_factor_required" || session.kind === "two_factor_challenge") {
    const code = account.totpSecret ? totp(account.totpSecret) : account.code;
    if (!code) throw new Error(`${account.email} needs an authenticator code: set its TOTP secret or a one-time code`);
    const verify = await call("POST", "/auth/2fa/verify", { body: { token: session.token, code, trustDevice: true } });
    if (verify.status !== 200) throw failure("Authenticator code", verify);
    session = verify.body;
    trustedDevice = trustedDeviceCookie(verify.setCookies) ?? trustedDevice;
  }

  if (!session.accessToken) throw new Error(`Sign-in for ${account.email} returned no session (${session.kind ?? "unknown"})`);
  if (session.privacyNoticeRequired) {
    const acknowledged = await call("POST", "/auth/privacy-notice/acknowledge", { token: session.accessToken, body: { version: PRISM_PRIVACY_NOTICE_VERSION } });
    if (acknowledged.status >= 300) throw failure("Privacy notice acknowledgement", acknowledged);
    if (acknowledged.body?.accessToken) session = acknowledged.body;
  }
  return { token: session.accessToken, role: session.role, userId: session.id, name: session.name, expiresAt: session.expiresAt, trustedDevice };
}
