import { AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/** Moves keyboard focus to the host element as soon as it is rendered (used when a dialog opens). */
@Directive({
  selector: '[appAutofocus]',
  standalone: true,
})
export class AutofocusDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.host.nativeElement.focus();
  }
}
