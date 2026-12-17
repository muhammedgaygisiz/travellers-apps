import type { PublicUser } from 'model';
import { visibleTaggedUsers } from '../visible-tagged-users';

const profile = (userId: string, isPublic: boolean): PublicUser => ({
  userId,
  public: isPublic,
  displayName: userId,
  email: '',
  photoUrl: '',
});

describe('visibleTaggedUsers', () => {
  it('shows public profiles only, and nobody the viewer blocked', () => {
    expect(
      visibleTaggedUsers(
        [
          profile('anna', true),
          profile('private-1', false),
          profile('blocked-1', true),
          profile('ben', true),
        ],
        ['blocked-1'],
      ).map((user) => user.userId),
    ).toEqual(['anna', 'ben']);
  });
});
