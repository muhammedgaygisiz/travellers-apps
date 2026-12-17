import type { PublicUser } from 'model';

/**
 * The tagged users a viewer is shown (GitHub issue #1918): public profiles
 * only - a private profile and a deleted account both fail that - and nobody
 * the viewer blocked.
 */
export const visibleTaggedUsers = (
  users: PublicUser[],
  blockedUserIds: readonly string[],
): PublicUser[] => {
  const blocked = new Set(blockedUserIds);

  return users.filter(
    (user) => user.public === true && !blocked.has(user.userId),
  );
};
