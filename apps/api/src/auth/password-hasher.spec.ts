import { PasswordHasher } from './password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('never returns the password itself and verifies the right password', async () => {
    const stored = await hasher.hash('correct horse battery');

    expect(stored).not.toContain('correct horse battery');
    expect(stored.startsWith('scrypt$')).toBe(true);
    await expect(hasher.verify('correct horse battery', stored)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const stored = await hasher.hash('correct horse battery');

    await expect(hasher.verify('correct horse batterY', stored)).resolves.toBe(false);
  });

  it('salts every hash, so the same password hashes differently', async () => {
    const [first, second] = await Promise.all([hasher.hash('same'), hasher.hash('same')]);

    expect(first).not.toBe(second);
  });

  it('rejects malformed stored hashes instead of throwing', async () => {
    for (const stored of ['', 'plain', 'scrypt$1$2', 'bcrypt$x$y$z$a$b']) {
      await expect(hasher.verify('anything', stored)).resolves.toBe(false);
    }
  });
});
