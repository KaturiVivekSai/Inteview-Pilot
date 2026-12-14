
import { auth } from './firebase';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/$/, '');

function getApiUrl(url: string): string {
  return `${API_BASE_URL}${url}`;
}

async function getAuthHeaders(isFormData = false): Promise<HeadersInit> {
  const user = auth.currentUser;

  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }

  const token = await user.getIdToken();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  return headers;
}

export async function apiPostJson<T>(url: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders(false);

  const res = await fetch(getApiUrl(url), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  return data;
}

export async function apiPostFormData<T>(
  url: string,
  formData: FormData
): Promise<T> {
  const headers = await getAuthHeaders(true);

  const res = await fetch(getApiUrl(url), {
    method: 'POST',
    headers,
    body: formData,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;

  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }

  return data;
}
