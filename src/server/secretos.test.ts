import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './secretos';

const SECRET = 'x'.repeat(40);

describe('secretos cifrados', () => {
  it('se descifran con la misma clave y propósito', () => {
    const sealed = encryptSecret('1//token-de-google', 'google', SECRET);
    expect(sealed).not.toContain('token-de-google');
    expect(decryptSecret(sealed, 'google', SECRET)).toBe('1//token-de-google');
  });

  it('cada cifrado es distinto (IV aleatorio)', () => {
    expect(encryptSecret('a', 'google', SECRET)).not.toBe(encryptSecret('a', 'google', SECRET));
  });

  it('no se leen con otra clave, otro propósito o si se alteran', () => {
    const sealed = encryptSecret('secreto', 'google', SECRET);
    expect(decryptSecret(sealed, 'google', 'y'.repeat(40))).toBeNull();
    expect(decryptSecret(sealed, 'otro', SECRET)).toBeNull();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('alterado').toString('base64url');
    expect(decryptSecret(parts.join('.'), 'google', SECRET)).toBeNull();
    expect(decryptSecret('texto-plano', 'google', SECRET)).toBeNull();
  });
});
