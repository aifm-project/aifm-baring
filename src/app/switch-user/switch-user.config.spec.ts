import { TestBed } from '@angular/core/testing';
import { SWITCH_USER_API_ENABLED, SWITCH_USER_ENABLED } from './switch-user.config';

describe('Switch User master switch', () => {
  it('is on: the feature is available on every host, in every build', () => {
    expect(SWITCH_USER_ENABLED).toBeTrue();
  });

  it('turns every network call on by default, with no host, build or browser-storage condition', () => {
    localStorage.setItem('switchUserMock', 'off'); // the old dev switch must have no effect any more
    try {
      TestBed.configureTestingModule({});
      expect(TestBed.inject(SWITCH_USER_API_ENABLED)).toBeTrue();
    } finally {
      localStorage.removeItem('switchUserMock');
    }
  });
});
