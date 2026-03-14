const API_BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

// Trips
export const getTrips = () => request<any[]>('/trips');
export const getTrip = (id: string) => request<any>(`/trips/${id}`);
export const createTrip = (data: any) => request<any>('/trips', { method: 'POST', body: JSON.stringify(data) });
export const updateTrip = (id: string, data: any) => request<any>(`/trips/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteTrip = (id: string) => request<any>(`/trips/${id}`, { method: 'DELETE' });

// Expenses
export const getExpenses = (tripId: string) => request<any[]>(`/expenses/trip/${tripId}`);
export const createExpense = (data: any) => request<any>('/expenses', { method: 'POST', body: JSON.stringify(data) });
export const updateExpense = (id: string, data: any) => request<any>(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteExpense = (id: string) => request<any>(`/expenses/${id}`, { method: 'DELETE' });

// Receipts
export const uploadReceipt = async (tripId: string, file: File, categoryHint?: string) => {
  const formData = new FormData();
  formData.append('receipt', file);
  formData.append('trip_id', tripId);
  if (categoryHint) formData.append('category_hint', categoryHint);

  const res = await fetch(`${API_BASE}/receipts/upload`, { method: 'POST', body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || 'Upload failed');
  }
  return res.json();
};
export const getTripReceipts = (tripId: string) => request<any[]>(`/receipts/trip/${tripId}`);

// Gmail
export const getGmailStatus = () => request<any>('/gmail/status');
export const getGmailAuthUrl = () => request<{ url: string }>('/gmail/auth');
export const checkGmail = () => request<any>('/gmail/check', { method: 'POST' });
export const importFromGmail = (data: any) => request<any>('/gmail/import', { method: 'POST', body: JSON.stringify(data) });
export const getEmailFilters = () => request<any[]>('/gmail/filters');
export const createEmailFilter = (data: any) => request<any>('/gmail/filters', { method: 'POST', body: JSON.stringify(data) });
export const updateEmailFilter = (id: string, data: any) => request<any>(`/gmail/filters/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteEmailFilter = (id: string) => request<any>(`/gmail/filters/${id}`, { method: 'DELETE' });

// Reports
export const getReportPreview = (tripId: string) => request<any>(`/reports/preview/${tripId}`);
export const downloadReport = (tripId: string) => `${API_BASE}/reports/generate/${tripId}`;
export const createDraft = (tripId: string, data?: any) => request<any>(`/reports/draft/${tripId}`, { method: 'POST', body: JSON.stringify(data || {}) });
export const sendReport = (tripId: string, draftId: string) => request<any>(`/reports/send/${tripId}`, { method: 'POST', body: JSON.stringify({ draftId }) });
