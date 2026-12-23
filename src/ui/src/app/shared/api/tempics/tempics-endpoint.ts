import { HttpContextToken } from '@angular/common/http';

import { TempicsConfig } from 'src/app/shared/config/app-config';

export const tempicsPopup = new HttpContextToken(() => false);

export function tempicsTemplatesUrl(config: TempicsConfig): string {
  return new URL('templates', config.apiBaseUrl).href;
}

export function tempicsParametersUrl(config: TempicsConfig, templateId: string): string {
  return `${tempicsTemplatesUrl(config)}/${encodeURIComponent(templateId)}/parameters`;
}

export function tempicsImagesUrl(config: TempicsConfig): string {
  return new URL('images', config.apiBaseUrl).href;
}

const imageOrTemplateId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function tempicsContentUrl(config: TempicsConfig, id: string): string {
  if (!imageOrTemplateId.test(id)) {
    throw new Error('Invalid Tempics image ID.');
  }
  return `${tempicsImagesUrl(config)}/${id}/content`;
}

export function isTempicsRequest(method: string, url: string, config: TempicsConfig): boolean {
  const images = tempicsImagesUrl(config);
  if (method === 'POST') {
    return url === images;
  }
  if (method !== 'GET') {
    return false;
  }

  const templates = tempicsTemplatesUrl(config);
  return (
    url === templates ||
    matchesItem(url, templates, 'parameters') ||
    matchesItem(url, images, 'content')
  );
}

function matchesItem(url: string, collection: string, action: string): boolean {
  const prefix = collection + '/';
  const suffix = '/' + action;
  return (
    url.startsWith(prefix) &&
    url.endsWith(suffix) &&
    imageOrTemplateId.test(url.slice(prefix.length, -suffix.length))
  );
}
