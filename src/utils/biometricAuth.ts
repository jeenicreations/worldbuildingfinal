const BIOMETRIC_CRED_KEY = 'wb_owner_biometric_cred_v1';
const BIOMETRIC_PENDING_CRED_KEY = 'wb_owner_biometric_pending_cred_v1';
const BIOMETRIC_ENABLED_KEY = 'wb_owner_biometric_enabled_v1';
const OWNER_THUMB_ENABLED_KEY = 'ownerThumbEnabled';

interface StoredBiometricRecord {
  credentialId: string;
  enrolledAt: string;
}

export function isAndroidMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Android/i.test(ua) &&
    /Mobile/i.test(ua) &&
    !/Windows|Macintosh|Mac OS X|CrOS|iPhone|iPad|iPod/i.test(ua)
  );
}

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /WhatsApp|FBAN|FBAV|Instagram|Line\/|Twitter|; wv\)/i.test(ua);
}

export function isBiometricSecureOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64urlToBuffer(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const arr = new Uint8Array(buffer);
  crypto.getRandomValues(arr);
  return arr;
}

function formatWebAuthnError(err: unknown): string {
  if (err instanceof Error) {
    const base = `${err.name}: ${err.message}`;
    if (isInsideIframe() || !window.isSecureContext) {
      return `${base} — Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.`;
    }
    if (isInAppBrowser()) {
      return `${base} — In-app browser detected. Open in Chrome (Android) or Safari (iOS).`;
    }
    return base;
  }
  return String(err || 'UnknownError: Biometric operation failed.');
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getStoredOwnerBiometric(): StoredBiometricRecord | null {
  try {
    const raw = localStorage.getItem(BIOMETRIC_CRED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBiometricRecord>;
    if (parsed && typeof parsed.credentialId === 'string' && parsed.credentialId.length > 0) {
      return {
        credentialId: parsed.credentialId,
        enrolledAt: typeof parsed.enrolledAt === 'string' ? parsed.enrolledAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getPendingOwnerBiometric(): StoredBiometricRecord | null {
  try {
    const raw = localStorage.getItem(BIOMETRIC_PENDING_CRED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBiometricRecord>;
    if (parsed && typeof parsed.credentialId === 'string' && parsed.credentialId.length > 0) {
      return {
        credentialId: parsed.credentialId,
        enrolledAt: typeof parsed.enrolledAt === 'string' ? parsed.enrolledAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function finalizeOwnerCredential(record: StoredBiometricRecord): void {
  localStorage.setItem(BIOMETRIC_CRED_KEY, JSON.stringify(record));
  localStorage.setItem(BIOMETRIC_ENABLED_KEY, '1');
  localStorage.setItem(OWNER_THUMB_ENABLED_KEY, 'true');
  localStorage.removeItem(BIOMETRIC_PENDING_CRED_KEY);
}

export function isOwnerBiometricReadyOnDevice(_cloudEnabledFlag?: boolean): boolean {
  if (!isAndroidMobile() || !isBiometricSecureOrigin() || !isWebAuthnSupported()) return false;
  const cred = getStoredOwnerBiometric();
  if (!cred) return false;
  try {
    const thumbFlag = localStorage.getItem(OWNER_THUMB_ENABLED_KEY) === 'true';
    const legacyFlag = localStorage.getItem(BIOMETRIC_ENABLED_KEY) === '1';
    return thumbFlag || legacyFlag;
  } catch {
    return false;
  }
}

async function runGetAssertionWithFallback(
  credentialId: string,
  rpId: string
): Promise<{ assertion: PublicKeyCredential | null; error?: unknown }> {
  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64urlToBuffer(credentialId),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    return { assertion };
  } catch (err) {
    if (err instanceof Error && (err.name === 'NotFoundError' || err.name === 'InvalidStateError')) {
      try {
        const assertion = (await navigator.credentials.get({
          publicKey: {
            challenge: randomBytes(32),
            rpId,
            userVerification: 'required',
            timeout: 60000,
          },
        })) as PublicKeyCredential | null;
        return { assertion };
      } catch (fallbackErr) {
        return { assertion: null, error: fallbackErr };
      }
    }
    return { assertion: null, error: err };
  }
}

/**
 * Step 1 (+ optional immediate Step 2):
 * Calls navigator.credentials.create() with dynamic rp.id = window.location.hostname.
 * Immediately attempts navigator.credentials.get() trial; if browser blocks a 2nd prompt
 * in the same click gesture (common on iOS Safari / Android Chrome), saves pending credential
 * and returns pendingTrial: true so Step 2 runs cleanly on a fresh user tap!
 */
export async function setupAndTrialOwnerFingerprint(): Promise<{
  ok: boolean;
  verified: boolean;
  pendingTrial?: boolean;
  message: string;
}> {
  if (!isAndroidMobile()) {
    return {
      ok: false,
      verified: false,
      message: 'Thumb / Fingerprint login is strictly available on Android Mobile devices only.',
    };
  }

  if (!window.isSecureContext && !isBiometricSecureOrigin()) {
    return {
      ok: false,
      verified: false,
      message: 'SecurityError: Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.',
    };
  }

  if (isInsideIframe()) {
    return {
      ok: false,
      verified: false,
      message: 'NotAllowedError: Embedded iframe detected. Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.',
    };
  }

  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      verified: false,
      message: 'NotSupportedError: WebAuthn PublicKeyCredential is not supported in this browser.',
    };
  }

  const rpId = window.location.hostname;
  const challenge = randomBytes(32);
  const userId = randomBytes(16);

  let created: PublicKeyCredential | null = null;
  try {
    created = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'WORLDBUILDING PAYMENTS',
          id: rpId,
        },
        user: {
          id: userId,
          name: 'owner@worldbuilding',
          displayName: 'WORLDBUILDING Owner',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
  } catch (err) {
    return {
      ok: false,
      verified: false,
      message: formatWebAuthnError(err),
    };
  }

  if (!created || !created.rawId) {
    return {
      ok: false,
      verified: false,
      message: 'AbortError: Fingerprint registration returned no credential.',
    };
  }

  const pendingRecord: StoredBiometricRecord = {
    credentialId: bufferToBase64Url(created.rawId),
    enrolledAt: new Date().toISOString(),
  };
  localStorage.setItem(BIOMETRIC_PENDING_CRED_KEY, JSON.stringify(pendingRecord));

  // Try immediate trial verification right away
  const trialRes = await runGetAssertionWithFallback(pendingRecord.credentialId, rpId);
  if (trialRes.error) {
    if (trialRes.error instanceof Error && trialRes.error.name === 'NotAllowedError') {
      return {
        ok: true,
        verified: false,
        pendingTrial: true,
        message: 'Thumb registered! Tap "Confirm Thumb Scan ✓" below to complete verification.',
      };
    }
    return {
      ok: false,
      verified: false,
      message: formatWebAuthnError(trialRes.error),
    };
  }

  if (!trialRes.assertion) {
    return {
      ok: true,
      verified: false,
      pendingTrial: true,
      message: 'Thumb registered! Tap "Confirm Thumb Scan ✓" below to complete verification.',
    };
  }

  finalizeOwnerCredential(pendingRecord);
  return {
    ok: true,
    verified: true,
    pendingTrial: false,
    message: 'Thumb / Fingerprint Verified & Enabled!',
  };
}

/**
 * Fresh-user-gesture Step 2 trial completion for mobile Safari / Android Chrome
 * when browser requires separate tap between create() and get().
 */
export async function completePendingOwnerFingerprintTrial(): Promise<{
  ok: boolean;
  verified: boolean;
  pendingTrial?: boolean;
  message: string;
}> {
  if (!isAndroidMobile()) {
    return {
      ok: false,
      verified: false,
      message: 'Thumb / Fingerprint login is strictly available on Android Mobile devices only.',
    };
  }

  if (!window.isSecureContext && !isBiometricSecureOrigin()) {
    return {
      ok: false,
      verified: false,
      message: 'SecurityError: Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.',
    };
  }

  const pending = getPendingOwnerBiometric();
  if (!pending) {
    return setupAndTrialOwnerFingerprint();
  }

  const rpId = window.location.hostname;
  const trialRes = await runGetAssertionWithFallback(pending.credentialId, rpId);
  if (trialRes.error) {
    return {
      ok: false,
      verified: false,
      message: formatWebAuthnError(trialRes.error),
    };
  }

  if (!trialRes.assertion) {
    return {
      ok: false,
      verified: false,
      message: 'AbortError: Fingerprint trial verification returned empty assertion.',
    };
  }

  finalizeOwnerCredential(pending);
  return {
    ok: true,
    verified: true,
    message: 'Thumb / Fingerprint Verified & Enabled!',
  };
}

export async function verifyOwnerFingerprint(): Promise<{
  ok: boolean;
  verified: boolean;
  message: string;
}> {
  if (!isAndroidMobile()) {
    return {
      ok: false,
      verified: false,
      message: 'Thumb / Fingerprint login is strictly available on Android Mobile devices only.',
    };
  }

  if (!window.isSecureContext && !isBiometricSecureOrigin()) {
    return {
      ok: false,
      verified: false,
      message: 'SecurityError: Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.',
    };
  }

  if (isInsideIframe()) {
    return {
      ok: false,
      verified: false,
      message: 'NotAllowedError: Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.',
    };
  }

  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      verified: false,
      message: 'NotSupportedError: Biometric WebAuthn is unavailable in this browser.',
    };
  }

  const stored = getStoredOwnerBiometric();
  if (!stored) {
    return {
      ok: false,
      verified: false,
      message: 'First log in with your Owner password to verify and link your thumb on this device.',
    };
  }

  const rpId = window.location.hostname;
  const res = await runGetAssertionWithFallback(stored.credentialId, rpId);
  if (res.error) {
    return {
      ok: false,
      verified: false,
      message: formatWebAuthnError(res.error),
    };
  }

  if (!res.assertion) {
    return {
      ok: false,
      verified: false,
      message: 'AbortError: Fingerprint verification returned empty assertion.',
    };
  }

  return {
    ok: true,
    verified: true,
    message: 'Thumb / Fingerprint Verified!',
  };
}

export function disableOwnerFingerprint(): void {
  try {
    localStorage.removeItem(BIOMETRIC_CRED_KEY);
    localStorage.removeItem(BIOMETRIC_PENDING_CRED_KEY);
    localStorage.removeItem(BIOMETRIC_ENABLED_KEY);
    localStorage.removeItem(OWNER_THUMB_ENABLED_KEY);
  } catch {
    // ignore storage errors
  }
}
