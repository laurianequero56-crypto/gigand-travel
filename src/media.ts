/** Photos (compression locale) et chiffrement des documents. Aucun envoi vers un service. */

const MAX = 1600;

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Réduit la photo à 1600 px maximum (JPEG ~80 %) : environ 200 à 500 Ko par photo. */
export async function compressPhoto(file: Blob): Promise<{ blob: Blob; w: number; h: number; hash: string }> {
  const img = await loadImage(file);
  const ratio = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * ratio), h = Math.round(img.naturalHeight * ratio);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Compression impossible'))), 'image/jpeg', 0.8));
  return { blob, w, h, hash: await sha256(await file.arrayBuffer()) };
}

export function blobToDataURL(b: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

async function keyFrom(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Chiffre un document avec votre mot de passe (AES-256). Sans le mot de passe, il est illisible. */
export async function encryptBlob(blob: Blob, pass: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), await blob.arrayBuffer());
  return { blob: new Blob([data], { type: 'application/octet-stream' }), iv: b64(iv), salt: b64(salt) };
}

export async function decryptBlob(blob: Blob, pass: string, ivS: string, saltS: string, mime: string) {
  try {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivS) }, await keyFrom(pass, unb64(saltS)), await blob.arrayBuffer());
    return new Blob([data], { type: mime });
  } catch {
    throw new Error('Mot de passe incorrect.');
  }
}
