/**
 * GC-07 Payments per Test, Vouchers & E2E SMA Voluntary Mentoring API client
 * (`/api/v1/packages/{id}/checkout`, `/checkout/quote`, `/orders`, `/admin/vouchers`, `/admin/payments`, `/me/mentoring-requests`).
 */

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_ORDERS_KEY = 'garuda_cerdas_gc07_orders_v1';
const LOCAL_VOUCHERS_KEY = 'garuda_cerdas_gc07_vouchers_v1';
const LOCAL_MENTORING_KEY = 'garuda_cerdas_gc07_mentoring_v1';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export type PayApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callPayApi<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {}
): Promise<PayApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 9000);
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers ?? {}),
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = readCookie('gc_csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as T;
      return { ok: true, data };
    }
    let detail = `Permintaan gagal (${res.status}).`;
    try {
      const err = (await res.json()) as { detail?: string };
      if (typeof err.detail === 'string') detail = err.detail;
    } catch {
      // ignore
    }
    return { ok: false, status: res.status, detail };
  } catch {
    clearTimeout(timer);
    return {
      ok: false,
      status: 0,
      detail: 'Layanan server sedang tidak dapat dijangkau.',
      unreachable: true,
    };
  }
}

// =========================================================================
// Types
// =========================================================================

export type PaymentMethodCode = 'QRIS' | 'VIRTUAL_ACCOUNT' | 'EWALLET' | 'ZERO_TOTAL';
export type OrderStatus =
  | 'CREATED'
  | 'PENDING'
  | 'PAID'
  | 'EXPIRED'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export interface CheckoutInfoDTO {
  package_id: string;
  package_version_id: string;
  code: string;
  title: string;
  description: string;
  level_code: string;
  grade_name: string;
  question_count: number;
  duration_minutes: number;
  access_days: number;
  max_attempts: number;
  price_idr: number;
  currency: string;
  access_type: string;
  methods: Array<{ code: PaymentMethodCode; label: string; description: string }>;
  existing_active_grant_id: string | null;
  refund_policy_summary: string;
}

export interface CheckoutQuoteDTO {
  valid_voucher: boolean;
  voucher_code: string | null;
  voucher_title?: string | null;
  voucher_message: string | null;
  subtotal_idr: number;
  discount_idr: number;
  total_idr: number;
  currency: string;
  is_zero_total: boolean;
}

export interface OrderDTO {
  order_id: string;
  order_no: string;
  status: OrderStatus;
  package_id: string;
  package_code: string;
  package_version_id: string;
  package_version_no: number;
  package_title: string;
  level_code: string;
  duration_minutes: number;
  access_days: number;
  subtotal_idr: number;
  discount_idr: number;
  total_idr: number;
  currency: string;
  payment_method: PaymentMethodCode;
  voucher_code: string | null;
  grant_id: string | null;
  grant_status: string | null;
  grant_used_attempts: number;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
  student_id?: string;
  student_name?: string;
  student_email?: string | null;
  transaction: {
    id: string;
    provider: string;
    provider_ref: string;
    method: PaymentMethodCode;
    amount_idr: number;
    status: string;
    payment_code: string | null;
    paid_at: string | null;
  } | null;
  refund: {
    id: string;
    status: string;
    amount_idr: number;
    reason: string;
    created_at: string;
  } | null;
}

export interface AdminVoucherDTO {
  id: string;
  code: string;
  title: string;
  discount_type: 'PERCENT' | 'FIXED';
  value: number;
  max_discount_idr: number | null;
  min_order_idr: number;
  starts_at?: string | null;
  ends_at?: string | null;
  quota: number;
  per_student_limit: number;
  redeemed_count: number;
  reserved_count: number;
  remaining_quota: number;
  active: boolean;
  created_at: string;
}

export interface MentoringRequestDTO {
  id: string;
  student_id?: string;
  student_name?: string;
  student_email?: string | null;
  latest_score?: number | null;
  target_program_label?: string | null;
  result_id: string | null;
  mentor_type: 'TEACHER' | 'PSYCHOLOGIST';
  initiated_by?: 'STUDENT' | 'TEACHER';
  preferred_schedule: string;
  topic_note: string;
  consent_accepted: boolean;
  status: 'PENDING' | 'OFFERED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  confirmed_schedule?: string | null;
  meeting_link?: string | null;
  counselor_note?: string | null;
  assigned_counselor_name?: string | null;
  student_rating?: number | null;
  student_review?: string | null;
  reviewed_at?: string | null;
  session_fee_idr?: number | null;
  is_unread?: boolean;
  status_changed_at?: string | null;
  student_seen_at?: string | null;
  created_at: string;
}

