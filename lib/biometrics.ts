const KEY_PREFIX = 'mibola8:bio:';

export interface BioResult {
  ok: boolean;
  reason?: string;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function biometricSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.credentials
  );
}

export async function biometricAvailable(): Promise<boolean> {
  if (!biometricSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function biometricEnabled(userId: string): boolean {
  try {
    return !!window.localStorage.getItem(KEY_PREFIX + userId);
  } catch {
    return false;
  }
}

export function disableBiometric(userId: string): void {
  try {
    window.localStorage.removeItem(KEY_PREFIX + userId);
  } catch {
    // ignorar
  }
}

export async function enableBiometric(userId: string, email?: string): Promise<BioResult> {
  if (!(await biometricAvailable())) {
    return {
      ok: false,
      reason: 'Este dispositivo no tiene huella, Face ID u otro desbloqueo disponible.',
    };
  }
  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'MiBola8', id: window.location.hostname },
        user: {
          id: new TextEncoder().encode(userId),
          name: email ?? userId,
          displayName: email ?? 'MiBola8',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
          requireResidentKey: false,
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) return { ok: false, reason: 'No se creó la credencial.' };

    window.localStorage.setItem(KEY_PREFIX + userId, bufferToBase64Url(credential.rawId));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof Error
          ? error.message
          : 'No se pudo activar el desbloqueo con huella.',
    };
  }
}

export async function unlockWithBiometric(userId: string): Promise<BioResult> {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(KEY_PREFIX + userId);
  } catch {
    stored = null;
  }
  if (!stored) return { ok: false, reason: 'No hay huella configurada en este dispositivo.' };

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: base64UrlToBuffer(stored) }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return assertion
      ? { ok: true }
      : { ok: false, reason: 'No se pudo verificar la huella.' };
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof Error ? error.message : 'Desbloqueo cancelado o no disponible.',
    };
  }
}

export function markUnlocked(userId: string): void {
  try {
    window.sessionStorage.setItem(`mibola8:unlocked:${userId}`, '1');
  } catch {
    // ignorar
  }
}

export function clearUnlocked(userId: string): void {
  try {
    window.sessionStorage.removeItem(`mibola8:unlocked:${userId}`);
  } catch {
    // ignorar
  }
}

export function isUnlockedThisSession(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(`mibola8:unlocked:${userId}`) === '1';
  } catch {
    return false;
  }
}
