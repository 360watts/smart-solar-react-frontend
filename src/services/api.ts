import { cacheService } from './cacheService';
import { DEFAULT_PAGE_SIZE } from '../app/constants';
import type { MeterUsage } from '../shared/components/SiteDataPanel/types';
import type { HomeToday } from '../shared/components/EnergyFlow/flowModel';

// ─── CT Energy Meter ──────────────────────────────────────────────────────────

/** One gateway event (backend DeviceEvent: data/event, data/diag, offline DIAG lines). */
export interface DeviceEvent {
  id: number;
  event: string;
  payload: Record<string, any>;
  received_at: string;
  device_ts: string | null;
}

export interface CtMeterReading {
  timestamp: string;
  node_id: string;
  voltage_l1: number | null;
  voltage_l2: number | null;
  voltage_l3: number | null;
  current_l1: number | null;
  current_l2: number | null;
  current_l3: number | null;
  frequency_l1: number | null;
  frequency_l2: number | null;
  frequency_l3: number | null;
  active_power_l1: number | null;
  active_power_l2: number | null;
  active_power_l3: number | null;
  active_power_total: number | null;
  reactive_power_l1: number | null;
  reactive_power_l2: number | null;
  reactive_power_l3: number | null;
  reactive_power_total: number | null;
  apparent_power_l1: number | null;
  apparent_power_l2: number | null;
  apparent_power_l3: number | null;
  apparent_power_total: number | null;
  power_factor_l1: number | null;
  power_factor_l2: number | null;
  power_factor_l3: number | null;
  power_factor_total: number | null;
}

// ─── Alerts Analytics ────────────────────────────────────────────────────────

export interface AlertAnalyticsFaultSummary {
  fault_code: string;
  alert_type: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  reason: string;
  total_occurrences: number;
  active_count: number;
  resolved_count: number;
  first_seen: string;
  last_seen: string;
  avg_resolution_seconds: number | null;
}

export interface AlertAnalyticsTimelineEntry {
  fault_code: string;
  severity: 'critical' | 'warning' | 'info';
  count: number;
}

export interface AlertAnalyticsTimelineDay {
  date: string;
  faults: AlertAnalyticsTimelineEntry[];
}

export interface AlertAnalyticsRecentInstance {
  id: number;
  triggered_at: string;
  resolved_at: string | null;
  status: string;
  message: string;
  device_serial: string;
  site_id: string;
}

export interface AlertAnalyticsRuleCatalogueEntry {
  fault_code: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  reason: string;
  cooldown_hours: number | null;
  fix_guidance: string;
}

export interface AlertAnalyticsResponse {
  lookback_days: number;
  fault_summaries: AlertAnalyticsFaultSummary[];
  timeline: AlertAnalyticsTimelineDay[];
  recent_instances: Record<string, AlertAnalyticsRecentInstance[]>;
  rule_catalogue: AlertAnalyticsRuleCatalogueEntry[];
}

// ─── Alert item ───────────────────────────────────────────────────────────────

/** Combined alert item returned by GET /api/alerts/ */
export interface AlertItem {
  id: string;
  type: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  device_id: string;
  device_serial?: string;
  site_id?: string;
  timestamp: string;
  resolved: boolean;
  created_by_username?: string;
  created_at?: string;
  /** false = persistent DB-backed fault alert; true or absent = ephemeral */
  generated?: boolean;
  /** e.g. 'BAT-001', 'GRID-001' — present on fault alerts */
  fault_code?: string;
  /** 'active' | 'acknowledged' | 'resolved' — present on fault alerts */
  status?: 'active' | 'acknowledged' | 'resolved';
  /** AI diagnostic report */
  metadata?: {
    diagnostic?: {
      root_cause: string;
      severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
      recommendation: string;
      llm_model?: string;
      call_duration_ms?: number;
      timestamp?: string;
      parse_error?: string;
    };
  };
}

// ─── Incident item (Phase C /incidents/, /data-quality-gaps/, /uptime/) ───────

export type IncidentCategory =
  | 'hardware' | 'connectivity' | 'data_quality' | 'weather_environmental' | 'maintenance' | 'grid';

export type IncidentStatus = 'active' | 'acknowledged' | 'resolved';

export interface IncidentItem {
  id: number;
  deviceId: number | null;
  deviceSerial: string | null;
  category: IncidentCategory;
  incidentType: string;
  incidentTypeTitle: string;
  severity: 'critical' | 'warning' | 'info';
  status: IncidentStatus;
  tsStart: string;
  tsEnd: string | null;
  durationSeconds: number | null;
  title: string;
  summary: string;
  detectedBy: string;
  evidenceCount: number;
  siteId?: string | null;
  siteName?: string | null;
  /** Latest AI diagnosis, when one has been run. */
  diagnostic?: { root_cause?: string; recommendation?: string } | null;
}

export interface SiteIncidentsResponse {
  count: number;
  limit: number;
  offset: number;
  results: IncidentItem[];
}

function _mapIncidentDict(raw: any): IncidentItem {
  return {
    id: raw.id,
    deviceId: raw.device_id ?? null,
    deviceSerial: raw.device_serial ?? null,
    category: raw.category,
    incidentType: raw.incident_type,
    incidentTypeTitle: raw.incident_type_title,
    severity: raw.severity,
    status: raw.status,
    tsStart: raw.ts_start,
    tsEnd: raw.ts_end ?? null,
    durationSeconds: raw.duration_seconds ?? null,
    title: raw.title,
    summary: raw.summary ?? '',
    detectedBy: raw.detected_by,
    evidenceCount: raw.evidence_count ?? 0,
    siteId: raw.site_id ?? null,
    siteName: raw.site_name ?? null,
    diagnostic: raw.diagnostic ?? null,
  };
}

// ─── Support inquiries (portal Help & Support inbox) ──────────────────────────

export type SupportInquiryCategory = 'account' | 'billing' | 'app' | 'other';
export type SupportInquiryStatus = 'ai_handling' | 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportInquirySeverity = 'critical' | 'warning' | 'info';

export interface SupportInquiryListItem {
  id: number;
  category: SupportInquiryCategory;
  message: string;
  status: SupportInquiryStatus;
  severity: SupportInquirySeverity;
  slaDueAt: string | null;
  slaBreached: boolean;
  createdAt: string;
  updatedAt: string;
  replyCount: number;
  customerName: string;
  customerEmail: string;
}

export interface SupportInquiryReplyItem {
  id: number;
  authorName: string;
  isStaffReply: boolean;
  message: string;
  createdAt: string;
}

export interface SupportInquiryDetail extends Omit<SupportInquiryListItem, 'replyCount'> {
  replies: SupportInquiryReplyItem[];
}

function _mapSupportInquiryListItem(raw: any): SupportInquiryListItem {
  return {
    id: raw.id,
    category: raw.category,
    message: raw.message,
    status: raw.status,
    severity: raw.severity,
    slaDueAt: raw.sla_due_at ?? null,
    slaBreached: raw.sla_breached ?? false,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    replyCount: raw.reply_count ?? 0,
    customerName: raw.customer_name ?? '',
    customerEmail: raw.customer_email ?? '',
  };
}

function _mapSupportInquiryDetail(raw: any): SupportInquiryDetail {
  return {
    id: raw.id,
    category: raw.category,
    message: raw.message,
    status: raw.status,
    severity: raw.severity,
    slaDueAt: raw.sla_due_at ?? null,
    slaBreached: raw.sla_breached ?? false,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    customerName: raw.customer_name ?? '',
    customerEmail: raw.customer_email ?? '',
    replies: (raw.replies || []).map((r: any) => ({
      id: r.id,
      authorName: r.author_name,
      isStaffReply: r.is_staff_reply,
      message: r.message,
      createdAt: r.created_at,
    })),
  };
}

export type BookingStatus = 'pending' | 'scheduled' | 'completed' | 'closed' | 'cancelled';

export interface Technician {
  id: number;
  vendor: number;
  vendor_company?: string;
  name: string;
  phone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceVendor {
  id: number;
  company_name: string;
  technician_name: string;
  phone: string;
  email: string;
  is_active: boolean;
  technicians?: Technician[];
  created_at: string;
  updated_at: string;
}

export interface ServiceBooking {
  id: number;
  booking_number: string;
  customer: number;
  customer_name?: string;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  site: number;
  site_id: string;
  site_name?: string;
  site_latitude?: number | null;
  site_longitude?: number | null;
  issue_category: 'panel' | 'inverter' | 'battery' | 'monitoring' | 'cleaning' | 'other';
  issue_description: string;
  status: BookingStatus;
  preferred_date: string | null;
  preferred_slot: 'morning' | 'afternoon' | '';
  vendor: number | null;
  vendor_company?: string | null;
  vendor_name?: string | null;
  vendor_phone?: string | null;
  // Who's actually showing up for this visit — the assigned roster
  // Technician if one was picked, else the vendor's default contact
  // (vendor_name/vendor_phone). Prefer these two for "who to expect".
  technician: number | null;
  technician_name?: string | null;
  technician_phone?: string | null;
  service_date: string | null;
  service_time: string | null;
  technician_notes: string;
  created_at: string;
  updated_at: string;
}

/** Per-alert result from POST /api/alerts/diagnose-batch/ */
export interface AlertDiagnosticResult {
  alert_id: number;
  fault_code: string;
  device_serial: string | null;
  triggered_at: string | null;
  queue_status?: 'queued' | 'done';
  diagnostic: {
    root_cause: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    recommendation: string;
    llm_model?: string;
    call_duration_ms?: number;
    timestamp?: string;
    parse_error?: string;
  } | null;
}

export interface DiagnoseBatchResponse {
  queued: number;
  skipped: number;
  no_api_key: boolean;
  results: AlertDiagnosticResult[];
}

// ─── Appliance Inventory (Phase 3A) ────────────────────────────────────────

export interface SiteProfile {
  // ── Topology (Gateway Settings) ─────────────────────────────────────────
  inverter_model: string;
  firmware_version: string;
  work_mode: string;
  ct_present: boolean;
  ct_placement: string;
  meter_present: boolean;
  whole_home_backup: boolean;
  topology_type: string;
  zero_export_enabled: boolean;
  grid_charge_enabled: boolean;
  time_of_use_active: boolean;

  // ── Appliances (Appliances tab / CommissioningWizard) ────────────────────
  num_ac_units: number;
  ac_total_capacity_kw: number | null;
  ac_typical_setpoint_c: number | null;
  num_geysers: number;
  geyser_total_capacity_kw: number | null;
  geyser_type: 'instant' | 'storage_tank' | 'solar_backup' | '';
  num_refrigerators: number;
  num_washing_machines: number;
  num_ev_chargers: number;
  ev_type: 'two_wheeler' | 'three_wheeler' | 'four_wheeler' | '';
  ev_typical_charging_capacity_kw: number | null;
  has_water_pump: boolean;
  water_pump_capacity_hp: number | null;
  has_microwave: boolean;
  has_desert_cooler: boolean;
  estimated_household_daily_kwh: number | null;
  appliance_notes: string;
  appliance_inventory_source: 'installation_survey' | 'load_inference' | 'user_reported' | '';

  // ── Inverter circuit counts ──────────────────────────────────────────────
  ac_units_on_inverter: number | null;
  geysers_on_inverter: number | null;
  ev_charger_on_inverter: boolean | null;
  pump_on_inverter: boolean | null;
  ct_load_forecast_enabled: boolean;

