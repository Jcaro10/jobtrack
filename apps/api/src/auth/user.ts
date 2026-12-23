/** A user as the API returns it. Never includes the password hash. */
export interface PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

/** A stored user, including the password hash. Never leaves the auth module. */
export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export const toPublicUser = ({ id, email, createdAt }: PublicUser): PublicUser => ({
  id,
  email,
  createdAt,
});
