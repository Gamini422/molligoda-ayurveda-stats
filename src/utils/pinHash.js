export async function hashClinicPin(pin) {
  const text = String(pin || '').trim();
  if (!/^\d{4}$/.test(text)) throw new Error('Clinic PIN must be exactly 4 digits.');
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure PIN hashing is not available in this browser.');
  }
  const bytes = new TextEncoder().encode(`molligoda-clinic-pin:${text}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