export interface GuruEarningsDTO {
  counselor_name: string;
  role: string;
  mentoring_rate_idr: number;
  question_fee_idr: number;
  completed_sessions_count: number;
  upcoming_sessions_count: number;
  mentoring_earnings_idr: number;
  feedback_bonus_idr: number;
  published_questions_count: number;
  in_review_questions_count: number;
  draft_questions_count: number;
  question_earnings_idr: number;
  total_earnings_idr: number;
  average_rating: number | null;
  total_reviews: number;
  rating_breakdown: Record<string, number>;
  reviews: Array<{
    id: string;
    student_name: string;
    mentor_type: 'TEACHER' | 'PSYCHOLOGIST';
    confirmed_schedule: string;
    topic_note: string;
    student_rating: number | null;
    student_review: string | null;
    reviewed_at: string | null;
    session_fee_idr: number;
    bonus_fee_idr: number;
    bonus_label: string | null;
  }>;
  question_contributions: Array<{
    id: string;
    code: string;
    subject_name: string;
    level_code: string;
    status: string;
    fee_idr: number;
    updated_at: string;
  }>;
}

// =========================================================================
// API Functions
// =========================================================================

export async function apiGetPackageCheckout(packageId: string) {
  return callPayApi<CheckoutInfoDTO>(`/packages/${encodeURIComponent(packageId)}/checkout`);
}

export async function apiCheckoutQuote(payload: {
  package_version_id: string;
  voucher_code?: string | null;
}) {
  return callPayApi<CheckoutQuoteDTO>('/checkout/quote', { method: 'POST', body: payload });
}

export async function apiCreateOrder(
  payload: {
    package_version_id: string;
    voucher_code?: string | null;
    payment_method: PaymentMethodCode;
    terms_accepted: boolean;
    idempotency_key: string;
  }
) {
  return callPayApi<OrderDTO>('/orders', {
    method: 'POST',
    body: payload,
    headers: { 'Idempotency-Key': payload.idempotency_key },
  });
}

export async function apiListMyOrders() {
  return callPayApi<OrderDTO[]>('/orders');
}

export async function apiGetOrder(orderId: string) {
  return callPayApi<OrderDTO>(`/orders/${encodeURIComponent(orderId)}`);
}

export async function apiSandboxSimulateOrder(
  orderId: string,
  outcome: 'SETTLED' | 'EXPIRED' | 'FAILED'
) {
  return callPayApi<OrderDTO>(`/orders/${encodeURIComponent(orderId)}/sandbox-simulate`, {
    method: 'POST',
    body: { outcome },
  });
}

export async function apiAdminListVouchers() {
  return callPayApi<AdminVoucherDTO[]>('/admin/vouchers');
}

export async function apiAdminCreateVoucher(payload: {
  code: string;
  title: string;
  discount_type: 'PERCENT' | 'FIXED';
  value: number;
  max_discount_idr?: number | null;
  min_order_idr?: number;
  quota: number;
  per_student_limit: number;
  active: boolean;
}) {
  return callPayApi<AdminVoucherDTO>('/admin/vouchers', { method: 'POST', body: payload });
}

export async function apiAdminUpdateVoucher(
  voucherId: string,
  payload: { active?: boolean; quota?: number }
) {
  return callPayApi<{ id: string; active: boolean; quota: number }>(
    `/admin/vouchers/${encodeURIComponent(voucherId)}`,
    { method: 'PATCH', body: payload }
  );
}

export async function apiAdminListPayments(params?: { status?: string; query?: string }) {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
  if (params?.query) sp.set('query', params.query);
  const qs = sp.toString();
  return callPayApi<OrderDTO[]>(`/admin/payments${qs ? `?${qs}` : ''}`);
}

export async function apiAdminRefundOrder(orderId: string, reason: string) {
  return callPayApi<OrderDTO>(`/admin/orders/${encodeURIComponent(orderId)}/refund`, {
    method: 'POST',
    body: { reason },
  });
}

export async function apiMeListMentoring() {
  return callPayApi<MentoringRequestDTO[]>('/me/mentoring-requests');
}

export async function apiMeMarkMentoringSeen() {
  return callPayApi<{ updated: number }>('/me/mentoring-requests/mark-seen', { method: 'POST' });
}

export async function apiMeRespondMentoringOffer(
  requestId: string,
  payload: { action: 'ACCEPT' | 'DECLINE'; student_note?: string | null }
) {
  return callPayApi<{
    id: string;
    status: MentoringRequestDTO['status'];
    confirmed_schedule?: string | null;
    meeting_link?: string | null;
    counselor_note?: string | null;
    assigned_counselor_name?: string | null;
    is_unread?: boolean;
  }>(`/me/mentoring-requests/${encodeURIComponent(requestId)}/respond-offer`, {
    method: 'POST',
    body: payload,
  });
}

