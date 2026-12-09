import { Subject, of } from 'rxjs';
import { Store } from '@ngrx/store';
import { WebDocumentsComponent } from './web-documents.component';
import { DocumentService } from '../core/services/document.service';

describe('WebDocumentsComponent investor token arriving after first load', () => {
  let fund$: Subject<any>;
  let docService: { getDocumentTypes: jasmine.Spy; loadDocuments: jasmine.Spy };
  let component: WebDocumentsComponent;
  const fund = { guid: 'f1', fund_configuration_classes: [] };

  beforeEach(() => {
    localStorage.clear();
    fund$ = new Subject<any>();
    docService = {
      getDocumentTypes: jasmine.createSpy('getDocumentTypes').and.returnValue(of({ data: [] })),
      loadDocuments: jasmine.createSpy('loadDocuments').and.returnValue(of({ data: [], count: 0 })),
    };
    const store = { select: () => fund$ } as unknown as Store;
    component = new WebDocumentsComponent(docService as unknown as DocumentService, store);
    component.ngOnInit();
  });

  it('reloads documents when the same fund is re-published after the investor token is stored', () => {
    fund$.next(fund); // page refresh: fund restored, login token only
    expect(docService.loadDocuments).toHaveBeenCalledTimes(1);

    localStorage.setItem('fundInvestorToken', 'T1'); // selector stored the token
    fund$.next({ ...fund }); // selector re-publishes the same fund

    expect(docService.loadDocuments).toHaveBeenCalledTimes(2);
    expect(docService.getDocumentTypes).toHaveBeenCalledTimes(2);
  });

  it('does not reload when the same fund is re-published and the token has not changed', () => {
    localStorage.setItem('fundInvestorToken', 'T1');
    fund$.next(fund);
    fund$.next({ ...fund });

    expect(docService.loadDocuments).toHaveBeenCalledTimes(1);
  });

  it('keeps the selected date range when reloading after the token arrives', () => {
    fund$.next(fund);
    component.selectedDateRange = 'l6m';
    localStorage.setItem('fundInvestorToken', 'T1');
    fund$.next({ ...fund });

    expect(component.selectedDateRange).toBe('l6m');
  });
});
