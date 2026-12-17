import { Component, ElementRef, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { canUseSwitchUser, hasSwitchSnapshot } from '../../../switch-user/switch-user-access';
import { SwitchUserTabSync } from '../../../switch-user/switch-user-tab-sync.service';
import { SwitchUserModalComponent } from '../../../switch-user/switch-user-modal/switch-user-modal.component';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterModule, CommonModule, SwitchUserModalComponent],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss'],
})
export class NavbarComponent implements OnInit, OnDestroy {
  userEmail: string | null = null;
  showUserMenu = false;
  switchUserOpen = false;
  /**
   * Set once at init. The session never changes without a full page reload (login, logout and
   * the switch itself all hard-navigate), so there is no need to re-read storage on every
   * change-detection pass. UI gate only; the backend authorizes every switch-user call itself.
   */
  canSwitchUser = false;
  @ViewChild('switchUserTrigger') switchUserTrigger?: ElementRef<HTMLButtonElement>;
  unreadNotifications = 3;
  currentUrl = '';
  private destroy$ = new Subject<void>();
  userProfileImage:string = "./../../../assets/icons1/User.png";

  constructor(
    private authService: AuthService,
    private router: Router,
    private tabSync: SwitchUserTabSync
  ) {}

  ngOnInit(): void {
    this.userEmail = this.authService.getUserEmail();
    this.canSwitchUser = canUseSwitchUser(this.authService.userDetails, hasSwitchSnapshot());
    if (this.canSwitchUser) {
      // Other tabs of this browser share the session; reload them if one tab swaps it.
      this.tabSync.start();
    }
    this.getUserProfileUrl()
    this.currentUrl = this.router.url;

    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntil(this.destroy$)
      )
      .subscribe((event: NavigationEnd) => {
        this.currentUrl = event.url;
      });
  }

  isActiveRoute(route: string): boolean {
    return this.currentUrl.includes(route);
  }

  toggleUserMenu(): void {
    this.showUserMenu = !this.showUserMenu;
  }

  openSwitchUser(): void {
    this.switchUserOpen = true;
  }

  closeSwitchUser(): void {
    this.switchUserOpen = false;
    this.switchUserTrigger?.nativeElement.focus();
  }

  onNotifications(): void {
    this.router.navigate(['/notifications']);
  }

  onLogout(): void {
    this.authService.logout();
  }

  ngOnDestroy(): void {
    if (this.canSwitchUser) {
      this.tabSync.stop();
    }
    this.destroy$.next();
    this.destroy$.complete();
  }


    getUserProfileUrl() {
      this.authService.getUserPic().subscribe(sk=>{
        this.userProfileImage = sk || "./../../../assets/icons1/User.png"
      })
  }

  
}