  // ── Audit ────────────────────────────────────────────────────────────────
  last_updated?: string;
}


// ── Product Catalog types ──────────────────────────────────────────────────
export type ProductCatalogCategory =
  | 'panels' | 'inverters' | 'batteries'
  | 'dcdb' | 'acdb' | 'mounting' | 'earthing' | 'lightning'
  | 'mc4' | 'wiring' | 'accessories' | 'installation' | 'iot';

export interface ProductCatalogItem {
  id: number;
  category: ProductCatalogCategory;
  brand: string;
  model_name: string;
  specs: Record<string, unknown>;          // {wp, dcr, technology} | {kw, phases, type} | {kwh, chemistry}
  price_per_unit: string;                  // decimal string from DRF
  price_unit: string;                      // 'Wp' | 'nos' | 'kWh'
  display_label: string;                   // computed by backend
  unit_price_per_panel: number;            // price_per_unit × specs.wp (panels only)
  in_stock: boolean;
  stock_notes: string;
  retail_or_pallet: string;
  dealer_name: string;
  dealer_location: string;
  price_updated_on: string | null;
  margin_pct: string;
  gst_pct: string;
  sort_order: number;
  is_active: boolean;
  updated_at: string;
}

// ── Quotation types ────────────────────────────────────────────────────────
export interface QuotationListItem {
  id: number;
  public_id: string;
  quote_number: string;
  revision_number: number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  system_type: string;
  system_kw: string;
  net_investment: string;
  currency: string;
  valid_until: string;
  pdf_status: string;
  is_archived: boolean;
  created_by_name: string;
  sent_at: string | null;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuotationDetail extends QuotationListItem {
  schema_version: number;
  version: number;
  site_address: string;
  snapshot_hash: string;
  form_data: Record<string, unknown>;
  pricing_snapshot: Record<string, unknown>;
  root_quote_number: string | null;
  parent_quote_number: string | null;
  pdf_url: string | null;
  pdf_checksum: string;
  pdf_generated_at: string | null;
  pdf_status_updated_at: string | null;
  notes: string;
  customer: number | null;
  events: QuotationEvent[];
}

export interface QuotationEvent {
  id: number;
  event_type: string;
  actor_name: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'https://api.360watts.com/api';

/** CSRF double-submit token, held in memory (not read from document.cookie).
 * The backend also sets a same-named cookie, but that cookie is host-only on
 * api.360watts.com — the staff frontend runs on a different origin (Vercel),
 * and document.cookie can never read a cookie belonging to another origin's
 * jar regardless of credentials:'include'/SameSite=None (those only control
 * whether the *browser* attaches the cookie to the request, not whether *JS*
 * can read it). The backend now also returns the value in the JSON body of
 * every login/register/refresh response (see api/cookie_auth.py::set_auth_cookies),
 * so we capture it there instead. */
let inMemoryCsrfToken = '';

export function setCsrfToken(token: string | undefined | null): void {
  if (token) inMemoryCsrfToken = token;
}

export function getCsrfToken(): string {
  return inMemoryCsrfToken;
}

/** Save a file by clicking a temporary link; the anchor is attached so Firefox and older Safari honour the click. */
function saveFromUrl(url: string, filename?: string) {
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

class ApiService {
  private refreshTokenPromise: Promise<boolean> | null = null;

  private getAuthHeaders(method: string = 'GET'): HeadersInit {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
      headers['X-CSRFToken'] = getCsrfToken();
    }
    return headers;
  }

  /** Normalize backend error: supports { error }, { detail }, or raw text. */
  private async parseErrorResponse(response: Response): Promise<string> {
    const text = await response.text();
    try {
      const body = JSON.parse(text);
      if (body?.error) return body.error;
      if (body?.detail) return typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      // DRF field-level validation errors: { field: ["msg", ...], ... }
      if (typeof body === 'object' && body !== null) return JSON.stringify(body);
    } catch {
      // ignore
    }
    return text || `API request failed: ${response.status} ${response.statusText}`;
  }

  // Per-endpoint 429 cooldown shared by every caller (pollers, retries, etc.) that routes
  // through request() — without this, each caller's own setInterval keeps retrying into the
  // same throttle window and the backend never gets a chance to recover.
  private throttleCooldowns = new Map<string, number>();

  // Rolling log of every request attempt (sent, cooldown-blocked, or throttled), kept for
  // root-causing 429s — when one hits, we dump the actual request pattern that led to it
  // instead of guessing. Capped so it can't leak memory in a long-lived session.
  private requestLog: { t: number; endpoint: string; method: string; outcome: 'sent' | 'cooldown-blocked' | '429' }[] = [];
  private static readonly REQUEST_LOG_MAX = 200;

  private logRequest(entry: { endpoint: string; method: string; outcome: 'sent' | 'cooldown-blocked' | '429' }) {
    this.requestLog.push({ t: Date.now(), ...entry });
    if (this.requestLog.length > ApiService.REQUEST_LOG_MAX) this.requestLog.shift();
  }

  /** Dumps the request log to the console — call `apiService.debugRequestLog()` from
   * devtools any time, or it auto-fires on every 429 / cooldown-block. */
  debugRequestLog(windowMs = 90_000) {
    const cutoff = Date.now() - windowMs;
    const recent = this.requestLog.filter(r => r.t >= cutoff);
    console.group(`%cAPI request log — last ${windowMs / 1000}s (${recent.length} entries)`, 'color:#F27521;font-weight:bold');
    const first = recent[0]?.t ?? Date.now();
    recent.forEach(r => {
      const dt = ((r.t - first) / 1000).toFixed(2);
      const tag = r.outcome === '429' ? '🔴 429' : r.outcome === 'cooldown-blocked' ? '🟡 blocked' : '🟢 sent';
      console.log(`+${dt}s  ${tag}  ${r.method} ${r.endpoint}`);
    });
    // Surface bursts: any 500ms window with >3 requests is almost certainly the culprit.
    const byHalfSecond = new Map<number, number>();
    recent.forEach(r => {
      const bucket = Math.floor(r.t / 500);
      byHalfSecond.set(bucket, (byHalfSecond.get(bucket) ?? 0) + 1);
    });
    const worst = [...byHalfSecond.entries()].sort((a, b) => b[1] - a[1])[0];
    if (worst && worst[1] > 3) {
      console.warn(`Burst detected: ${worst[1]} requests within the same 500ms window (bucket ${worst[0]}).`);
    }
    console.groupEnd();
  }

  // Identical GETs that overlap in time (Dashboard + site panel both asking for /sites/, a poll tick landing
  // on a manual refresh) share one network call, so they cost one throttle slot instead of several. Only
  // plain GETs: writes, and callers passing their own AbortSignal, always get their own request.
  private inflightGets = new Map<string, Promise<any>>();

  private request(endpoint: string, options: RequestInit = {}): Promise<any> {
    if ((options.method ?? 'GET') !== 'GET' || options.signal) return this._request(endpoint, options);
    const key = endpoint + JSON.stringify(options.headers ?? {});
    const pending = this.inflightGets.get(key);
    if (pending) return pending;
    const p = this._request(endpoint, options).finally(() => this.inflightGets.delete(key));
    this.inflightGets.set(key, p);
    return p;
  }

  private async _request(endpoint: string, options: RequestInit = {}): Promise<any> {
    const method = options.method ?? 'GET';
    // Keyed on path only, not the full querystring — polling with a changing page/search
    // param would otherwise mint a fresh cooldown key every tick and never actually cool down.
    const cooldownKey = endpoint.split('?')[0];
    const cooldownUntil = this.throttleCooldowns.get(cooldownKey);
    if (cooldownUntil && Date.now() < cooldownUntil) {
      this.logRequest({ endpoint, method, outcome: 'cooldown-blocked' });
      console.warn(`[api] blocked by cooldown: ${method} ${endpoint} (${Math.ceil((cooldownUntil - Date.now()) / 1000)}s left)`);
      this.debugRequestLog();
      throw new Error('Request was throttled. Expected available in ' +
        Math.ceil((cooldownUntil - Date.now()) / 1000) + ' seconds.');
    }
    this.logRequest({ endpoint, method, outcome: 'sent' });

    const url = `${API_BASE_URL}${endpoint}`;
    let headers = this.getAuthHeaders(method);

    // Backend request timeout — long enough for cold starts, short enough to fail fast.
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(new DOMException('Server is warming up — please try again in a moment.', 'AbortError')),
      15000,
    );

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: { ...headers, ...options.headers },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (response.status === 401) {
      // Try to refresh token
      const refreshSuccess = await this.refreshToken();
      if (refreshSuccess) {
        // Retry with new token
        headers = this.getAuthHeaders(method);
        const retryController = new AbortController();
        const retryTimeoutId = setTimeout(
          () => retryController.abort(new DOMException('Server is warming up — please try again in a moment.', 'AbortError')),
          12000,
        );
        try {
          response = await fetch(url, {
            ...options,
            credentials: 'include',
            headers: { ...headers, ...options.headers },
            signal: retryController.signal,
          });
        } finally {
          clearTimeout(retryTimeoutId);
        }
      }
    }

    if (response.status === 401) {
      // Refresh failed or not attempted — session cookie is gone/invalid, log out.
      window.location.href = '/login';
      throw new Error('Authentication required');
    }

    if (!response.ok) {
      const message = await this.parseErrorResponse(response);
      // The person's device-operations switch was turned off after they signed in: ask the app to re-read its access list.
      // Matches the backend's machine-readable code, never the message text.
      if (response.status === 403 && (await response.clone().json().catch(() => null))?.code === 'DEVICE_OPS_OFF') window.dispatchEvent(new Event('360w:access-changed'));
      if (response.status === 429) {
        const retryAfterHeader = Number(response.headers.get('Retry-After'));
        const match = message.match(/(\d+)\s*seconds?/i);
        const waitSeconds = retryAfterHeader || (match ? Number(match[1]) : 10);
        this.throttleCooldowns.set(cooldownKey, Date.now() + (waitSeconds + 1) * 1000);
        this.logRequest({ endpoint, method, outcome: '429' });
        console.error(`[api] 429 THROTTLED: ${method} ${endpoint} — retry in ${waitSeconds}s`);
        this.debugRequestLog();
      }
      throw new Error(message);
    }

    if (response.status === 204) return null;
    return response.json();
  }

  /** Public so callers outside this class (e.g. AiChat.tsx's own streaming
   * fetch, which can't go through request() since it needs the raw
   * ReadableStream reader) can retry a 401 the same way request() does,
   * instead of re-implementing refresh logic that drifts out of sync. */
  async refreshToken(): Promise<boolean> {
    // Singleton: if a refresh is already in flight, all callers share the same promise.
    // This prevents refresh token rotation failures when Promise.all fires multiple
    // simultaneous 401s — without this each caller would consume the rotated token.
    if (this.refreshTokenPromise) return this.refreshTokenPromise;
    this.refreshTokenPromise = this._doRefreshToken().finally(() => {
      this.refreshTokenPromise = null;
    });
    return this.refreshTokenPromise!;
  }

  private async _doRefreshToken(): Promise<boolean> {
    // Refresh token lives in an httpOnly cookie — the backend reads it from
    // there when the body doesn't carry one (see TokenRefreshView.post).
    try {
      const response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        setCsrfToken(data?.csrf_token);
      }
      return response.ok;
    } catch (error) {
      console.error('Token refresh failed:', error);
    }
    return false;
  }

