import axios, { type AxiosError } from 'axios';
import { mapProblemDetailsToVietnamese } from './problemDetailsMapper';
import { generateUuidV7 } from '../utils/uuid';
import { attachSessionRefresh } from './sessionRefresh';

export interface EnhancedAxiosError extends AxiosError {
  vietnameseMessage?: string;
}

/**
 * Instance Axios chuyên dụng cho phân hệ Tài chính - Sổ quỹ - Thuế (MT-GRMS).
 * BaseURL: '/api' (tương ứng với các route BE: /api/cashbook, /api/tax/household, /api/tax/einvoices, ...).
 */
export const financeHttpClient = axios.create({
  baseURL: import.meta.env.VITE_FINANCE_API_BASE_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
  timeout: 30000,
});

function resolveStoredTenantId(): string | null {
  let tenantId = localStorage.getItem('tenant_id')?.trim() || null;
  try {
    const raw = localStorage.getItem('auth_user');
    if (raw) {
      const parsed = JSON.parse(raw) as { tenantId?: string };
      const stored = parsed.tenantId?.trim();
      const isPlaceholder =
        !stored ||
        stored === 'DEFAULT' ||
        stored === 'default-tenant' ||
        stored === 'TENANT-HCM-01' ||
        stored === 'TENANT-DEFAULT';
      if (!isPlaceholder) {
        tenantId = stored;
      }
    }
  } catch {
    // ignore malformed storage JSON
  }
  return tenantId;
}

financeHttpClient.interceptors.request.use((config) => {
  const tenantId = resolveStoredTenantId();
  if (config.headers) {
    if (tenantId) {
      config.headers['X-Tenant-Id'] = tenantId;
    }
    const method = (config.method || '').toLowerCase();
    if (['post', 'put', 'patch', 'delete'].includes(method) && !config.headers['Idempotency-Key']) {
      config.headers['Idempotency-Key'] = generateUuidV7();
    }
  }
  return config;
});

attachSessionRefresh(financeHttpClient);

financeHttpClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    let errorForMapping: unknown = error;

    // Giải mã JSON lỗi từ Blob khi endpoint xuất file (responseType: 'blob') trả về HTTP 4xx/5xx
    const rawData = error.response?.data;
    if (typeof Blob !== 'undefined' && rawData instanceof Blob) {
      try {
        const text = await rawData.text();
        const parsed = text.trim() ? JSON.parse(text) : undefined;
        errorForMapping = {
          ...error,
          response: error.response ? { ...error.response, data: parsed } : undefined,
        };
      } catch {
        // Giữ nguyên response status fallback nếu Blob không phải JSON
      }
    }

    const vietnameseMessage = mapProblemDetailsToVietnamese(errorForMapping);
    const enhancedError: EnhancedAxiosError = error;
    enhancedError.vietnameseMessage = vietnameseMessage;

    return Promise.reject(enhancedError);
  },
);
