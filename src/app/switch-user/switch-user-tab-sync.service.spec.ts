import { TestBed } from '@angular/core/testing';
import { SWITCH_USER_RELOAD } from './switch-user.config';
import { SwitchUserTabSync } from './switch-user-tab-sync.service';

describe('SwitchUserTabSync', () => {
  let reload: jasmine.Spy;
  let sync: SwitchUserTabSync;

  const storage = (key: string | null, oldValue: string | null, newValue: string | null): void => {
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));
  };

  beforeEach(() => {
    reload = jasmine.createSpy('reload');
    TestBed.configureTestingModule({ providers: [{ provide: SWITCH_USER_RELOAD, useValue: reload }] });
    sync = TestBed.inject(SwitchUserTabSync);
  });

  afterEach(() => sync.stop());

  it('reloads this tab when another tab swaps the auth token', () => {
    sync.start();
    storage('authToken', 'old', 'new');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('listens only once however often it is started', () => {
    sync.start();
    sync.start();
    storage('authToken', 'old', 'new');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('ignores other keys', () => {
    sync.start();
    storage('userRole', 'a', 'b');
    storage(null, null, null);
    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores a logout elsewhere (token removed) and unchanged values', () => {
    sync.start();
    storage('authToken', 'old', null);
    storage('authToken', null, 'new');
    storage('authToken', 'same', 'same');
    expect(reload).not.toHaveBeenCalled();
  });

  it('stops listening after stop()', () => {
    sync.start();
    sync.stop();
    storage('authToken', 'old', 'new');
    expect(reload).not.toHaveBeenCalled();
  });

  it('does nothing before start()', () => {
    storage('authToken', 'old', 'new');
    expect(reload).not.toHaveBeenCalled();
  });
});