  /** Returns null when none exists (404) — UI treats that as "no config / global mode". */
  async getConfiguration(): Promise<any> {
    try {
      return await this.request('/config/');
    } catch (err: any) {
      if (err?.status === 404 || err?.message?.includes('404')) return null;
      throw err;
    }
  }

  invalidateAlertsCache(): void {
    cacheService.clear('alerts_manage');
  }

  // Incident (Phase C/D) → AlertItem shape, for consumers not yet migrated to
  // the native IncidentItem type (MobileAlerts.tsx, Dashboard.tsx, Devices.tsx).
  // Backed by /incidents/*, not the removed
  // /api/alerts/* shim.
  private _incidentToAlertItem(inc: any): AlertItem {
    return {
      id: String(inc.id),
      type: inc.incident_type ?? '',
      severity: inc.severity,
      message: inc.summary || inc.title || '',
      // Must be the numeric device PK, not the serial — Dashboard.tsx's
      // activeAlerts filter does parseInt(a.device_id) to match against a
      // site's real numeric device IDs. A serial here silently corrupts that
      // match: JS parseInt() only reads the leading digit run and stops at
      // the first non-digit char, so e.g. parseInt('47DFE039E911') === 47 —
      // any incident for a device whose serial happens to start with digits
      // matching another device's real numeric ID gets misattributed to
      // whatever site that other device is on. Confirmed live: incidents for
      // device 47DFE039E911 (site coim_001) were rendering under coim_002,
      // because coim_002 has an unrelated device with the real numeric id 47.
      device_id: inc.device_id != null ? String(inc.device_id) : '',
      device_serial: inc.device_serial ?? undefined,
      timestamp: inc.ts_start ?? '',
      resolved: inc.status === 'resolved',
      generated: false,
      fault_code: inc.incident_type ?? undefined,
      status: inc.status,
    };
  }

  async getAlerts(): Promise<AlertItem[]> {
    const cacheKey = 'alerts_manage';
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const raw = await this.request('/incidents/');
    const data: AlertItem[] = (raw.results || []).map((inc: any) => this._incidentToAlertItem(inc));

    cacheService.set(cacheKey, data, 5 * 60 * 1000);
    return data;
  }


  async getSiteIncidents(
    siteId: string,
    opts?: { limit?: number; offset?: number; category?: IncidentCategory; status?: IncidentStatus },
  ): Promise<SiteIncidentsResponse> {
    const params = new URLSearchParams();
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.offset) params.set('offset', String(opts.offset));
    if (opts?.category) params.set('category', opts.category);
    if (opts?.status) params.set('status', opts.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const raw = await this.request(`/sites/${encodeURIComponent(siteId)}/incidents/${qs}`);
    return {
      count: raw.count,
      limit: raw.limit,
      offset: raw.offset,
      results: (raw.results || []).map(_mapIncidentDict),
    };
  }

  // Fleet-wide incidents, backed by GET /api/incidents/ (Incident-native;
  // replaces the old Alert-shaped /alerts/manage/ shim removed in Phase D Task 11).
  async getIncidents(opts?: { limit?: number; offset?: number; category?: IncidentCategory; status?: IncidentStatus }): Promise<SiteIncidentsResponse> {
    const params = new URLSearchParams();
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.offset) params.set('offset', String(opts.offset));
    if (opts?.category) params.set('category', opts.category);
    if (opts?.status) params.set('status', opts.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const raw = await this.request(`/incidents/${qs}`);
    return {
      count: raw.count,
      limit: raw.limit,
      offset: raw.offset,
      results: (raw.results || []).map(_mapIncidentDict),
    };
  }

  async acknowledgeIncident(incidentId: number): Promise<IncidentItem> {
    const raw = await this.request(`/incidents/${incidentId}/acknowledge/`, { method: 'POST' });
    return _mapIncidentDict(raw);
  }

  async resolveIncident(incidentId: number): Promise<IncidentItem> {
    const raw = await this.request(`/incidents/${incidentId}/resolve/`, { method: 'POST' });
    return _mapIncidentDict(raw);
  }

  // GET /support-inquiries/ is staff-aware server-side (returns every
  // inquiry, not just the caller's own) when the authenticated user is
  // staff — same list endpoint the customer portal calls, per
  // api/views/support.py::support_inquiry_create_or_list.
  async getSupportInquiries(opts?: { status?: SupportInquiryStatus; category?: SupportInquiryCategory }): Promise<SupportInquiryListItem[]> {
    const params = new URLSearchParams();
    if (opts?.status) params.set('status', opts.status);
    if (opts?.category) params.set('category', opts.category);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const raw: any[] = await this.request(`/support-inquiries/${qs}`);
    return raw.map(_mapSupportInquiryListItem);
  }

  async getSupportInquiry(inquiryId: number): Promise<SupportInquiryDetail> {
    const raw = await this.request(`/support-inquiries/${inquiryId}/`);
    return _mapSupportInquiryDetail(raw);
  }

  async replySupportInquiry(inquiryId: number, message: string): Promise<SupportInquiryDetail> {
    const raw = await this.request(`/support-inquiries/${inquiryId}/reply/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
    return _mapSupportInquiryDetail(raw);
  }

  async setSupportInquiryStatus(inquiryId: number, status: SupportInquiryStatus): Promise<SupportInquiryListItem> {
    const raw = await this.request(`/support-inquiries/${inquiryId}/status/`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    return _mapSupportInquiryListItem(raw);
  }

  async setSupportInquirySeverity(inquiryId: number, severity: SupportInquirySeverity): Promise<SupportInquiryListItem> {
    const raw = await this.request(`/support-inquiries/${inquiryId}/severity/`, {
      method: 'POST',
      body: JSON.stringify({ severity }),
    });
    return _mapSupportInquiryListItem(raw);
  }

  async getSiteDataQualityGaps(siteId: string, start: string, end: string): Promise<Array<{
    tsStart: string; tsEnd: string; category: IncidentCategory; incidentType: string; severity: string;
  }>> {
    const params = new URLSearchParams({ start, end });
    const raw: any[] = await this.request(`/sites/${encodeURIComponent(siteId)}/data-quality-gaps/?${params.toString()}`);
    return raw.map(g => ({
      tsStart: g.ts_start, tsEnd: g.ts_end, category: g.category, incidentType: g.incident_type, severity: g.severity,
    }));
  }

  async getSiteUptime(siteId: string, days = 30): Promise<{
    rollingAvgUptimePct: number | null;
    dailyScores: Array<{ reportDate: string; uptimePct: number; totalExpectedSlots: number; impactedSlots: number; impactedSlotsByCategory: Record<string, number> }>;
  }> {
    const raw = await this.request(`/sites/${encodeURIComponent(siteId)}/uptime/?days=${days}`);
    return {
      rollingAvgUptimePct: raw.rolling_avg_uptime_pct,
      dailyScores: (raw.daily_scores || []).map((s: any) => ({
        reportDate: s.report_date, uptimePct: s.uptime_pct,
        totalExpectedSlots: s.total_expected_slots, impactedSlots: s.impacted_slots,
        impactedSlotsByCategory: s.impacted_slots_by_category || {},
      })),
    };
  }

  async diagnoseBatch(): Promise<DiagnoseBatchResponse> {
    return this.request('/incidents/diagnose-batch/', { method: 'POST' });
  }

  async getSystemHealth(): Promise<any> {
    const cacheKey = 'system_health';
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const data = await this.request('/health/');
    cacheService.set(cacheKey, data, 5 * 60 * 1000);
    return data;
  }

  async getTelemetryBufferStats(): Promise<any> {
    const cacheKey = 'telemetry_buffer_stats';
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const data = await this.request('/telemetry-buffer/stats/');
    cacheService.set(cacheKey, data, 30 * 1000); // 30s TTL
    return data;
  }

  async getUserById(id: number): Promise<any> {
    const data = await this.request(`/users/?id=${id}&page_size=1`);
    const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
    return results[0] ?? null;
  }

  async getUsers(search?: string, page = 1, pageSize = DEFAULT_PAGE_SIZE): Promise<any> {
    const cacheKey = `users_${search || 'all'}_${page}_${pageSize}`;
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const params = new URLSearchParams();
    if (search) params.set('search', search);
    params.set('page', String(page));
    params.set('page_size', String(pageSize));
    const data = await this.request(`/users/?${params.toString()}`);
    cacheService.set(cacheKey, data, 5 * 60 * 1000);
    return data;
  }

  async createUser(userData: any): Promise<any> {
    const result = await this.request('/users/', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
    cacheService.clearPattern(/^users_/);
    return result;
  }

  async checkContactAvailable(field: 'email' | 'phone', value: string): Promise<{ available: boolean; field: string }> {
    const param = field === 'email' ? `email=${encodeURIComponent(value)}` : `phone=${encodeURIComponent(value)}`;
    return this.request(`/auth/check-contact/?${param}`);
  }

  /** `extra` holds the Employees page's sort and filters (backend employees_list). */
  async getEmployees(search?: string, page = 1, pageSize = DEFAULT_PAGE_SIZE, role?: string, extra: EmployeeFilters = {}): Promise<any> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (role) params.set('role', role);
    if (extra.ordering) params.set('ordering', extra.ordering);
    if (extra.team?.length) params.set('team', extra.team.join(','));
    if (extra.site) params.set('site', extra.site);
    if (extra.deviceOps != null) params.set('device_ops', String(extra.deviceOps));
    if (extra.isActive != null) params.set('is_active', String(extra.isActive));
    if (extra.employment?.length) params.set('status', extra.employment.join(','));
    params.set('page', String(page));
    params.set('page_size', String(pageSize));
    const cacheKey = `employees_${params.toString()}`;
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;
    const data = await this.request(`/employees/?${params.toString()}`);
    cacheService.set(cacheKey, data, 5 * 60 * 1000);
    return data;
  }

  // Header counts for the Employees page views (page_size=1 reads just `count`).
  async getEmployeeRoleCounts(): Promise<{ all: number; admin: number; employee: number; viewer: number; inactive: number }> {
    const one = async (extra: Record<string, string> = {}): Promise<number> => {
      const params = new URLSearchParams({ page: '1', page_size: '1', ...extra });
      const data = await this.request(`/employees/?${params.toString()}`);
      return data?.count ?? 0;
    };
    const [all, admin, employee, viewer, inactive] = await Promise.all([
      one(), one({ role: 'admin' }), one({ role: 'employee' }), one({ role: 'viewer' }), one({ is_active: 'false' }),
    ]);
    return { all, admin, employee, viewer, inactive };
  }

  /** One person's device operations, for the Employees page popup (admin only). */
  async getEmployeeOperations(id: number, days = 30): Promise<MyOperations> {
    return this.request(`/employees/${id}/operations/?days=${days}`);
  }

  async createEmployee(employeeData: any): Promise<any> {
    const result = await this.request('/employees/', {
      method: 'POST',
      body: JSON.stringify(employeeData),
    });
    cacheService.clearPattern(/^users_/);
    cacheService.clearPattern(/^employees_/);
    return result;
  }

  async updateEmployee(id: number, data: any): Promise<any> {
    const result = await this.request(`/employees/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^users_/);
    cacheService.clearPattern(/^employees_/);
    return result;
  }

  async deleteEmployee(id: number): Promise<any> {
    const result = await this.request(`/employees/${id}/`, {
      method: 'DELETE',
    });
    cacheService.clearPattern(/^users_/);
    cacheService.clearPattern(/^employees_/);
    return result;
  }
  
