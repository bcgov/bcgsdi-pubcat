import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ErrorHandler } from '../core/error-handler';
import { SeriesCategory } from '../types/series';

@Injectable({
  providedIn: 'root',
})
export class ReferenceService {
  private readonly http = inject(HttpClient);

  public getSeriesCategories(): Observable<SeriesCategory[]> {
    return this.http
      .get<SeriesCategory[]>(`${environment.pubCatApi}/series-categories`)
      .pipe(catchError((err) => throwError(() => ErrorHandler.toApiError(err))));
  }
}
