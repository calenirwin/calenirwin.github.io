// Browser client for the Bulletin routes of the API Worker.
import type { TLAssetStore } from 'tldraw';
import type { PublicItem } from './model';
import { hasApi } from '../../lib/api';

export interface LoadedDocument {
  snapshot: unknown | null;
  revision: number;
  updatedAt: number;
}

export class BulletinApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // No API on this host (GitHub Pages): answer like the host would, without the request.
  if (!hasApi) throw new BulletinApiError(404, 'No API on this host', 'No API on this host');
  const res = await fetch(path, { credentials: 'same-origin', ...init });
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (!res.ok) throw new BulletinApiError(res.status, typeof body === 'string' ? body : res.statusText, body);
  return body as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const loadDocument = () => request<LoadedDocument>('/api/bulletin/me');

export const saveDocument = (snapshot: unknown, publicItems: PublicItem[], revision: number) =>
  request<{ revision: number; updatedAt: number }>('/api/bulletin/me', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshot, publicItems, revision }),
  });

export const loadPublic = () => request<{ items: PublicItem[]; updatedAt: number }>('/api/bulletin/public');

/** Images go to R2 through the Worker; the document keeps only their URL. */
export const assetStore: TLAssetStore = {
  async upload(_asset, file) {
    const { src } = await request<{ src: string }>('/api/bulletin/me/media', {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    });
    return { src };
  },
  resolve(asset) {
    return asset.props.src;
  },
};