export async function apiMeReviewMentoring(
  requestId: string,
  payload: { rating: number; review: string }
) {
  return callPayApi<{
    id: string;
    student_rating: number;
    student_review: string;
    reviewed_at: string | null;
  }>(`/me/mentoring-requests/${encodeURIComponent(requestId)}/review`, {
    method: 'POST',
    body: payload,
  });
}

export async function apiAdminOfferMentoring(payload: {
  student_id: string;
  mentor_type?: 'TEACHER' | 'PSYCHOLOGIST';
  proposed_schedule: string;
  topic_note: string;
  meeting_link?: string | null;
  counselor_note?: string | null;
}) {
  return callPayApi<MentoringRequestDTO>('/admin/mentoring-requests/offer', {
    method: 'POST',
    body: payload,
  });
}

export async function apiGuruGetEarnings() {
  return callPayApi<GuruEarningsDTO>('/guru/earnings');
}

export async function apiMeCreateMentoring(payload: {
  result_id?: string | null;
  mentor_type: 'TEACHER' | 'PSYCHOLOGIST';
  preferred_schedule: string;
  topic_note: string;
  consent_accepted: boolean;
}) {
  return callPayApi<MentoringRequestDTO>('/me/mentoring-requests', {
    method: 'POST',
    body: payload,
  });
}

export async function apiAdminListMentoring() {
  return callPayApi<MentoringRequestDTO[]>('/admin/mentoring-requests');
}

