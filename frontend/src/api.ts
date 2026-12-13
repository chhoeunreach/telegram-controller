export async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> || {}),
  };
  const token = document.cookie.split('; ').find(value => value.startsWith('XSRF-TOKEN='))?.split('=')[1];
  if (token) headers['X-XSRF-TOKEN'] = decodeURIComponent(token);
  const response = await fetch(url, { credentials: 'include', ...options, headers });
  if (response.status === 401) throw new Error('Please sign in to your CRM workspace.');
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message || `Request failed (${response.status}). Please try again.`);
  }
  return response.json();
}