  async getUserDevices(userId: number): Promise<any[]> {
    return this.request(`/users/${userId}/devices/`);
  }

  async getUserSite(userId: number): Promise<any> {
    return this.request(`/users/${userId}/site/`);
  }

  async createUserSite(userId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/users/${userId}/site/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateUserSite(userId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/users/${userId}/site/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getDeviceSite(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/site/`);
  }

  async createDeviceSite(deviceId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/devices/${deviceId}/site/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateDeviceSite(deviceId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/devices/${deviceId}/site/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Smart device sub-metering (EV charger, CT clamps, etc.)
  async getEVPlugLatest(siteId: string): Promise<{ power_w: number | null; current_a: number | null; voltage_v: number | null; energy_kwh: number | null; switch_on: boolean | null; timestamp: string } | null> {
    try {
      const cacheKey = `ev_plug_${siteId}`;
      const cached = cacheService.get(cacheKey);
      if (cached) return cached;
      const data = await this.request(`/sites/${siteId}/ev-plug/latest/`);
      cacheService.set(cacheKey, data, 55 * 1000); // 55-second cache, same as telemetry
      return data;
    } catch (error) {
      // 404 = no EV charger configured for this site, expected for most sites
      const msg = error instanceof Error ? error.message : '';
      if (!msg || msg.includes('404') || msg.toLowerCase().includes('ev charger')) return null;
      console.warn('getEVPlugLatest error:', error);
      return null;
    }
  }

  async getSmartDevices(siteId: string): Promise<any[]> {
    try {
      // Unlike getSiteTelemetry/getPhaseLoad, this had no cache/dedup at all — two
      // callers firing within the same tick (e.g. StrictMode's double mount-effect
      // invoke in dev) produced two genuine concurrent network requests.
      const data = await cacheService.dedup(`smart_devices_${siteId}`, () => this.request(`/sites/${siteId}/smart-devices/`), 30 * 1000);
      return data ?? [];
    } catch (error) {
      console.warn('getSmartDevices error:', error);
      return [];
    }
  }

  async getSmartDeviceReadings(deviceId: number, hours: number = 24): Promise<{ timestamp: string; power_w: number | null }[]> {
    try {
      const data = await this.request(`/smart-devices/${deviceId}/readings/?hours=${hours}`);
      return data ?? [];
    } catch (error) {
      console.warn('getSmartDeviceReadings error:', error);
      return [];
    }
  }

  async createSmartDevice(siteId: string, data: Record<string, unknown>): Promise<any> {
    const result = await this.request(`/sites/${siteId}/smart-devices/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    cacheService.clear(`smart_devices_${siteId}`);
    return result;
  }

  /** Tuya devices on the cloud project, each flagged `already_registered` for this site. */
  async getTuyaCloudDevices(siteId: string): Promise<Array<{
    id: string; name: string; product_name?: string; category?: string;
    online?: boolean; icon?: string; already_registered: boolean;
  }>> {
    const data = await this.request(`/sites/${siteId}/tuya-cloud-devices/`);
    return Array.isArray(data) ? data : [];
  }

  async updateSmartDevice(deviceId: number, data: Record<string, unknown>): Promise<any> {
    const result = await this.request(`/smart-devices/${deviceId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^smart_devices_/);
    return result;
  }

  async deleteSmartDevice(deviceId: number): Promise<any> {
    const result = await this.request(`/smart-devices/${deviceId}/`, {
      method: 'DELETE',
    });
    cacheService.clearPattern(/^smart_devices_/);
    return result;
  }

  async getCircuitLines(siteId: string): Promise<any[]> {
    try {
      const data = await this.request(`/sites/${siteId}/circuit-lines/`);
      return data ?? [];
    } catch (error) {
      console.warn('getCircuitLines error:', error);
      return [];
    }
  }

  async createCircuitLine(siteId: string, data: Record<string, unknown>): Promise<any> {
    return this.request(`/sites/${siteId}/circuit-lines/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCircuitLine(siteId: string, lineId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/sites/${siteId}/circuit-lines/${lineId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteCircuitLine(siteId: string, lineId: number): Promise<any> {
    return this.request(`/sites/${siteId}/circuit-lines/${lineId}/`, {
      method: 'DELETE',
    });
  }

  async getLatestEnergyMeter(siteId: string): Promise<CtMeterReading | null> {
    try {
      return await cacheService.dedup(`energy_meter_latest_${siteId}`, () => this.request(`/sites/${siteId}/energy-meter/latest/`), 15 * 1000);
    } catch {
      return null;
    }
  }

  async getEnergyMeterHistory(siteId: string, params: { start_date: string; end_date: string; aggregate?: '5min' | '15min' }): Promise<any[]> {
    const query = new URLSearchParams({ start_date: params.start_date, end_date: params.end_date });
    if (params.aggregate) query.append('aggregate', params.aggregate);
    try {
      return await this.request(`/sites/${siteId}/energy-meter/history/?${query.toString()}`);
    } catch {
      return [];
    }
  }

  // Viewer home: everything the signed-in viewer was given, one call. Throws so the page can offer a retry.
  async getAccessSummary(): Promise<AccessSummary> {
    return this.request('/me/access-summary/');
  }

  // Viewer site page, Events tab: incidents + operations at one site, newest first. Throws so the tab can offer a retry.
  async getSiteEvents(siteId: string, days = 7): Promise<SiteEvents> {
    return this.request(`/sites/${encodeURIComponent(siteId)}/events/?days=${days}`);
  }

  // History tab: one IST day of whole-home 15-min slots / whole-home daily totals. 5-min cache: toggling is instant.
  async getHouseholdDay(siteId: string, date: string): Promise<HouseholdDay> {
    return cacheService.dedup(`household_day_${siteId}_${date}`,
      () => this.request(`/sites/${encodeURIComponent(siteId)}/household/day/?date=${date}`), 5 * 60 * 1000);
  }

  async getHouseholdDaily(siteId: string, start: string, end: string): Promise<HouseholdDaily> {
    return cacheService.dedup(`household_daily_${siteId}_${start}_${end}`,
      () => this.request(`/sites/${encodeURIComponent(siteId)}/household/daily/?start=${start}&end=${end}`), 5 * 60 * 1000);
  }

  // Viewer Profile: operations the signed-in person ran, newest first (max 200). Throws so the page can offer a retry.
  async getMyOperations(days = 30): Promise<MyOperations> {
    return this.request(`/me/operations/?days=${days}`);
  }

  // Usage tab for meter-only sites: one call, everything computed server-side. Throws on failure so the tab can offer a retry.
  async getMeterUsage(siteId: string, opts?: { fresh?: boolean }): Promise<MeterUsage> {
    const key = `meter_usage_${siteId}`;
    if (opts?.fresh) cacheService.clear(key); // the tab's own 30 s poll must not be served the 30 s cache
    return cacheService.dedup(key, () => this.request(`/sites/${siteId}/meter-usage/`), 30 * 1000);
  }

  // DynamoDB site data
  async getSiteTelemetry(siteId: string, params?: { start_date?: string; end_date?: string; days?: number; aggregate?: 'none' | '5min' | '15min' }): Promise<any[]> {
    const query = new URLSearchParams();
    if (params?.start_date) query.append('start_date', params.start_date);
    if (params?.end_date) query.append('end_date', params.end_date);
    if (params?.days) query.append('days', params.days.toString());
    if (params?.aggregate) query.append('aggregate', params.aggregate);
    const url = `/sites/${siteId}/telemetry/${query.toString() ? '?' + query.toString() : ''}`;
    // 55-second TTL: slightly under the 60-second auto-refresh interval so the
    // next poll always fetches fresh data rather than hitting a same-age cache.
    // Round end_date to the nearest 5s for the cache key only (not the request itself) —
    // React StrictMode double-invokes mount effects in dev, firing this twice a few ms
    // apart with a millisecond-precision `now`, which produced two different cache keys
    // and defeated dedup entirely.
    const roundedEnd = params?.end_date
      ? new Date(Math.round(new Date(params.end_date).getTime() / 5000) * 5000).toISOString()
      : '';
    const cacheKey = `telemetry_${siteId}_${params?.start_date ?? ''}_${roundedEnd}_${params?.days ?? ''}_${params?.aggregate ?? ''}`;
    return cacheService.dedup(cacheKey, () => this.request(url), 55 * 1000);
  }

  /**
   * 6am–6am solar-day energy totals, computed backend-side as a delta of the
   * inverter's lifetime (never-resetting) counters — correct across the
   * midnight boundary, unlike the inverter's own *_today_kwh registers
   * (reset at IST midnight, wrong 00:00–06:00) or a naive midnight-midnight sum.
   */
  async getEnergySummaryCombined(siteId: string): Promise<{ summary?: { today?: Record<string, number>; weekly?: Record<string, number>; monthly?: Record<string, number> } } | null> {
    const cacheKey = `energy_summary_combined_${siteId}`;
    return cacheService.dedup(cacheKey, () => this.request(`/sites/${siteId}/energy-summary/?combined=true`), 55 * 1000);
  }

  /**
   * Historical telemetry from S3 (older than DynamoDB's 7-day TTL window).
   * S3 path: telemetry_csv/{site_id}/{YYYY}/{MM}/{DD}/{HH}/data.csv
   * Returns same shape as getSiteTelemetry.
   */
  async getSiteHistory(siteId: string, params: { start_date: string; end_date: string; aggregate?: '5min' | '15min' }): Promise<any[]> {
    const query = new URLSearchParams({ start_date: params.start_date, end_date: params.end_date });
    if (params.aggregate) query.append('aggregate', params.aggregate);
    const cacheKey = `history_${siteId}_${query.toString()}`;
    return cacheService.dedup(cacheKey, () => this.request(`/sites/${siteId}/history/?${query.toString()}`), 5 * 60 * 1000);
  }

  async getSiteForecast(siteId: string, params?: { date?: string; start_date?: string; end_date?: string }): Promise<any[]> {
    const query = new URLSearchParams();
    if (params?.date) query.append('date', params.date);
    if (params?.start_date) query.append('start_date', params.start_date);
    if (params?.end_date) query.append('end_date', params.end_date);
    const url = `/sites/${siteId}/forecast/${query.toString() ? '?' + query.toString() : ''}`;
    // 15-minute TTL: scheduler refreshes forecast every 15 min, so this is the ideal cache window
    const cacheKey = `forecast_${siteId}_${query.toString()}`;
    return cacheService.dedup(cacheKey, () => this.request(url), 15 * 60 * 1000);
  }

  /**
   * Returns { current: WeatherObs | null, hourly_forecast: WeatherFcst[] }
   *   current.obs_timestamp    — ISO UTC of the observation
   *   current.ghi_wm2          — global horizontal irradiance (W/m²)
   *   current.temperature_c    — air temperature (°C)
   *   current.humidity_pct     — relative humidity (%)
   *   current.wind_speed_ms    — wind speed (m/s)
   *   current.cloud_cover_pct  — cloud cover (%)
   *   hourly_forecast[n].forecast_for — ISO UTC of the forecast slot
   *   hourly_forecast[n].ghi_wm2 …   — same fields as current
   */
  async getSiteWeather(siteId: string): Promise<{ current: any | null; hourly_forecast: any[] } | null> {
    // 15-minute TTL: weather data refreshes at the same cadence as the forecast scheduler
    const cacheKey = `weather_${siteId}`;
    return cacheService.dedup(cacheKey, () => this.request(`/sites/${siteId}/weather/`), 15 * 60 * 1000);
  }

  async getStaffOverview(siteId: string): Promise<{ realtime: any; alerts: any[]; weather: any; smart_devices: any[]; energy_meter_latest: CtMeterReading | null; energy_summary_today: Record<string, number> | null; meter_only?: boolean; has_meter?: boolean; home_today?: HomeToday | null } | null> {
    // 15-second TTL: backend fragment-caches at 15s for realtime, so this passthrough is safe
    const cacheKey = `staff_overview_${siteId}`;
    try {
      const response = await cacheService.dedup(cacheKey, () => this.request(`/sites/${siteId}/staff-overview/`), 15 * 1000);
      if (response?.data) {
        return response.data;
      }
      return null;
    } catch (error) {
      console.warn('getStaffOverview error:', error);
      return null;
    }
  }

  async getPhaseLoad(siteId: string, hours: number = 24, aggregate: string = 'hourly'): Promise<any[]> {
    const enc = encodeURIComponent(siteId);
    const cacheKey = `phase_load_${siteId}_${hours}_${aggregate}`;
    // dedup (not a plain get/set check) — React StrictMode double-invokes the effect
    // that calls this on mount with identical params; a plain cache check lets both
    // fire before either resolves and populates it, so this needs to share the
    // in-flight promise.
    return cacheService.dedup(cacheKey, () => this.request(`/sites/${enc}/phase-load/?hours=${hours}&aggregate=${aggregate}`), 5 * 60 * 1000);
  }

  async getForecastAccuracy(siteId: string, days: number = 30): Promise<any> {
    const enc = encodeURIComponent(siteId);
    return cacheService.dedup(`forecast_accuracy_${siteId}_${days}`, () => this.request(`/sites/${enc}/forecast-accuracy/?days=${days}`), 30 * 60 * 1000);
  }

  /** lead: which stored run the vs-actual line shows per past slot: latest | 1h | 6h | day (backend LOAD_LEADS). */
  async getLoadForecastAccuracy(siteId: string, days: number = 30, lead: string = 'latest', line: 'inverter' | 'grid' = 'inverter'): Promise<any> {
    const enc = encodeURIComponent(siteId);
    // grid: meter actual + 7-day median forecast; the inverter key stays as it was (refreshVsActualData clears it)
    const grid = line === 'grid';
    return cacheService.dedup(`load_forecast_accuracy_${siteId}_${days}_${lead}${grid ? '_grid' : ''}`, () => this.request(`/sites/${enc}/load-forecast-accuracy/?days=${days}&lead=${encodeURIComponent(lead)}${grid ? '&line=grid' : ''}`), 30 * 60 * 1000);
  }

  async getLoadForecast(siteId: string, days: number = 2): Promise<any[]> {
    const enc = encodeURIComponent(siteId);
    return cacheService.dedup(`load_forecast_${siteId}_${days}`, () => this.request(`/sites/${enc}/load-forecast/?days=${days}`), 2 * 60 * 1000);
  }

  async getWeatherAccuracy(siteId: string, days: number = 7): Promise<any> {
    const enc = encodeURIComponent(siteId);
    return cacheService.dedup(`weather_accuracy_${siteId}_${days}`, () => this.request(`/sites/${enc}/weather-accuracy/?days=${days}`), 30 * 60 * 1000);
  }

  async updateUser(userId: number, data: any): Promise<any> {
    const result = await this.request(`/users/${userId}/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^users_/);
    cacheService.clearPattern(/^employees_/);
    return result;
  }

  async deleteUser(userId: number): Promise<any> {
    const result = await this.request(`/users/${userId}/`, {
      method: 'DELETE',
    });
    cacheService.clearPattern(/^users_/);
    return result;
  }

  async activateUser(userId: number): Promise<any> {
    const result = await this.request(`/users/${userId}/activate/`, {
      method: 'POST',
    });
    cacheService.clearPattern(/^users_/);
    return result;
  }

  // Profile Management (for current logged-in user)
  async getProfile(): Promise<any> {
    return this.request('/profile/');
  }

  async updateProfile(data: any): Promise<any> {
    return this.request('/profile/', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async uploadProfilePicture(file: File): Promise<any> {
    const formData = new FormData();
    formData.append('avatar', file);

    // Don't use this.request() for FormData because it adds JSON Content-Type
    const url = `${API_BASE_URL}/profile-picture/`;
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRFToken': getCsrfToken() },
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async getPresets(search?: string, page?: number, pageSize?: number): Promise<any> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (page !== undefined) {
      params.set('page', String(page));
      params.set('page_size', String(pageSize ?? DEFAULT_PAGE_SIZE));
    }
    const qs = params.toString();
    const cacheKey = `presets_${qs || 'all'}`;
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const data = await this.request(`/presets/${qs ? `?${qs}` : ''}`);
    cacheService.set(cacheKey, data, 30 * 60 * 1000); // 30 minutes
    return data;
  }

  async getPresetFresh(configId: string): Promise<any> {
    // Bypass cache — used when we need the real current version (e.g. after a config bump)
    cacheService.clearPattern(new RegExp(`^presets_search=${configId}`));
    const params = new URLSearchParams({ search: configId });
    const data = await this.request(`/presets/?${params}`);
    return data;
  }

  async createPreset(data: any): Promise<any> {
    const result = await this.request('/presets/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^presets_/);
    return result;
  }

  async updatePreset(id: number, data: any): Promise<any> {
    const result = await this.request(`/presets/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^presets_/);
    return result;
  }

  async deletePreset(id: number): Promise<any> {
    const result = await this.request(`/presets/${id}/`, {
      method: 'DELETE',
    });
    cacheService.clearPattern(/^presets_/);
    return result;
  }

  async getGlobalSlaves(search?: string, page?: number, pageSize?: number): Promise<any> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (page !== undefined) {
      params.set('page', String(page));
      params.set('page_size', String(pageSize ?? DEFAULT_PAGE_SIZE));
    }
    const qs = params.toString();
    return this.request(`/slaves/${qs ? `?${qs}` : ''}`);
  }

  async createGlobalSlave(slaveData: any): Promise<any> {
    return this.request('/slaves/', {
      method: 'POST',
      body: JSON.stringify(slaveData),
    });
  }

  async updateGlobalSlave(slaveId: number, slaveData: any): Promise<any> {
    return this.request(`/slaves/${slaveId}/`, {
      method: 'PUT',
      body: JSON.stringify(slaveData),
    });
  }

  async deleteGlobalSlave(slaveId: number): Promise<any> {
    return this.request(`/slaves/${slaveId}/`, {
      method: 'DELETE',
    });
  }

  async getSitesList(opts?: { includeInactive?: boolean }): Promise<any[]> {
    const q = opts?.includeInactive ? '?include_inactive=1' : '';
    return this.request(`/sites/${q}`);
  }

  /** Operational sites only (commissioning + active) unless staff passes includeInactive. */
  async getAllSites(): Promise<any[]> {
    return this.getSitesList();
  }

  async getSiteStaffDetail(siteId: string): Promise<any> {
    const enc = encodeURIComponent(siteId);
    return this.request(`/sites/${enc}/detail/`);
  }

  async getNextSiteId(): Promise<{ site_id: string }> {
    return this.request('/sites/next-id/');
  }

  async createSiteStaff(data: Record<string, unknown>): Promise<any> {
    const result = await this.request('/sites/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  async patchSiteStaff(siteId: string, data: Record<string, unknown>): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  async siteLifecycle(siteId: string, toStatus: string): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/lifecycle/`, {
      method: 'POST',
      body: JSON.stringify({ to_status: toStatus }),
    });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  async siteAttachDevice(siteId: string, devicePk: number): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/devices/${devicePk}/attach/`, { method: 'POST' });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  // ─── Site Profile (topology + appliances + circuit) ─────────────────────
  // Single endpoint: GET/PATCH /api/sites/<id>/profile/
  // Callers send only the fields they own — Gateway Settings sends topology fields,
  // Appliances tab sends appliance/circuit fields, CommissioningWizard sends appliances.

  async getSiteProfile(siteId: string): Promise<SiteProfile> {
    const enc = encodeURIComponent(siteId);
    return this.request(`/sites/${enc}/profile/`);
  }

  async updateSiteProfile(
    siteId: string,
    data: Partial<SiteProfile>
  ): Promise<SiteProfile> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/profile/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    cacheService.clearPattern(/^sites/);
    return result;
  }

  async siteDetachDevice(siteId: string, devicePk: number): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/devices/${devicePk}/detach/`, { method: 'POST' });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  async siteMoveDevice(siteId: string, devicePk: number, fromSiteId: string): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/devices/${devicePk}/move/`, {
      method: 'POST',
      body: JSON.stringify({ from_site_id: fromSiteId }),
    });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
    return result;
  }

  // Sets/clears which device this device's energy-meter reading mirrors (e.g. a
  // gateway relaying the same CT meter its RS-485 bus also reaches). Pass
  // mirrorsDevicePk: null to clear. Auto-linked by the backend for the
  // unambiguous 1-gateway/1-meter case — this is the manual override for sites
  // with zero or multiple energy meters.
  async siteSetDeviceMirror(
    siteId: string,
    devicePk: number,
    mirrorsDevicePk: number | null,
    mirrorsNodeId?: string,
  ): Promise<any> {
    const enc = encodeURIComponent(siteId);
    const result = await this.request(`/sites/${enc}/devices/${devicePk}/mirror/`, {
      method: 'POST',
      body: JSON.stringify({ mirrors_device_pk: mirrorsDevicePk, mirrors_node_id: mirrorsNodeId ?? '' }),
    });
    cacheService.clearPattern(/^sites/);
    return result;
  }

  async deleteSite(siteId: string): Promise<void> {
    const enc = encodeURIComponent(siteId);
    await this.request(`/sites/${enc}/`, {
      method: 'DELETE',
    });
    cacheService.clearPattern(/^sites/);
    cacheService.clearPattern(/^telemetry_/);
  }

  // Equipment
  // Viewer-readable (site_gateway_status, viewer_ro): the site's own devices with online state.
  async getSiteGatewayStatus(siteId: string): Promise<{ devices?: {
    device_id: number; device_type: string; serial: string; is_online: boolean; last_heartbeat: string | null;
    firmware_version?: string | null; connectivity_type?: string | null; signal_strength_dbm?: number | null;
  }[] }> {
    return this.request(`/sites/${encodeURIComponent(siteId)}/gateway-status/`);
  }

  async getSiteEquipment(siteId: string): Promise<{ inverters: any[]; batteries: any[]; panels: any[] }> {
    return this.request(`/sites/${siteId}/equipment/`);
  }

  async createInverter(siteId: string, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/inverters/`, { method: 'POST', body: JSON.stringify(data) });
  }
  async updateInverter(siteId: string, pk: number, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/inverters/${pk}/`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async deleteInverter(siteId: string, pk: number): Promise<any> {
    return this.request(`/sites/${siteId}/inverters/${pk}/`, { method: 'DELETE' });
  }

  async createBattery(siteId: string, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/batteries/`, { method: 'POST', body: JSON.stringify(data) });
  }
  async updateBattery(siteId: string, pk: number, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/batteries/${pk}/`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async deleteBattery(siteId: string, pk: number): Promise<any> {
    return this.request(`/sites/${siteId}/batteries/${pk}/`, { method: 'DELETE' });
  }

  async createPanel(siteId: string, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/panels/`, { method: 'POST', body: JSON.stringify(data) });
  }
  async updatePanel(siteId: string, pk: number, data: any): Promise<any> {
    return this.request(`/sites/${siteId}/panels/${pk}/`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async deletePanel(siteId: string, pk: number): Promise<any> {
    return this.request(`/sites/${siteId}/panels/${pk}/`, { method: 'DELETE' });
  }

  async getDevices(search?: string, page: number = 1, pageSize: number = DEFAULT_PAGE_SIZE,
    filters: { state?: string; deviceType?: string } = {}): Promise<any> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (filters.state) params.append('state', filters.state);
    if (filters.deviceType) params.append('device_type', filters.deviceType);
    params.append('page', page.toString());
    params.append('page_size', pageSize.toString());
    
    const queryString = params.toString();
    return this.request(`/devices/?${queryString}`);
  }

  async createDevice(deviceData: any): Promise<any> {
    return this.request('/devices/', {
      method: 'POST',
      body: JSON.stringify(deviceData),
    });
  }

  async createDeviceClaim(hwId?: string, expiresInHours?: number): Promise<any> {
    return this.request('/devices/claims/', {
      method: 'POST',
      body: JSON.stringify({ ...(hwId ? { hwId } : {}), ...(expiresInHours ? { expiresInHours } : {}) }),
    });
  }

  async getDeviceClaims(hwId?: string): Promise<any> {
    const queryString = hwId ? `?hwId=${encodeURIComponent(hwId)}` : '';
    return this.request(`/devices/claims/${queryString}`);
  }

  async revokeDeviceClaim(claimId: number): Promise<any> {
    return this.request(`/devices/claims/${claimId}/`, { method: 'DELETE' });
  }

  async getArchivedDevices(search?: string, deviceType?: 'gateway' | 'energy_meter'): Promise<any> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (deviceType) params.append('device_type', deviceType);
    const queryString = params.toString();
    return this.request(`/devices/archived/${queryString ? `?${queryString}` : ''}`);
  }

