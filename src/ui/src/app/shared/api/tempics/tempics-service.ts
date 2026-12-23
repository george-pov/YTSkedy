import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { APP_CONFIG } from 'src/app/shared/config/app-config';
import {
  tempicsImagesUrl,
  tempicsContentUrl,
  tempicsParametersUrl,
  tempicsPopup,
  tempicsTemplatesUrl,
} from './tempics-endpoint';

export interface TempicsTemplate {
  id: string;
  name: string;
}

export interface TempicsParameter {
  name: string;
  parameterType: 'text' | 'image';
}

export interface TempicsValue {
  name: string;
  value: string | File;
}

@Injectable({ providedIn: 'root' })
export class TempicsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG).tempics;
  readonly configured = !!this.config;

  listTemplates(interactive = false): Observable<TempicsTemplate[]> {
    if (!this.config) {
      throw new Error('Tempics is not configured.');
    }

    return this.getItems<TempicsTemplate>(tempicsTemplatesUrl(this.config), interactive);
  }

  listParameters(templateId: string, interactive = false): Observable<TempicsParameter[]> {
    if (!this.config) {
      throw new Error('Tempics is not configured.');
    }

    return this.getItems<TempicsParameter>(
      tempicsParametersUrl(this.config, templateId),
      interactive,
    );
  }

  createImage(
    templateId: string,
    values: TempicsValue[],
    interactive = false,
  ): Observable<{ id: string }> {
    if (!this.config) {
      throw new Error('Tempics is not configured.');
    }
    const body = new FormData();
    body.append('templateId', templateId);
    const text: Record<string, string> = Object.create(null);
    for (const { name, value } of values) {
      if (typeof value === 'string') {
        text[name] = value;
      } else {
        body.append(name, value);
      }
    }
    if (Object.keys(text).length) {
      body.append('text', JSON.stringify(text));
    }
    return this.http.post<{ id: string }>(tempicsImagesUrl(this.config), body, {
      context: new HttpContext().set(tempicsPopup, interactive),
    });
  }

  getImageContent(id: string, interactive = false): Observable<File> {
    if (!this.config) {
      throw new Error('Tempics is not configured.');
    }
    return this.http
      .get(tempicsContentUrl(this.config, id), {
        responseType: 'blob',
        context: new HttpContext().set(tempicsPopup, interactive),
      })
      .pipe(
        map((blob) => {
          if (blob.type !== 'image/png' || !blob.size) {
            throw new Error('Missing Tempics PNG.');
          }
          return new File([blob], `${id}.png`, { type: blob.type });
        }),
      );
  }

  private getItems<T>(url: string, interactive: boolean): Observable<T[]> {
    return this.http
      .get<{ items: T[] }>(url, {
        context: new HttpContext().set(tempicsPopup, interactive),
      })
      .pipe(map(({ items }) => items));
  }
}
