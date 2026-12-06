import "server-only";
import crypto from "crypto";

export type PushSubscriptionRow = {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label?: string | null;
};

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

export type PushSendOutcome = {
  user_id: string;
  endpoint: string;
  device_label: string;
  status: "sent" | "failed";
  httpStatus?: number;
  expired?: boolean;
  detail: string;
};

function base64UrlToBuffer(str: string): Buffer {
  const clean = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  return Buffer.from(clean + pad, "base64");
}

function bufferToBase64Url(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Builds an RFC 8292 VAPID ES256 Authorization header (`vapid t=..., k=...`).
 */
export function buildVapidAuthHeader(
  endpoint: string,
  subject: string,
  vapidPublicKeyB64: string,
  vapidPrivateKeyB64: string,
  ttlSeconds = 12 * 60 * 60,
): string {
  const origin = new URL(endpoint).origin;
  const pubBuf = base64UrlToBuffer(vapidPublicKeyB64);
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
    throw new Error("Invalid VAPID public key (expected 65-byte uncompressed P-256 point)");
  }
  const privBuf = base64UrlToBuffer(vapidPrivateKeyB64);
  if (privBuf.length !== 32) {
    throw new Error("Invalid VAPID private key (expected 32-byte P-256 scalar)");
  }

  const x = bufferToBase64Url(pubBuf.subarray(1, 33));
  const y = bufferToBase64Url(pubBuf.subarray(33, 65));
  const d = bufferToBase64Url(privBuf);

  const privateKey = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x, y, d },
    format: "jwk",
  });

  const headerB64 = bufferToBase64Url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payloadB64 = bufferToBase64Url(
    Buffer.from(JSON.stringify({ aud: origin, exp, sub: subject })),
  );
  const unsigned = `${headerB64}.${payloadB64}`;

  const signature = crypto.sign("sha256", Buffer.from(unsigned), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  const jwt = `${unsigned}.${bufferToBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${bufferToBase64Url(pubBuf)}`;
}

/**
 * Encrypts a UTF-8 Web Push payload according to RFC 8291 (`aes128gcm`) & RFC 8188.
 * Optional `ephemeral` parameter enables deterministic RFC 8291 Appendix A unit testing.
 */
export function encryptWebPushAes128Gcm(
  plaintext: Buffer,
  uaPublicB64: string,
  authSecretB64: string,
  ephemeral?: { serverPrivateKey: Buffer; salt: Buffer },
): Buffer {
  const uaPublic = base64UrlToBuffer(uaPublicB64);
  const authSecret = base64UrlToBuffer(authSecretB64);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid subscriber p256dh public key");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid subscriber auth secret");
  }

  const serverEcdh = crypto.createECDH("prime256v1");
  if (ephemeral) {
    serverEcdh.setPrivateKey(ephemeral.serverPrivateKey);
  } else {
    serverEcdh.generateKeys();
  }
  const asPublic = serverEcdh.getPublicKey();
  const salt = ephemeral ? ephemeral.salt : crypto.randomBytes(16);

  // RFC 8291 §3.3: IKM = HKDF(salt=auth_secret, ikm=ecdh_secret, info="WebPush: info\0" || ua_pub || as_pub, L=32)
  const ecdhSecret = serverEcdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdhSecret, authSecret, keyInfo, 32));

  // RFC 8291 §3.4 / RFC 8188 §2.2-2.3: CEK (16 bytes) & Nonce (12 bytes)
  const cek = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16),
  );
  const nonce = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12),
  );

  // Final record delimiter 0x02 (RFC 8188 §2)
  const record = Buffer.concat([plaintext, Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(record), cipher.final()]);
  const tag = cipher.getAuthTag();

  // RFC 8188 §2.1 Coding Header: salt(16) || rs(4) || idlen(1) || keyid(65)
  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, encrypted, tag]);
}

export function isWebPushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim(),
  );
}

export async function sendWebPushNotification(
  sub: PushSubscriptionRow,
  payload: PushPayload,
): Promise<PushSendOutcome> {
  const pubKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:pardonshumba2021@gmail.com";
  const deviceLabel = String(sub.device_label || "Registered device").slice(0, 80);

  if (!pubKey || !privKey) {
    return {
      user_id: sub.user_id,
      endpoint: sub.endpoint,
      device_label: deviceLabel,
      status: "failed",
      detail: "VAPID keys not configured on server",
    };
  }

  try {
    const jsonBytes = Buffer.from(
      JSON.stringify({
        title: payload.title.slice(0, 140),
        body: payload.body.slice(0, 500),
        url: payload.url || "/dashboard",
        tag: payload.tag || "asp-notification",
      }),
      "utf8",
    );
    const body = encryptWebPushAes128Gcm(jsonBytes, sub.p256dh, sub.auth);
    const authHeader = buildVapidAuthHeader(sub.endpoint, subject, pubKey, privKey);

    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "Content-Length": String(body.length),
        TTL: "86400",
        Urgency: "high",
      },
      body: new Uint8Array(body),
    });

    const expired = res.status === 404 || res.status === 410;
    const text = await res.text().catch(() => "");
    return {
      user_id: sub.user_id,
      endpoint: sub.endpoint,
      device_label: deviceLabel,
      status: res.ok ? "sent" : "failed",
      httpStatus: res.status,
      expired,
      detail: res.ok
        ? `HTTP ${res.status} delivered to push service`
        : `HTTP ${res.status}: ${text.slice(0, 180) || "Push service rejected payload"}`,
    };
  } catch (err) {
    return {
      user_id: sub.user_id,
      endpoint: sub.endpoint,
      device_label: deviceLabel,
      status: "failed",
      detail: err instanceof Error ? err.message : "Network error sending Web Push",
    };
  }
}
