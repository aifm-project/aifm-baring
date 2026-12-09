import { Component, Input, OnInit } from '@angular/core';
import { Store } from '@ngrx/store';
import { setFundData } from '../../../store/fund/fund.action';
import { setAllDates, setSelectedDate } from '../../../store/date/date.action';
import { RouterModule, Router, NavigationStart } from '@angular/router';
import { FundService } from '../../../core/services/fund.service';
import { filter } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { selectAuthState } from '../../../store/auth';
import { User } from '../../../model/models';
import { NgxSpinnerService } from 'ngx-spinner';
@Component({
  selector: 'app-fund-selector',
  standalone: true,
  imports: [RouterModule, CommonModule],
  templateUrl: './fund-selector.component.html',
  styleUrls: ['./fund-selector.component.scss'],
})
export class FundSelectorComponent {
  @Input() selectedFund: any;
  @Input() inceptionDate: string = 'Inception: 31 Dec 2022';
  @Input() accountId: string = 'Account ID - INV-83627JQA';
  fundList: any;
  activeTab: any;
  asOfDate: any;
  dataDates: any = [];
  userDetails: User;
  currentFundGuid: string = '';

  constructor(private fundService: FundService, private store: Store, private router: Router,public spinnerService: NgxSpinnerService) {}

  onFundChange(fund: string) {
    this.selectedFund = fund;
    // Handle fund selection logic here
    console.log('Selected fund:', fund);
  }

  ngOnInit(): void {
    localStorage.removeItem('fundInvestorToken');
    this.getUserDetails();
    this.loadRouterChange();
    this.getFunds();
  }

  isActiveRoute(route: string): boolean {
    return this.router.url.includes(route);
  }

  getFunds() {
    this.fundService.getFunds({ offset: 0, limit: 100 }).subscribe({
      next: (response) => {
        this.fundList = response.funds;
        console.log('Funds fetched successfully:', this.fundList);
        if (this.fundList.length > 0) {
          this.selectedFund = this.fundList[0];
          this.currentFundGuid = this.selectedFund.guid;
          const hasOwnInvestorGuid = !!(this.selectedFund.isInvestorCard && this.selectedFund.user_guid);
          if(this.selectedFund && this.selectedFund.isInvestorCard && !this.selectedFund.user_guid){
             this.selectedFund = {
            ...this.selectedFund,
            user_guid:this.userDetails.user_guid
          }
          }
          const publishFund = () => {
            this.store.dispatch(
              setFundData({ fundData: this.selectedFund, date: this.inceptionDate })
            );
            let skurls = ['/dashboard', '/portfolio'];
            if (this.router.url == '/dashboard') {
              this.activeTab = 'PERFORMANCE';
              this.getAsOfDates('PERFORMANCE');
            } else if (this.router.url == '/portfolio') {
              this.activeTab = 'PORTFOLIO';
              this.getAsOfDates('PORTFOLIO');
            }
          };
          // The first fund needs its own investor token before any data call,
          // same as onFundSelect(); without it the API answers 200 with empty data.
          if (hasOwnInvestorGuid) {
            localStorage.setItem('userGuid', this.selectedFund.user_guid);
            this.fundService.getFundInvestorToken(this.selectedFund.user_guid).subscribe({
              next: (response) => {
                if (response && response.user_token) {
                  localStorage.setItem('fundInvestorToken', response.user_token);
                }
                publishFund();
              },
              error: () => publishFund(),
            });
          } else {
            publishFund();
          }
        }
      },
      error: (error) => {
        console.error('Error fetching funds:', error);
      },
    });
  }

  onFundSelect(fund: any) {
    localStorage.removeItem('fundInvestorToken');
    this.currentFundGuid = fund.guid;
    if (this.router.url == '/portfolio') {
      this.activeTab = 'PORTFOLIO';
    } else {
      this.activeTab = 'PERFORMANCE';
    }
    if (fund.isInvestorCard && fund.user_guid) {
       this.selectedFund = fund;
      localStorage.setItem('userGuid', fund.user_guid);
      this.fundService.getFundInvestorToken(fund.user_guid).subscribe({
        next: (response) => {
          if (response && response.user_token) {
            localStorage.setItem('fundInvestorToken', response.user_token);
          }
           this.updateFundState(this.selectedFund);
        },
      });
    } else {
        if(fund.isInvestorCard){
          this.selectedFund = {
            ...fund,
            user_guid:this.userDetails.user_guid
          }
        }else {
          this.selectedFund = fund;
        }

      this.updateFundState(this.selectedFund);
    }
  }

  getAsOfDates(LOADTYPE?, event?) {
    var tabType = LOADTYPE;
    switch (this.activeTab) {
      case 'performance':
        tabType = 'PERFORMANCE';
        break;
      case 'portfolio':
        tabType = 'PORTFOLIO';
        break;
      case 'analytics':
        tabType = 'ANALYTICS';
        break;
      default:
        break;
    }
    this.fundService.getDates(this.selectedFund.guid, tabType, event).subscribe((perfDates) => {
      const perfDate = perfDates.dates;
      this.dataDates = perfDates.dates;
      this.store.dispatch(setAllDates({ dates: perfDate }));
      this.asOfDate = perfDate.length ? perfDate[0] : this.selectedFund.as_on_date;
      this.store.dispatch(
        setSelectedDate({
          selectedDate: {
            fund_guid: this.selectedFund.guid,
            asOfDate: perfDate.length ? perfDate[0] : this.selectedFund.as_on_date,
            fundType: this.selectedFund.fund_type,
            fundDetails: this.selectedFund,
          },
        })
      );
    });
  }

  onDateChange(date: string) {
    this.asOfDate = date;
    this.store.dispatch(
      setSelectedDate({
        selectedDate: {
          fund_guid: this.selectedFund.guid,
          asOfDate: date,
          fundType: this.selectedFund.fund_type,
          fundDetails: this.selectedFund,
        },
      })
    );
    console.log('Selected date:', date);
  }

  nagivationTab(activeTab) {
    this.activeTab = activeTab;
    // this.getAsOfDates(activeTab);
  }

  loadRouterChange() {
    this.router.events
      .pipe(filter((event) => event instanceof NavigationStart))
      .subscribe((sk: any) => {
        if (sk.url.includes('/portfolio')) {
          this.activeTab = 'PORTFOLIO';
          this.getAsOfDates('PORTFOLIO');
        } else if (sk.url.includes('/dashboard')) {
          this.activeTab = 'PERFORMANCE';
          this.getAsOfDates('PERFORMANCE');
        }
      });
  }

  getUserDetails() {
    let hasAuth = false;
    this.store
      .select(selectAuthState)
      .subscribe((authState) => {
        this.userDetails = authState.userData;
      })
      .unsubscribe();
    return hasAuth;
  }

  updateFundState(fundData) {
    this.store.dispatch(setFundData({ fundData: fundData, date: this.inceptionDate }));
    this.getAsOfDates(this.activeTab);
  }
}
