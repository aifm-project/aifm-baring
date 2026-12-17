import {
  SWITCH_USER_ENABLED_HOSTS,
  SWITCH_USER_ENABLED_IN_PRODUCTION,
  SWITCH_USER_MOCK_KEY,
  readStoredSwitchUserMode,
  switchUserApiMode,
} from './switch-user.rollout';

describe('switchUserApiMode', () => {
  describe('production build', () => {
    it('is OFF, and a stored dev value can never turn it on', () => {
      for (const stored of [null, 'real', 'on', 'slow', 'off', 'garbage']) {
        expect(switchUserApiMode(false, stored, 'other.example.test')).toBe(
          SWITCH_USER_ENABLED_IN_PRODUCTION ? 'real' : 'off'
        );
      }
    });

    // Tripwire: flipping the production constant must be a deliberate, reviewed act.
    // Before you change this expectation: the API Governance Gate evidence for Baring's own host
    // must be complete (docs/switch-user-api-gate.md, docs/switch-user-checklist.md).
    it('stays false until the API Governance Gate has passed on the Baring host', () => {
      expect(SWITCH_USER_ENABLED_IN_PRODUCTION).toBeFalse();
    });
  });

  describe('production build on an allow-listed host', () => {
    const hosts = ['ext-bpepindia2.aifmetrics.com'];

    it('is on only for an exact hostname match', () => {
      expect(switchUserApiMode(false, null, 'ext-bpepindia2.aifmetrics.com', hosts)).toBe('real');
    });

    it('is off for every other host: other tenants, subdomains, look-alikes, empty', () => {
      for (const host of [
        'bpepindia.aifmetrics.com',
        'x.ext-bpepindia2.aifmetrics.com',
        'ext-bpepindia2.aifmetrics.com.evil.test',
        'EXT-BPEPINDIA2.AIFMETRICS.COM',
        '',
      ]) {
        expect(switchUserApiMode(false, null, host, hosts)).toBe('off', host);
      }
    });

    it('ignores a stored browser value even on an allow-listed host', () => {
      expect(switchUserApiMode(false, 'off', 'ext-bpepindia2.aifmetrics.com', hosts)).toBe('real');
      expect(switchUserApiMode(false, 'real', 'other.example.test', hosts)).toBe('off');
    });

    // Tripwire: this list is the rollout. Changing it is a reviewed act (checklist section C1).
    it('lists exactly the approved hosts', () => {
      expect(SWITCH_USER_ENABLED_HOSTS).toEqual(['ext-bpepindia2.aifmetrics.com']);
    });
  });

  describe('development build', () => {
    it('defaults to the real API', () => {
      expect(switchUserApiMode(true, null)).toBe('real');
    });

    it('uses the real API when asked for explicitly', () => {
      expect(switchUserApiMode(true, 'real')).toBe('real');
    });

    it('treats every mock variant as the mock', () => {
      for (const stored of ['on', 'slow', 'empty', 'error', 'forbidden']) {
        expect(switchUserApiMode(true, stored)).toBe('mock');
      }
    });

    it('is off when switched off, and for any unrecognised value (fails closed)', () => {
      expect(switchUserApiMode(true, 'off')).toBe('off');
      expect(switchUserApiMode(true, 'true')).toBe('off');
      expect(switchUserApiMode(true, '')).toBe('off');
    });
  });

  describe('readStoredSwitchUserMode', () => {
    afterEach(() => localStorage.removeItem(SWITCH_USER_MOCK_KEY));

    it('reads the stored value, or null when unset', () => {
      expect(readStoredSwitchUserMode()).toBeNull();
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'real');
      expect(readStoredSwitchUserMode()).toBe('real');
    });

    it('returns null when storage is blocked', () => {
      spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
      expect(readStoredSwitchUserMode()).toBeNull();
    });
  });
});
