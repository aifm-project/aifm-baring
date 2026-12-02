import { Component, DestroyRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { SharedModule } from '../../../shared/shared.module';
import { selectFundData } from '../../../store/fund';
import { buildWebinarConfig, WebinarConfig } from './webinar-config';

@Component({
  selector: 'app-online-seminar',
  standalone: true,
  imports: [SharedModule, CommonModule],
  templateUrl: './online-seminar.component.html',
  styleUrls: ['./online-seminar.component.scss'],
  // The dashboard stacks sections with flex `gap`; an empty host still counts as a flex item and doubles the gap.
  host: { '[style.display]': "webinar.visible ? null : 'none'" }
})
export class OnlineSeminarComponent {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);

  showDateNotScheduledModal: boolean = false;
  /** Rebuilt from scratch for every fund, so one fund's webinar never leaks onto another. */
  webinar: WebinarConfig = buildWebinarConfig(null);

  constructor() {
    this.store
      .select(selectFundData)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((fundData) => {
        this.webinar = buildWebinarConfig(fundData?.fund_configuration_classes);
        this.showDateNotScheduledModal = false;
      });
  }

  /**
   * Check if calendar link is valid and available
   */
  get hasCalendarLink(): boolean {
    return this.webinar.inviteUrl !== null;
  }

  /**
   * Dynamically set button label based on whether calendar link exists
   */
  get buttonLabel(): string {
    return this.hasCalendarLink ? 'Join the guestlist' : 'Add to calendar';
  }

  /**
   * Handle button click - performs appropriate action based on link availability
   */
  onButtonClick(): void {
    if (this.webinar.inviteUrl) {
      // Link was validated as https in buildWebinarConfig; noopener stops the new tab reaching window.opener
      window.open(this.webinar.inviteUrl, '_blank', 'noopener,noreferrer');
    } else {
      // If no calendar link, show modal with message about dates not being finalized
      this.showDateNotScheduledModal = true;
    }
  }

  /**
   * Close the modal
   */
  closeModal(): void {
    this.showDateNotScheduledModal = false;
  }
}