export async function apiAdminUpdateMentoring(
  requestId: string,
  statusOrPayload:
    | 'PENDING'
    | 'OFFERED'
    | 'CONFIRMED'
    | 'COMPLETED'
    | 'CANCELLED'
    | {
        status: 'PENDING' | 'OFFERED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
        confirmed_schedule?: string | null;
        meeting_link?: string | null;
        counselor_note?: string | null;
      }
) {
  const body =
    typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload;
  return callPayApi<{
    id: string;
    status: string;
    confirmed_schedule?: string | null;
    meeting_link?: string | null;
    counselor_note?: string | null;
    assigned_counselor_name?: string | null;
    session_fee_idr?: number | null;
  }>(`/admin/mentoring-requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    body,
  });
}

// =========================================================================
// Indonesian Labels & Formatters (Zero raw enums!)
// =========================================================================

export function formatIDR(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `Rp${safe.toLocaleString('id-ID')}`;
}

export function labelOrderStatus(s: OrderStatus): string {
  switch (s) {
    case 'CREATED':
      return 'Dibuat';
    case 'PENDING':
      return 'Menunggu Pembayaran';
    case 'PAID':
      return 'Lunas & Akses Aktif';
    case 'EXPIRED':
      return 'Kedaluwarsa';
    case 'FAILED':
      return 'Gagal';
    case 'REFUND_PENDING':
      return 'Tinjauan Pengembalian';
    case 'REFUNDED':
      return 'Dana Dikembalikan';
  }
}

export function toneOrderStatus(s: OrderStatus): string {
  switch (s) {
    case 'PAID':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'PENDING':
    case 'CREATED':
      return 'bg-[#FFFBEB] text-[#B45309]';
    case 'EXPIRED':
    case 'FAILED':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
    case 'REFUND_PENDING':
      return 'bg-[#EFF6FF] text-[#1D4ED8]';
    case 'REFUNDED':
      return 'bg-[#F1F5F9] text-[#475569]';
  }
}

export function labelPaymentMethod(m: PaymentMethodCode): string {
  switch (m) {
    case 'QRIS':
      return 'QRIS';
    case 'VIRTUAL_ACCOUNT':
      return 'Virtual Account';
    case 'EWALLET':
      return 'E-wallet';
    case 'ZERO_TOTAL':
      return 'Aktivasi Voucher (Rp0)';
  }
}

// =========================================================================
// Local Fallback State (for offline preview when Python API isn't running)
// =========================================================================

const INITIAL_FALLBACK_VOUCHERS: AdminVoucherDTO[] = [
  {
    id: 'vch-local-sma20',
    code: 'SMA20',
    title: 'Diskon 20% Try Out SMA',
    discount_type: 'PERCENT',
    value: 20,
    max_discount_idr: 10000,
    min_order_idr: 0,
    quota: 200,
    per_student_limit: 3,
    redeemed_count: 1,
    reserved_count: 0,
    remaining_quota: 199,
    active: true,
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'vch-local-gratis100',
    code: 'GRATIS100',
    title: 'Voucher Gratis 100% Try Out SMA',
    discount_type: 'PERCENT',
    value: 100,
    max_discount_idr: null,
    min_order_idr: 0,
    quota: 50,
    per_student_limit: 1,
    redeemed_count: 0,
    reserved_count: 0,
    remaining_quota: 50,
    active: true,
    created_at: '2026-12-30T08:05:00Z',
  },
  {
    id: 'vch-local-hemat5000',
    code: 'HEMAT5000',
    title: 'Potongan Langsung Rp5.000',
    discount_type: 'FIXED',
    value: 5000,
    max_discount_idr: null,
    min_order_idr: 15000,
    quota: 150,
    per_student_limit: 2,
    redeemed_count: 0,
    reserved_count: 0,
    remaining_quota: 150,
    active: true,
    created_at: '2026-12-30T08:10:00Z',
  },
];

export const FALLBACK_METHODS: CheckoutInfoDTO['methods'] = [
  {
    code: 'QRIS',
    label: 'QRIS',
    description: 'Bayar dengan aplikasi QRIS dari berbagai bank dan e-wallet',
  },
  {
    code: 'VIRTUAL_ACCOUNT',
    label: 'Virtual Account',
    description: 'Pembayaran melalui nomor Virtual Account (berbagai bank)',
  },
  {
    code: 'EWALLET',
    label: 'E-wallet',
    description: 'Bayar via e-wallet populer (GoPay, OVO, DANA, ShopeePay)',
  },
];

export function loadLocalVouchers(): AdminVoucherDTO[] {
  if (typeof window === 'undefined') return INITIAL_FALLBACK_VOUCHERS;
  try {
    const raw = window.localStorage.getItem(LOCAL_VOUCHERS_KEY);
    if (!raw) return INITIAL_FALLBACK_VOUCHERS;
    const parsed = JSON.parse(raw) as AdminVoucherDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FALLBACK_VOUCHERS;
  } catch {
    return INITIAL_FALLBACK_VOUCHERS;
  }
}

export function saveLocalVouchers(items: AdminVoucherDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_VOUCHERS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalOrders(): OrderDTO[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OrderDTO[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalOrders(items: OrderDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalMentoring(): MentoringRequestDTO[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_MENTORING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MentoringRequestDTO[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalMentoring(items: MentoringRequestDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_MENTORING_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function evaluateLocalVoucher(subtotalIdr: number, rawCode: string): CheckoutQuoteDTO {
  const norm = rawCode.trim().toUpperCase();
  if (!norm) {
    return {
      valid_voucher: false,
      voucher_code: null,
      voucher_message: null,
      subtotal_idr: subtotalIdr,
      discount_idr: 0,
      total_idr: subtotalIdr,
      currency: 'IDR',
      is_zero_total: subtotalIdr === 0,
    };
  }
  const found = loadLocalVouchers().find((v) => v.code === norm);
  if (!found || !found.active) {
    return {
      valid_voucher: false,
      voucher_code: norm,
      voucher_message: `Kode voucher '${norm}' tidak ditemukan atau tidak aktif.`,
      subtotal_idr: subtotalIdr,
      discount_idr: 0,
      total_idr: subtotalIdr,
      currency: 'IDR',
      is_zero_total: subtotalIdr === 0,
    };
  }
  if (subtotalIdr < found.min_order_idr) {
    return {
      valid_voucher: false,
      voucher_code: norm,
      voucher_message: `Minimal transaksi untuk voucher '${norm}' adalah ${formatIDR(found.min_order_idr)}.`,
      subtotal_idr: subtotalIdr,
      discount_idr: 0,
      total_idr: subtotalIdr,
      currency: 'IDR',
      is_zero_total: subtotalIdr === 0,
    };
  }
  let discount =
    found.discount_type === 'PERCENT'
      ? Math.floor((subtotalIdr * found.value) / 100)
      : found.value;
  if (found.max_discount_idr && found.max_discount_idr > 0) {
    discount = Math.min(discount, found.max_discount_idr);
  }
  discount = Math.max(0, Math.min(subtotalIdr, discount));
  const total = Math.max(0, subtotalIdr - discount);
  return {
    valid_voucher: true,
    voucher_code: found.code,
    voucher_title: found.title,
    voucher_message:
      found.discount_type === 'PERCENT'
        ? `Voucher ${found.value}% diterapkan.`
        : `Potongan ${formatIDR(discount)} diterapkan.`,
    subtotal_idr: subtotalIdr,
    discount_idr: discount,
    total_idr: total,
    currency: 'IDR',
    is_zero_total: total === 0,
  };
}
