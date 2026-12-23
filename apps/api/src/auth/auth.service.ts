import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PasswordHasher } from './password-hasher.js';
import { generateRefreshToken, hashRefreshToken } from './refresh-token.js';
import { AuthRepository } from './repositories/auth.repository.js';
import { toPublicUser, type PublicUser } from './user.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Claims inside an access token. `sub` (subject) is the user id. */
export interface AccessTokenPayload {
  sub: string;
}

/** A logged-in session: the user plus the two tokens the controller puts in cookies. */
export interface Session {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export const INVALID_CREDENTIALS = 'Invalid email or password';
export const INVALID_REFRESH_TOKEN = 'Invalid refresh token';

@Injectable()
export class AuthService {
  /** Hash of a random password, verified when the email is unknown (see login). */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly repository: AuthRepository,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  async register(email: string, password: string): Promise<Session> {
    const passwordHash = await this.hasher.hash(password);
    const user = await this.repository.createUser(normalize(email), passwordHash);
    if (!user) throw new ConflictException('Email already registered');
    return this.startSession(user);
  }

  async login(email: string, password: string): Promise<Session> {
    const user = await this.repository.findUserByEmail(normalize(email));
    // Hash even for unknown emails, so response time does not reveal which emails exist.
    const valid = await this.hasher.verify(password, user?.passwordHash ?? (await this.dummy()));
    if (!user || !valid) throw new UnauthorizedException(INVALID_CREDENTIALS);
    return this.startSession(user);
  }

  async refresh(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    const next = generateRefreshToken();
    const result = await this.repository.rotate(
      hashRefreshToken(refreshToken),
      { tokenHash: hashRefreshToken(next), expiresAt: refreshExpiry() },
      new Date(),
    );
    if (result.kind !== 'rotated') throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    const user = await this.repository.findUserById(result.userId);
    if (!user) throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    return { user: toPublicUser(user), accessToken: this.signAccess(user.id), refreshToken: next };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken)
      await this.repository.revokeFamily(hashRefreshToken(refreshToken), new Date());
  }

  /** The user behind a verified access token, or null if the account no longer exists. */
  async findUser(id: string): Promise<PublicUser | null> {
    const user = await this.repository.findUserById(id);
    return user ? toPublicUser(user) : null;
  }

  private async startSession(user: PublicUser): Promise<Session> {
    const refreshToken = generateRefreshToken();
    await this.repository.startFamily(user.id, {
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: refreshExpiry(),
    });
    return { user: toPublicUser(user), accessToken: this.signAccess(user.id), refreshToken };
  }

  private signAccess(userId: string): string {
    const payload: AccessTokenPayload = { sub: userId };
    return this.jwt.sign(payload);
  }

  private dummy(): Promise<string> {
    this.dummyHash ??= this.hasher.hash(generateRefreshToken());
    return this.dummyHash;
  }
}

/** Emails are compared case-insensitively by storing them lowercased. */
const normalize = (email: string) => email.toLowerCase();

const refreshExpiry = () => new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
