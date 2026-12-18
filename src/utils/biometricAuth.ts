const BIOMETRIC_CRED_KEY = 'wb_owner_biometric_cred_v1';
const BIOMETRIC_ENABLED_KEY = 'wb_owner_biometric_enabled_v1';
const OWNER_THUMB_ENABLED_KEY = 'ownerThumbEnabled';

interface StoredBiometricRecord {
  credentialId: string;
  enrolledAt: string;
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

function base64UrlToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64url.length + 3) % 4);
  const raw = atob(padded);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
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

export function isOwnerBiometricReadyOnDevice(_cloudEnabledFlag?: boolean): boolean {
  if (!isBiometricSecureOrigin() || !isWebAuthnSupported()) return false;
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

function randomChallenge(): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(32);
  const arr = new Uint8Array(buffer);
  crypto.getRandomValues(arr);
  return arr;
}

/**
 * Two-step mandatory WebAuthn enrollment + immediate live verification trial:
 * 1) navigator.credentials.create (platform authenticator: front/rear/side fingerprint, Touch ID, Windows Hello)
 * 2) Immediate navigator.credentials.get trial verification
 * Stores credential in localStorage ONLY after live trial returns verified: true.
 */
export async function setupAndTrialOwnerFingerprint(): Promise<{
  ok: boolean;
  verified: boolean;
  message: string;
}> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      verified: false,
      message: 'Biometric WebAuthn is unavailable in this browser. Open via HTTPS (Vercel) on Chrome/Safari/Edge.',
    };
  }

  const platformAvail = await isPlatformAuthenticatorAvailable();
  if (!platformAvail) {
    return {
      ok: false,
      verified: false,
      message: 'No built-in Fingerprint / Biometric sensor detected on this browser or device.',
    };
  }

  try {
    const userIdBuf = new ArrayBuffer(16);
    const userIdView = new Uint8Array(userIdBuf);
    const labelBytes = new TextEncoder().encode('wb_owner_bio');
    userIdView.set(labelBytes.slice(0, 16));

    const created = (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(),
        rp: {
          name: 'WORLDBUILDING PAYMENTS',
        },
        user: {
          id: userIdView,
          name: 'owner@worldbuilding',
          displayName: 'WORLDBUILDING Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          userVerification: 'required',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!created || !created.rawId) {
      return {
        ok: false,
        verified: false,
        message: 'Fingerprint registration cancelled before completion.',
      };
    }

    const credIdBase64Url = bufferToBase64Url(created.rawId);

    // Step 1 Trial Verification: immediately run navigator.credentials.get
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(),
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToUint8Array(credIdBase64Url),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        ok: false,
        verified: false,
        message: 'Fingerprint trial verification failed or was cancelled.',
      };
    }

    // Step 2 Accept & Bind locally ONLY after live trial succeeds
    const record: StoredBiometricRecord = {
      credentialId: credIdBase64Url,
      enrolledAt: new Date().toISOString(),
    };
    localStorage.setItem(BIOMETRIC_CRED_KEY, JSON.stringify(record));
    localStorage.setItem(BIOMETRIC_ENABLED_KEY, '1');
    localStorage.setItem(OWNER_THUMB_ENABLED_KEY, 'true');

    return {
      ok: true,
      verified: true,
      message: 'Thumb / Fingerprint Verified & Enabled!',
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'NotAllowedError'
          ? 'Fingerprint verification cancelled or timed out. Please try again.'
          : err.message
        : 'Biometric setup failed.';
    return { ok: false, verified: false, message: msg };
  }
}

export async function verifyOwnerFingerprint(): Promise<{
  ok: boolean;
  verified: boolean;
  message: string;
}> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      verified: false,
      message: 'Biometric WebAuthn is unavailable in this browser.',
    };
  }

  const stored = getStoredOwnerBiometric();
  if (!stored) {
    return {
      ok: false,
      verified: false,
      message: 'Fingerprint is not enrolled on this device yet.',
    };
  }

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(),
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToUint8Array(stored.credentialId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        ok: false,
        verified: false,
        message: 'Fingerprint verification failed or was cancelled.',
      };
    }

    return {
      ok: true,
      verified: true,
      message: 'Fingerprint verified ✓',
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'NotAllowedError'
          ? 'Fingerprint scan cancelled or did not match. Please try again.'
          : err.message
        : 'Fingerprint verification failed.';
    return { ok: false, verified: false, message: msg };
  }
}

export function disableOwnerFingerprint(): void {
  try {
    localStorage.removeItem(BIOMETRIC_CRED_KEY);
    localStorage.removeItem(BIOMETRIC_ENABLED_KEY);
    localStorage.removeItem(OWNER_THUMB_ENABLED_KEY);
  } catch {
    // ignore storage errors
  }
}
