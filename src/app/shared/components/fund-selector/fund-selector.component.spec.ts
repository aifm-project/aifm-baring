import { of, Subject } from 'rxjs';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { NgxSpinnerService } from 'ngx-spinner';
import { FundSelectorComponent } from './fund-selector.component';
import { FundService } from '../../../core/services/fund.service';

describe('FundSelectorComponent first fund on page load', () => {
  let tokenResponse: Subject<any>;
  let events: string[];
  let component: FundSelectorComponent;

  const makeComponent = (firstFund: any) => {
    tokenResponse = new Subject<any>();
    events = [];
    const fundService = {
      getFunds: () => of({ funds: [firstFund] }),
      getFundInvestorToken: jasmine.createSpy('getFundInvestorToken').and.callFake(() => tokenResponse),
      getDates: () => of({ dates: [] }),
    } as unknown as FundService;
    const store = {
      dispatch: () => events.push(`dispatch token=${localStorage.getItem('fundInvestorToken')}`),
    } as unknown as Store;
    const router = { url: '/dashboard', events: of() } as unknown as Router;
    component = new FundSelectorComponent(fundService, store, router, {} as NgxSpinnerService);
    component.userDetails = { user_guid: 'login-guid' } as any;
    return fundService;
  };

  beforeEach(() => localStorage.clear());

  it('fetches the investor token for the first fund before publishing it', () => {
    const fundService = makeComponent({ guid: 'f1', isInvestorCard: true, user_guid: 'inv-guid' });
    component.getFunds();

    expect(fundService.getFundInvestorToken).toHaveBeenCalledWith('inv-guid');
    expect(events).toEqual([]); // nothing published until the token arrives

    tokenResponse.next({ user_token: 'T1' });
    expect(events[0]).toBe('dispatch token=T1');
    expect(localStorage.getItem('userGuid')).toBe('inv-guid');
  });

  it('does not call the token API for a fund without its own user_guid', () => {
    const fundService = makeComponent({ guid: 'f2', isInvestorCard: true });
    component.getFunds();

    expect(fundService.getFundInvestorToken).not.toHaveBeenCalled();
    expect(events.length).toBeGreaterThan(0);
  });
});