  async restoreDevice(deviceSerial: string): Promise<any> {
    return this.request('/devices/', {
      method: 'POST',
      body: JSON.stringify({ device_serial: deviceSerial }),
    });
  }

  /** Permanently delete a single archived device. Irreversible — admin-only on the backend. */
  async hardDeleteArchivedDevice(deviceId: number): Promise<any> {
    return this.request(`/devices/archived/${deviceId}/hard-delete/`, { method: 'DELETE' });
  }

  /** Permanently delete multiple archived devices. Each id is processed independently server-side. */
  async hardDeleteArchivedDevicesBulk(deviceIds: number[]): Promise<any> {
    return this.request('/devices/archived/hard-delete-bulk/', {
      method: 'POST',
      body: JSON.stringify({ device_ids: deviceIds }),
    });
  }

  async updateDevice(deviceId: number, data: any): Promise<any> {
    return this.request(`/devices/${deviceId}/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getDevice(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/`);
  }

  async patchDevice(deviceId: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/devices/${deviceId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteDevice(deviceId: number, options?: {
    revoke_iot?: boolean;
    delete_config?: boolean;
    delete_alerts?: boolean;
    delete_logs?: boolean;
  }): Promise<any> {
    return this.request(`/devices/${deviceId}/`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options ?? {}),
    });
  }

