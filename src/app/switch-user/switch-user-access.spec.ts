import {
  SWITCH_SESSION_KEY,
  SWITCH_USER_ROLE,
  canUseSwitchUser,
  hasSwitchSnapshot,
} from './switch-user-access';

describe('switch-user access gate', () => {
  afterEach(() => sessionStorage.removeItem(SWITCH_SESSION_KEY));

  describe('canUseSwitchUser', () => {
    it('allows the AIFM Service Role', () => {
      expect(canUseSwitchUser({ user_sub_role: SWITCH_USER_ROLE })).toBeTrue();
    });

    it('denies a user with no profile', () => {
      expect(canUseSwitchUser(null)).toBeFalse();
      expect(canUseSwitchUser(undefined)).toBeFalse();
    });

    it('denies a profile with no sub-role', () => {
      expect(canUseSwitchUser({})).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: null })).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: '' })).toBeFalse();
    });

    it('denies every other role', () => {
      for (const role of ['Investor Role', 'Product Role', 'IT Admin Role', 'SuperAdmin']) {
        expect(canUseSwitchUser({ user_sub_role: role })).withContext(role).toBeFalse();
      }
    });

    it('matches the role exactly: no case folding and no trimming', () => {
      expect(canUseSwitchUser({ user_sub_role: 'aifm service role' })).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: ' AIFM Service Role' })).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: 'AIFM Service Role ' })).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: 'AIFMService' })).toBeFalse();
    });

    it('ignores user_role: only the sub-role grants access', () => {
      expect(canUseSwitchUser({ user_role: SWITCH_USER_ROLE })).toBeFalse();
    });

    it('denies a non-string sub-role instead of throwing', () => {
      expect(canUseSwitchUser({ user_sub_role: 42 as unknown as string })).toBeFalse();
      expect(canUseSwitchUser({ user_sub_role: [SWITCH_USER_ROLE] as unknown as string })).toBeFalse();
    });

    it('denies while a switched session is active, even for the service role', () => {
      expect(canUseSwitchUser({ user_sub_role: SWITCH_USER_ROLE }, true)).toBeFalse();
    });
  });

  describe('hasSwitchSnapshot', () => {
    it('is false when no snapshot is stored', () => {
      expect(hasSwitchSnapshot()).toBeFalse();
    });

    it('is true once a snapshot is stored in this tab', () => {
      sessionStorage.setItem(SWITCH_SESSION_KEY, '{"token":"x"}');
      expect(hasSwitchSnapshot()).toBeTrue();
    });

    it('is false for an empty value', () => {
      sessionStorage.setItem(SWITCH_SESSION_KEY, '');
      expect(hasSwitchSnapshot()).toBeFalse();
    });
  });
});