  /** EM26 one-shot calibration; returns the device with meter_calibration_status 'pending'. */
  async calibrateMeter(deviceId: number, body: { mode: 'single' | 'three'; v: number[]; i: number[] }): Promise<any> {
    return this.request(`/devices/${deviceId}/meter/calibrate/`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async rebootDevice(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/reboot/`, {
      method: 'POST',
    });
  }

  async hardResetDevice(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/hard-reset/`, {
      method: 'POST',
    });
  }

  async muteDeviceAlerts(deviceId: number, hours: number | null): Promise<any> {
    const body = hours === null ? { indefinite: true } : { hours };
    return this.request(`/devices/${deviceId}/mute-alerts/`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async unmuteDeviceAlerts(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/unmute-alerts/`, {
      method: 'DELETE',
    });
  }

  async getDeviceLogFiles(deviceId: number, limit = 20, offset = 0, start?: string, end?: string): Promise<any> {
    let url = `/devices/${deviceId}/logs/files/?limit=${limit}&offset=${offset}`;
    if (start) url += `&start=${encodeURIComponent(start)}`;
    if (end) url += `&end=${encodeURIComponent(end)}`;
    return this.request(url);
  }

  async bulkDownloadLogFiles(deviceId: number, start?: string, end?: string): Promise<void> {
    let url = `${API_BASE_URL}/devices/${deviceId}/logs/files/bulk-download/`;
    const params: string[] = [];
    if (start) params.push(`start=${encodeURIComponent(start)}`);
    if (end) params.push(`end=${encodeURIComponent(end)}`);
    if (params.length) url += `?${params.join('&')}`;
    const response = await fetch(url, { headers: this.getAuthHeaders(), credentials: 'include' });
    if (!response.ok) {
      const text = await response.text();
      // The backend answers {"error": "..."}; keep just the sentence so screens can show it (e.g. "Narrow the date range").
      let message = text;
      try { message = JSON.parse(text).error || text; } catch { /* not JSON */ }
      throw new Error(message || `Bulk download failed: ${response.status}`);
    }
    // ponytail: the whole file is buffered in the browser (up to the backend's 1 GiB cap); stream to disk if that proves too heavy.
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `logs_${deviceId}.txt`;
    const objUrl = URL.createObjectURL(blob);
    saveFromUrl(objUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);
  }

  async getDeviceLogFileDownloadUrl(deviceId: number, fileId: number): Promise<{ url: string; filename: string }> {
    return this.request(`/devices/${deviceId}/logs/files/${fileId}/download/`);
  }

  /** Fetch a log file's presigned URL and save it. Not window.open: that comes after an await, which popup blockers refuse. */
  async downloadDeviceLogFile(deviceId: number, fileId: number): Promise<void> {
    const { url, filename } = await this.getDeviceLogFileDownloadUrl(deviceId, fileId);
    saveFromUrl(url, filename);
  }

  async getDeviceLogFileContent(deviceId: number, fileId: number): Promise<string> {
    const url = `${API_BASE_URL}/devices/${deviceId}/logs/files/${fileId}/content/`;
    const response = await fetch(url, { headers: this.getAuthHeaders(), credentials: 'include' });
    if (!response.ok) throw new Error(`Failed to fetch log content: ${response.status}`);
    return response.text();
  }

  async scanDeviceLogFiles(deviceId: number, date: string): Promise<{
    date: string;
    files_scanned: number;
    total_errors: number;
    total_warnings: number;
    results: { filename: string; errors: { line: number; text: string }[]; warnings: { line: number; text: string }[]; fetch_error?: boolean }[];
  }> {
    return this.request(`/devices/${deviceId}/logs/files/scan/?date=${date}`);
  }


  async getRegisterCoverage(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/register-coverage/`);
  }


  async toggleDeviceLogs(deviceId: number, enabled: boolean): Promise<any> {
    return this.request(`/devices/${deviceId}/logs/toggle/`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  }

  /** One device's own readings (status, latest, 5-min history), with or without a site. */
  // ── Analytics page (admin) — backend docs/superpowers/specs/2026-12-09-technical-analytics-design.md ──
  private analyticsQuery(scope: { siteId?: string; deviceId?: number }, start?: string, end?: string): string {
    const q = new URLSearchParams();
    if (scope.deviceId != null) q.set('device_id', String(scope.deviceId));
    else if (scope.siteId) q.set('site_id', scope.siteId);
    if (start) q.set('start', start);
    if (end) q.set('end', end);
    return q.toString();
  }

  async getAnalyticsDevices(scope: { siteId?: string; deviceId?: number }, start?: string, end?: string): Promise<any> {
    return this.request(`/analytics/devices/?${this.analyticsQuery(scope, start, end)}`);
  }

  async getAnalyticsDeviceDetail(deviceId: number, start?: string, end?: string): Promise<any> {
    return this.request(`/analytics/devices/${deviceId}/detail/?${this.analyticsQuery({}, start, end)}`);
  }

  async getAnalyticsElectrical(scope: { siteId?: string; deviceId?: number }, start?: string, end?: string): Promise<any> {
    return this.request(`/analytics/electrical/?${this.analyticsQuery(scope, start, end)}`);
  }

  async getDailyReports(siteId: string): Promise<{ reports: { date: string; has_narrative: boolean; headline: string | null }[] }> {
    return this.request(`/analytics/daily-reports/?site_id=${encodeURIComponent(siteId)}`);
  }

  async getDailyReport(siteId: string, date: string): Promise<any> {
    return this.request(`/analytics/daily-reports/${encodeURIComponent(siteId)}/${date}/`);
  }

  async getDeviceDashboard(deviceId: number, hours = 24): Promise<any> {
    return this.request(`/devices/${deviceId}/dashboard/?hours=${hours}`);
  }

  /** Overview mode of the device dashboard: exact series for <= 8 keys at one detail level, plus reporting stats. */
  async getDeviceSeries(deviceId: number, hours: number, detail: string, keys: string[]): Promise<any> {
    const q = new URLSearchParams({ hours: String(hours), detail, keys: keys.join(',') });
    return this.request(`/devices/${deviceId}/dashboard/?${q}`);
  }

  /** Raw readings newest first; `before` pages older. */
  async getDeviceReadings(deviceId: number, opts: { before?: string; limit?: number } = {}): Promise<any> {
    const q = new URLSearchParams({ limit: String(opts.limit ?? 100) });
    if (opts.before) q.set('before', opts.before);
    return this.request(`/devices/${deviceId}/readings/?${q}`);
  }

  async getReadingPacket(deviceId: number, readingId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/readings/${readingId}/packet/`);
  }

  async getDeviceOperations(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/operations/`);
  }

  async getDeviceEvents(deviceId: number, limit = 100): Promise<{ results: DeviceEvent[] }> {
    return this.request(`/devices/${deviceId}/events/?limit=${limit}`);
  }

  async setDeviceApn(deviceId: number, data: { apn: string; user?: string; password?: string }): Promise<any> {
    return this.request(`/devices/${deviceId}/apn/`, { method: 'POST', body: JSON.stringify(data) });
  }

  async runDeviceDiagnostics(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/diagnostics/`, { method: 'POST' });
  }

  /** Raw-storage-only debug mode: the device's data is kept raw and the dashboard stops updating until it ends. */
  async setDeviceTelemetryDebug(deviceId: number, body: { hours?: number; indefinite?: boolean }): Promise<any> {
    return this.request(`/devices/${deviceId}/telemetry-debug/`, { method: 'POST', body: JSON.stringify(body) });
  }

  async clearDeviceTelemetryDebug(deviceId: number): Promise<any> {
    return this.request(`/devices/${deviceId}/telemetry-debug/clear/`, { method: 'POST' });
  }

  async setDeviceAutoReboot(deviceId: number, enabled: boolean): Promise<any> {
    return this.request(`/devices/${deviceId}/auto-reboot/`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
  }

  async deleteDevicesBulk(deviceIds: number[], options?: {
    revoke_iot?: boolean;
    delete_config?: boolean;
    delete_alerts?: boolean;
    delete_logs?: boolean;
  }): Promise<any> {
    return this.request(`/devices/delete-bulk/`, {
      method: 'POST',
      body: JSON.stringify({ device_ids: deviceIds, ...(options ?? {}) }),
    });
  }

  async getSlaves(configId: string): Promise<any[]> {
    return this.request(`/presets/${configId}/slaves/`);
  }

  async createSlave(configId: string, slaveData: any): Promise<any> {
    return this.request(`/presets/${configId}/slaves/`, {
      method: 'POST',
      body: JSON.stringify(slaveData),
    });
  }

  async updateSlave(configId: string, slaveId: number, slaveData: any): Promise<any> {
    return this.request(`/presets/${configId}/slaves/${slaveId}/`, {
      method: 'PUT',
      body: JSON.stringify(slaveData),
    });
  }

  async deleteSlave(configId: string, slaveId: number): Promise<any> {
    return this.request(`/presets/${configId}/slaves/${slaveId}/`, {
      method: 'DELETE',
    });
  }

  async addSlavesToPreset(configId: string, slaveIds: number[]): Promise<any> {
    return this.request(`/presets/${configId}/slaves/attach/`, {
      method: 'POST',
      body: JSON.stringify({ slave_ids: slaveIds }),
    });
  }

  async detachSlaveFromPreset(configId: string, slaveId: number): Promise<any> {
    return this.request(`/presets/${configId}/slaves/${slaveId}/detach/`, {
      method: 'POST',
    });
  }

  // OTA (Over-The-Air) Update Endpoints
  async getFirmwareVersions(activeOnly: boolean = true): Promise<any> {
    const params = new URLSearchParams();
    params.append('active', activeOnly.toString());
    return this.request(`/ota/firmware/?${params.toString()}`);
  }

  async uploadFirmwareVersion(formData: FormData, onProgress?: (pct: number) => void): Promise<any> {
    const url = `${API_BASE_URL}/ota/firmware/create/`;

    // Same 401 handling as request(): refresh the session once and resend before giving up.
    const send = (retry: boolean) => new Promise<any>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-CSRFToken', getCsrfToken());

      if (onProgress) {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
        });
      }

      xhr.onload = async () => {
        if (xhr.status === 401) {
          if (retry && await this.refreshToken()) return send(false).then(resolve, reject);
          window.location.href = '/login';
          return reject(new Error('Authentication required'));
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          return reject(new Error(`Upload failed: ${xhr.status} - ${xhr.responseText}`));
        }
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error('Invalid response from server'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(formData);
    });
    return send(true);
  }

  async updateFirmwareVersion(firmwareId: number, data: any): Promise<any> {
    return this.request(`/ota/firmware/${firmwareId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteFirmwareVersion(firmwareId: number): Promise<any> {
    return this.request(`/ota/firmware/${firmwareId}/delete/`, {
      method: 'DELETE',
    });
  }

  async getDeviceUpdateLogs(deviceId: string): Promise<any> {
    return this.request(`/ota/devices/${deviceId}/logs`);
  }

  async getOTAConfig(): Promise<any> {
    return this.request(`/ota/config/`);
  }

  async updateOTAConfig(config: any): Promise<any> {
    return this.request(`/ota/config/update/`, {
      method: 'PATCH',
      body: JSON.stringify(config),
    });
  }

  async getOTAHealth(): Promise<any> {
    return this.request(`/ota/health/`);
  }

  async triggerRollback(deviceSerial: string, notes?: string): Promise<any> {
    return this.request(`/ota/updates/rollback/`, {
      method: 'POST',
      body: JSON.stringify({
        device_serial: deviceSerial,
        notes: notes || ''
      }),
    });
  }

  async triggerSingleUpdate(deviceSerial: string, firmwareId: number, notes?: string): Promise<any> {
    return this.request(`/ota/updates/single/`, {
      method: 'POST',
      body: JSON.stringify({ device_serial: deviceSerial, firmware_id: firmwareId, notes: notes || '' }),
    });
  }

  async deployFirmware(firmwareId: number, deviceSerials: string[], notes?: string): Promise<any> {
    return this.request(`/ota/updates/multiple/`, {
      method: 'POST',
      body: JSON.stringify({
        firmware_id: firmwareId,
        device_serials: deviceSerials,
        notes: notes || ''
      }),
    });
  }

  async listTargetedUpdates(): Promise<any> {
    return this.request(`/ota/updates/`);
  }

  async getOTADevices(): Promise<any[]> {
    return this.request(`/ota/devices/status/`);
  }

  /** Stop the pending update on chosen devices; they stay on what they run now. */
  async stopDeviceUpdates(deviceSerials: string[]): Promise<{ stopped: string[] }> {
    return this.request(`/ota/updates/stop-devices/`, { method: 'POST', body: JSON.stringify({ device_serials: deviceSerials }) });
  }

  /** Clear a device's failed attempt so its next check-in tries again at once. */
  async retryDeviceUpdate(deviceSerial: string): Promise<any> {
    return this.request(`/ota/devices/${encodeURIComponent(deviceSerial)}/logs/reset/`, { method: 'POST' });
  }

  async cancelTargetedUpdate(updateId: number): Promise<any> {
    return this.request(`/ota/updates/${updateId}/cancel/`, { method: 'POST' });
  }

  async getTargetedUpdate(updateId: number): Promise<any> {
    return this.request(`/ota/updates/${updateId}/`);
  }

  async getAlertsAnalytics(days = 90, device?: string, site?: string): Promise<AlertAnalyticsResponse> {
    const params = new URLSearchParams({ days: String(days) });
    if (device) params.set('device', device);
    if (site) params.set('site', site);
    return this.request(`/incidents/analytics/?${params}`);
  }

  async getServiceBookings(status?: BookingStatus): Promise<ServiceBooking[]> {
    const params = status ? `?status=${status}` : '';
    return this.request(`/bookings/all/${params}`);
  }

  async assignVendor(
    bookingId: number,
    vendorId: number,
    serviceDate: string,
    serviceTime: string,
    technicianId?: number | null,
    mode: 'assign' | 'reassign' = 'assign',
  ): Promise<ServiceBooking> {
    return this.request(`/bookings/${bookingId}/${mode}/`, {
      method: 'POST',
      body: JSON.stringify({
        vendor_id: vendorId,
        service_date: serviceDate,
        service_time: serviceTime,
        ...(technicianId ? { technician_id: technicianId } : {}),
      }),
    });
  }

  async updateBookingStatus(
    bookingId: number,
    nextStatus: 'completed' | 'closed',
    technicianNotes?: string,
  ): Promise<ServiceBooking> {
    return this.request(`/bookings/${bookingId}/status/`, {
      method: 'POST',
      body: JSON.stringify({ status: nextStatus, technician_notes: technicianNotes ?? '' }),
    });
  }

  async getServiceVendors(): Promise<ServiceVendor[]> {
    return this.request('/service-vendors/');
  }

  async createServiceVendor(vendor: {
    company_name: string;
    technician_name: string;
    phone: string;
    email?: string;
  }): Promise<ServiceVendor> {
    return this.request('/service-vendors/', { method: 'POST', body: JSON.stringify(vendor) });
  }

  async getTechnicians(vendorId?: number): Promise<Technician[]> {
    const params = vendorId ? `?vendor=${vendorId}` : '';
    return this.request(`/technicians/${params}`);
  }

  async createTechnician(technician: { vendor: number; name: string; phone: string }): Promise<Technician> {
    return this.request('/technicians/', { method: 'POST', body: JSON.stringify(technician) });
  }

  async getFleetHealthReport(reportIdOrDate?: string | number | null): Promise<any> {
    const params = new URLSearchParams();
    if (reportIdOrDate) {
      if (typeof reportIdOrDate === 'number') {
        params.set('report_id', String(reportIdOrDate));
      } else {
        params.set('date', reportIdOrDate);
      }
    }
    const query = params.toString() ? `?${params}` : '';
    return this.request(`/fleet-health/daily-report/${query}`);
  }

  // ─── Teams ──────────────────────────────────────────────────────────────────

  async getTeams(): Promise<{ results: any[]; count?: number; total_pages?: number }> {
    return this.request('/teams/');
  }

  async createTeam(data: { name: string; slug?: string; description?: string }): Promise<any> {
    return this.request('/teams/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTeam(id: number, data: { name?: string; slug?: string; description?: string; is_active?: boolean }): Promise<any> {
    return this.request(`/teams/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTeam(id: number): Promise<any> {
    return this.request(`/teams/${id}/`, {
      method: 'DELETE',
    });
  }

  async getEquipmentPrices(): Promise<any[]> {
    return this.request('/equipment-prices/');
  }

  async createEquipmentPrice(data: Record<string, unknown>): Promise<any> {
    return this.request('/equipment-prices/', { method: 'POST', body: JSON.stringify(data) });
  }

  async updateEquipmentPrice(id: number, data: Record<string, unknown>): Promise<any> {
    return this.request(`/equipment-prices/${id}/`, { method: 'PUT', body: JSON.stringify(data) });
  }

  async deleteEquipmentPrice(id: number): Promise<void> {
    return this.request(`/equipment-prices/${id}/`, { method: 'DELETE' });
  }

  // ── Product Catalog ────────────────────────────────────────────────────────

  // Every BoM row with a catalog category mounts its own picker, and Option A / Option B
  // both cover the same categories — without this, the same category was being fetched
  // repeatedly in parallel (worse: every bulk row-array replace in Step 3 remounts every
  // picker in that table, refiring all of them again). Cache by category so concurrent/
  // repeat requests share one in-flight fetch instead of hitting the network again.
  private productCatalogCache = new Map<string, Promise<ProductCatalogItem[]>>();

  async getProductCatalog(category?: ProductCatalogCategory): Promise<ProductCatalogItem[]> {
    const cacheKey = category ?? '__all__';
    const cached = this.productCatalogCache.get(cacheKey);
    if (cached) return cached;
    const url = category ? `/product-catalog/?category=${category}` : '/product-catalog/';
    const promise = this.request(url).catch((err: unknown) => {
      this.productCatalogCache.delete(cacheKey);
      throw err;
    });
    this.productCatalogCache.set(cacheKey, promise);
    return promise;
  }

  async createProductCatalogItem(data: Partial<ProductCatalogItem>): Promise<ProductCatalogItem> {
    return this.request('/product-catalog/', { method: 'POST', body: JSON.stringify(data) });
  }

  async updateProductCatalogItem(id: number, data: Partial<ProductCatalogItem>): Promise<ProductCatalogItem> {
    return this.request(`/product-catalog/${id}/`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  async deleteProductCatalogItem(id: number): Promise<void> {
    return this.request(`/product-catalog/${id}/`, { method: 'DELETE' });
  }

  // ── Quotation API ──────────────────────────────────────────────────────────

  async listQuotations(params?: {
    status?: string;
    customer_name?: string;
    search?: string;
    page?: number;
    /** Only quotes sent 3+ days ago with no answer. */
    follow_up?: boolean;
  }): Promise<{
    results: QuotationListItem[]; total: number; page: number; page_size: number; total_pages: number; next_cursor: string | null;
    // Aggregated across every status matching the current search/customer_name filters
    // (not narrowed by `status`, and not paginated) — the real pipeline breakdown,
    // independent of which page or status filter the list itself is currently on.
    stats: Record<string, { count: number; value: number }>;
    /** Sent 3+ days ago with no answer, same search scope as stats. */
    follow_up: { count: number; value: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.customer_name) qs.set('customer_name', params.customer_name);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.follow_up) qs.set('follow_up', '1');
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return this.request(`/v1/quotations/${query}`);
  }

  async deleteQuotation(publicId: string): Promise<void> {
    await this.archiveQuotation(publicId);
  }

  async createQuotation(data: Record<string, unknown>, idempotencyKey?: string): Promise<QuotationDetail> {
    const headers: Record<string, string> = {};
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    return this.request('/v1/quotations/', {
      method: 'POST',
      body: JSON.stringify(data),
      headers,
    });
  }

  async getQuotation(publicId: string): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/`);
  }

  async patchQuotation(publicId: string, data: Record<string, unknown>): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async sendQuotation(publicId: string, data: { delivery_method: string; recipient_contact?: string; message?: string }): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/send/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async acceptQuotation(publicId: string, data?: { notes?: string }): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/accept/`, {
      method: 'POST',
      body: JSON.stringify(data ?? {}),
    });
  }

  async rejectQuotation(publicId: string, data: { reason: string }): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/reject/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async reviseQuotation(publicId: string, data: Record<string, unknown>, idempotencyKey?: string): Promise<QuotationDetail> {
    const headers: Record<string, string> = {};
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    return this.request(`/v1/quotations/${publicId}/revise/`, {
      method: 'POST',
      body: JSON.stringify(data),
      headers,
    });
  }

  async extendQuotationValidity(publicId: string, data: { valid_until: string }): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/extend-validity/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async archiveQuotation(publicId: string): Promise<QuotationDetail> {
    return this.request(`/v1/quotations/${publicId}/archive/`, { method: 'POST', body: '{}' });
  }

  async getQuotationPdf(publicId: string): Promise<{ pdf_status: string; pdf_url: string | null; pdf_generated_at: string | null }> {
    return this.request(`/v1/quotations/${publicId}/pdf/`);
  }

  async requestQuotationPdf(publicId: string): Promise<{ detail: string; pdf_status: string }> {
    return this.request(`/v1/quotations/${publicId}/pdf/`, { method: 'POST', body: '{}' });
  }

  async getQuotationEvents(publicId: string): Promise<QuotationEvent[]> {
    return this.request(`/v1/quotations/${publicId}/events/`);
  }

  // Password management
  async changePassword(data: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{ message: string; access_token: string }> {
    return this.request('/profile/change-password/', { method: 'PUT', body: JSON.stringify(data) });
  }

  async requestPasswordResetOTP(data: { email: string }): Promise<{ message: string; expires_in_seconds: number }> {
    return this.request('/auth/password/request-otp/', { method: 'POST', body: JSON.stringify(data) });
  }

  async verifyPasswordResetOTP(data: { email: string; otp: string }): Promise<{ reset_token: string; expires_in_seconds: number }> {
    return this.request('/auth/password/verify-otp/', { method: 'POST', body: JSON.stringify(data) });
  }

  async resetPassword(data: { reset_token: string; new_password: string; confirm_password: string }): Promise<{ message: string; login_url: string }> {
    return this.request('/auth/password/reset/', { method: 'POST', body: JSON.stringify(data) });
  }

  async verifyEmail(data: { email: string; otp: string }): Promise<{ access: string; refresh: string; user: any }> {
    return this.request('/auth/verify-email/', { method: 'POST', body: JSON.stringify(data) });
  }

  async resendVerificationEmail(data: { email: string }): Promise<{ message: string }> {
    return this.request('/auth/resend-verification/', { method: 'POST', body: JSON.stringify(data) });
  }

  async getSiteHardwareHealth(siteId: string, days = 7): Promise<HardwareHealthData> {
    return this.request(`/sites/${siteId}/hardware-health/?days=${days}`);
  }

  async getSiteSavings(siteId: string): Promise<SiteSavingsData> {
    const res = await this.request(`/sites/${siteId}/savings/latest/`);
    return res.data ?? res;
  }

  async getBillingConfig(siteId: string): Promise<BillingConfig> {
    const res = await this.request(`/sites/${siteId}/savings/config/`);
    return res.config;
  }

  async updateBillingConfig(siteId: string, payload: BillingConfigPayload): Promise<any> {
    return this.request(`/sites/${siteId}/savings/config/`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async updateSavingsRecord(siteId: string, payload: UpdateSavingsRecordPayload): Promise<SiteSavingsData> {
    const res = await this.request(`/sites/${siteId}/savings/record/`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data ?? res;
  }

  /** "Bill received, fetch now": one forced bill-service call for the site, then fresh figures. */
  async fetchBillNow(siteId: string): Promise<{ result: Record<string, any>; data: SiteSavingsData }> {
    return this.request(`/sites/${siteId}/savings/fetch-bill/`, { method: 'POST' });
  }
}

export const apiService = new ApiService();

// Dev convenience: `apiService.debugRequestLog()` from devtools any time, without an import.
if (import.meta.env.DEV) {
  (window as any).apiService = apiService;
}

// ─── Savings & ROI ───────────────────────────────────────────────────────────

export interface SiteSavingsData {
  id: number;
  electricityBill: {
    amount: number;
    period: string;
    billingMonths: number;
    status: string;
    /** Copied by staff from the official TANGEDCO bill; all null until entered. */
    discom?: {
      readingDate: string | null;
      importKwh: number | null;
      exportKwh: number | null;
      closingBankedKwh: number | null;
    };
  };
  consumption: {
    totalUnitsWithoutSolar: number;
    loadUnits: number;
    solarUnits: number;
    ebImportUnits: number;
    ebExportUnits: number;
    evUnits: number;
    /** 'bill' | 'whole_house' | 'inverter_ev': where totalUnitsWithoutSolar came from */
    basis?: string;
  };
  billingAnchor?: string | null;
  energyWallet?: {
    balanceKwh: number;
    projectedBalanceKwh: number;
    projectedFromBill?: boolean;
  };
  savings: {
    billWithoutSolar: number;
    savingsAmount: number;
    savingsPercentage: number;
  };
  investment: {
    upfrontAmount: number;
    savedAmount: number;
    paybackPercentage: number;
    remainingInvestment: number;
    monthsToBreakEven: number;
    breakEvenDate: string;
    upfrontSource?: 'staff' | 'quotation' | 'placeholder';
    breakEvenNote?: string | null;
    breakEvenStatus?: 'projected' | 'estimate_pending' | 'not_within_25_years' | 'paid_back' | 'needs_cost' | 'linear' | 'unknown';
    // Seasonal projection (backend plan 2026-12-07); null when the straight line is used.
    confidence?: 'high' | 'medium' | 'low' | null;
    projection?: BreakEvenProjection | null;
  };
}

export interface BreakEvenProjection {
  breakEvenDate: string | null;
  earlyBreakEvenDate: string | null;
  lateBreakEvenDate: string | null;
  confidence: 'high' | 'medium' | 'low';
  basis: string;
  nextYearSavings: number;   // the next 12 months (6 cycles), projected
}

export interface PreSolarBill { period: string; units: number }

export interface QuotationSummary { quote_number: string; status: string; system_kw: number; net_investment: number }

export interface BillingConfig {
  billing_anchor: string | null;
  tariff_plan_version: string;
  quotation: (QuotationSummary & { readings: number }) | null;
  quotation_candidates: QuotationSummary[];
  pre_solar_bills: PreSolarBill[];
  running_cost_per_year: number;
  subsidy_pending_amount: number | null;
  subsidy_expected_on: string | null;
  subsidy_assumed_on?: string | null;   // installation + 90 days, used when no date is entered
}

export interface BillingConfigPayload {
  billing_anchor?: string;
  quotation?: string | null;
  pre_solar_bills?: PreSolarBill[];
  running_cost_per_year?: number | null;
  subsidy_pending_amount?: number | null;
  subsidy_expected_on?: string | null;
}

export interface UpdateSavingsRecordPayload {
  eb_bill_amount?: number | null;
  upfront_investment?: number;
  payment_status?: string;
  wallet_balance_kwh?: number;
  bill_reading_date?: string | null;
  bill_import_kwh?: number | null;
  bill_export_kwh?: number | null;
  bill_closing_banked_kwh?: number | null;
}

// ─── Hardware Health ──────────────────────────────────────────────────────────

export interface ComponentHealth {
  type: string;
  health_score: number;
  status: 0 | 1 | 2;
  age: string;
  specs: string[];
  details: Record<string, string>;
  efficiency: number;
  warranty: string;
  alert: string | null;
  catalog_specs?: Record<string, any>; // ProductCatalog specs (dimensions, features, etc)
}

export interface HardwareHealthData {
  overall_score: number;
  overall_status: 0 | 1 | 2;
  inverter: ComponentHealth;
  battery: ComponentHealth;
  solar_panel: ComponentHealth;
  installation: {
    system_size: string;
    installed_date: string;
    installer_name: string;
  };
  maintenance_tips: Array<{ icon: string; description: string; frequency: string }>;
  last_updated: string;
}

// ─── Viewer home (/me/access-summary/) ────────────────────────────────────────

export interface AccessDevice {
  device_id: number;
  device_type: 'gateway' | 'energy_meter';
  serial: string;
  firmware_version: string | null;
  site_id: string | null;
  is_online: boolean;
  last_reading_at: string | null;
  /** 48 half-hour cells, oldest first. */
  coverage: Array<'full' | 'partial' | 'empty'>;
}

export interface AccessSite {
  site_id: string;
  display_name: string;
  devices_total: number;
  devices_sending: number;
  latest_incident: { title: string; severity: string; opened_at: string } | null;
}

export interface SiteEvent {
  at: string;
  kind: 'incident' | 'operation';
  title: string;
  severity: string | null;
  status: string | null;
  actor: { id: number; name: string } | null;
  device_id: number | null;
  serial: string | null;
  ended?: string | null; // incidents: when it cleared (null while open)
}

export interface SiteEvents { days: number; events: SiteEvent[] }

// History tab (backend api/services/household_history.py). kW per 15-min slot, kWh per IST day.
// from_* = what reached the home (they add up to home); bought = everything taken from the utility (also battery top-up).
export interface HouseSlot {
  ts: string; whole_home: boolean;
  pv_kw: number | null; home_kw: number | null; from_solar_kw: number | null; from_battery_kw: number | null;
  from_grid_kw: number | null; bought_kw: number | null; solar_to_battery_kw: number | null; exported_kw: number | null;
  inverter_kw: number | null; grid_board_kw: number | null; inv_out_kw: number | null; soc: number | null;
}
export interface HouseholdDay { date: string; parts: string[]; whole_home: boolean; note: string | null; reason?: string; slots: HouseSlot[] }
export interface HouseDay {
  date: string; source: '5min' | 'daily_table'; whole_home: boolean; coverage: number | null;
  pv_kwh: number | null; home_kwh: number | null; from_solar_kwh: number | null; from_battery_kwh: number | null;
  from_grid_kwh: number | null; bought_kwh: number | null; solar_to_battery_kwh: number | null; exported_kwh: number | null;
  soc_min: number | null; soc_max: number | null;
}
export interface HouseholdDaily { start: string; end: string; parts: string[]; note: string | null; days: HouseDay[] }

export interface MyOperation {
  at: string;
  op: string;
  action: string;
  device_id: number;
  serial: string | null;
  site_id: string | null;
  values: Record<string, unknown>;
}

export interface MyOperations { days: number; rows: MyOperation[] }

/** Employees list sort + filters (GET /employees/). `ordering`: name|role|team|sign_in|last_active|joined, '-' for descending. */
export interface EmployeeFilters {
  ordering?: string;
  team?: number[];
  site?: string;
  deviceOps?: boolean;
  isActive?: boolean;
  employment?: string[];
}

export interface AccessSummary {
  devices: AccessDevice[];
  sites: AccessSite[];
}
