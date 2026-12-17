/**
 * Meter settings inside the Edit Device modal (EM26 energy meters only).
 *
 * - Telemetry interval: a plain form value; the modal sends it with Save Changes.
 * - Calibration: a one-shot action with its own button and confirm dialog, never part of Save.
 *   The meter samples the live load against the references, so a known load must be on.
 *   Status (pending / confirmed / failed) comes from the backend; while pending we poll.
 * Scenarios: docs/test-scenarios/meter-controls.md
 */
import React, { useEffect, useRef, useState } from 'react';
import { apiService } from '../../services/api';
import { ConfirmDialog, useTokens } from './siteHardware/ui';

// Keep in sync with smart-solar-django-backend api/services/em26.py (EM26 spec v2.7.0).
export const CAL_V = [180, 270] as const;
export const CAL_I = [0.5, 100] as const;  // meter refuses references under 0.5 A (EM26 v3.0.1+)
export const INTERVAL_S = [1, 3600] as const;
export const DEFAULT_ONLINE_S = 2;   // meter default when no interval is set
export const DEFAULT_OFFLINE_S = 5;
// Hard reset on a meter sends `e-mem`: it keeps the cloud certificate but erases everything else stored on it.
export const METER_RESET_TEXT = "This erases the meter's Wi-Fi, calibration, energy totals and the readings it stored while offline. It keeps its cloud certificate. If it can't rejoin Wi-Fi, someone on site has to set it up again from its setup hotspot. Only do this if an engineer asked you to.";
const POLL_MS = 10_000;
const POLL_MAX = 30; // 5 minutes, same as the backend's confirmation timeout

export interface MeterFields {
  id: number;
  is_online?: boolean;
  meter_publish_interval_ms?: number | null;
  meter_offline_interval_ms?: number | null;
  meter_interval_confirmed_at?: string | null;
  meter_calibration?: { mode?: string; v1?: number; v2?: number; v3?: number; i1?: number; i2?: number; i3?: number;
    requested_at?: string; requested_by?: string } | null;
  meter_calibration_status?: 'pending' | 'confirmed' | 'failed' | null;
  meter_calibration_confirmed_at?: string | null;
  // V1 gateway with a UART meter only (null/absent on EM26): 2-minute means, keys v1..v3, i1..i3.
  meter_live?: Record<string, number | null> | null;
}

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const inRange = (x: number, [lo, hi]: readonly [number, number]) => Number.isFinite(x) && x >= lo && x <= hi;

export default function MeterSettingsSection({ device, isDark, intervalMs, onIntervalChange, offlineMs, onOfflineChange, canCalibrate }: {
  device: MeterFields;
  isDark: boolean;
  intervalMs: number | null | undefined;
  onIntervalChange: (ms: number | null) => void;
  offlineMs?: number | null;
  onOfflineChange?: (ms: number | null) => void;  // omit to hide the offline interval
  canCalibrate: boolean;
}) {
  const t = useTokens(isDark);
  const [mode, setMode] = useState<'single' | 'three' | 'current'>('single');
  const uart = !!device.meter_live;  // empty = don't calibrate that value
  const [v, setV] = useState(uart ? ['', '', ''] : ['230', '230', '230']);
  const [i, setI] = useState(uart ? ['', '', ''] : ['5', '5', '5']);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<MeterFields>(device);
  const polls = useRef(0);

  useEffect(() => { setLive(device); }, [device]);

  // While a calibration is waiting for the meter, re-read the device until it settles.
  useEffect(() => {
    if (live.meter_calibration_status !== 'pending') return;
    polls.current = 0;
    const id = setInterval(async () => {
      polls.current += 1;
      try {
        const d = await apiService.getDevice(live.id);
        if (d && d.meter_calibration_status !== 'pending') setLive(d);
      } catch { /* keep polling; a blip shouldn't end the wait */ }
      if (polls.current >= POLL_MAX) clearInterval(id);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [live.id, live.meter_calibration_status]);

  // A UART calibration is checked against the live reading, so keep it current.
  useEffect(() => {
    if (!uart || !canCalibrate) return;
    const id = setInterval(async () => {
      try {
        const d = await apiService.getDevice(device.id);
        if (d?.meter_live) setLive(prev => ({ ...prev, meter_live: d.meter_live }));
      } catch { /* the next tick tries again */ }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [uart, canCalibrate, device.id]);

  const phases = mode === 'single' ? 1 : 3;
  // Same limits as api/services/uart_meter.py: voltage needs a phase over 50 V; current needs no voltage and has no minimum.
  const reading = (key: string) => live.meter_live?.[key] ?? null;
  const vOff = (n: number) => uart && !((reading(`v${n + 1}`) ?? 0) > 50);
  // Current only (EM26): voltages go as 0,0,0 = "keep the voltage calibration"; 0 A keeps that phase's scale.
  const curOnly = mode === 'current';
  const vNums = curOnly ? [0, 0, 0] : v.slice(0, phases).map((s, n) => (vOff(n) ? 0 : Number(s)));
  const iNums = i.slice(0, phases).map(s => (s.trim() === '' && !uart ? NaN : Number(s)));  // on EM26, empty must not count as 0 A
  const calError = !curOnly && !vNums.every(x => (uart && x === 0) || inRange(x, CAL_V)) ? `Voltage must be ${CAL_V[0]}–${CAL_V[1]} V`
    : !iNums.every(x => x === 0 || inRange(x, CAL_I))
      ? (uart ? `Current must be ${CAL_I[0]}–${CAL_I[1]} A` : `Current must be 0 (no load) or ${CAL_I[0]}–${CAL_I[1]} A`)
      : curOnly && !iNums.some(x => x > 0) ? 'Enter the measured current for at least one phase' : null;
  const nothing = uart && [...vNums, ...iNums].every(x => x === 0);

  const sendCalibration = async () => {
    setBusy(true);
    setError(null);
    try {
      const d = await apiService.calibrateMeter(live.id, { mode, v: vNums, i: iNums });
      if (d) setLive(d);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the calibration');
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const label: React.CSSProperties = { display: 'block', fontSize: 12, fontFamily: t.head, color: t.ink2, marginBottom: 6 };
  const input: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
    border: `1px solid ${t.line}`, background: t.card, color: t.ink, fontFamily: '"Fira Code", monospace', fontSize: 13,
  };
  const chip = (bg: string, ink: string): React.CSSProperties => ({
    display: 'inline-block', padding: '3px 10px', borderRadius: 999, background: bg, color: ink, fontSize: 12,
  });
  const pick = (on: boolean): React.CSSProperties => ({
    padding: '5px 12px', borderRadius: 999, cursor: 'pointer', fontSize: 12,
    border: `1px solid ${on ? 'var(--brand-green)' : t.line}`,
    background: on ? t.goodBg : 'transparent', color: on ? t.goodInk : t.ink2,
  });

  const seconds = intervalMs == null ? '' : String(intervalMs / 1000);
  const confirmedMs = live.meter_interval_confirmed_at ? live.meter_publish_interval_ms : null;
  // Both intervals go to the meter together and are confirmed together.
  const on = intervalMs ?? null, off = onOfflineChange ? offlineMs ?? null : live.meter_offline_interval_ms ?? null;
  const intervalWaiting = (on != null || off != null) && (on !== (live.meter_publish_interval_ms ?? null)
    || off !== (live.meter_offline_interval_ms ?? null) || !live.meter_interval_confirmed_at);

  const cal = live.meter_calibration;
  const status = live.meter_calibration_status;

  return (
    <section aria-label="Meter settings" style={{ marginBottom: 20 }}>
      <h3 style={{ fontSize: 13, fontFamily: t.head, color: t.ink, margin: '0 0 12px', fontWeight: 600 }}>Meter settings</h3>

      {/* Telemetry interval: saved with the rest of the form */}
      <label style={label} htmlFor="meter-interval">How often the meter sends readings (seconds)</label>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
        <input id="meter-interval" type="number" min={INTERVAL_S[0]} max={INTERVAL_S[1]} placeholder={`${DEFAULT_ONLINE_S} (meter default)`}
          value={seconds} style={{ ...input, width: 140 }}
          onChange={e => onIntervalChange(e.target.value === '' ? null : Math.round(Number(e.target.value) * 1000))} />
        {[2, 5, 10, 60].map(s => (
          <button key={s} type="button" style={pick(intervalMs === s * 1000)} onClick={() => onIntervalChange(s * 1000)}>{s} s</button>
        ))}
      </div>
      {onOfflineChange && <>
        <label style={{ ...label, marginTop: 12 }} htmlFor="meter-offline-interval">While offline, store a reading every (seconds)</label>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
          <input id="meter-offline-interval" type="number" min={INTERVAL_S[0]} max={INTERVAL_S[1]} placeholder={`${DEFAULT_OFFLINE_S} (meter default)`}
            value={offlineMs == null ? '' : String(offlineMs / 1000)} style={{ ...input, width: 140 }}
            onChange={e => onOfflineChange(e.target.value === '' ? null : Math.round(Number(e.target.value) * 1000))} />
        </div>
      </>}
      <div style={{ fontSize: 12, color: t.ink2, marginBottom: 18 }}>
        {intervalWaiting
          ? <span style={chip(t.waitBg, t.waitInk)}>Waiting for meter after you save</span>
          : confirmedMs != null
            ? <>Meter confirmed {confirmedMs / 1000} s at {fmt(live.meter_interval_confirmed_at)}</>
            : 'Not changed from here yet'}
      </div>

      {/* Calibration: its own action, never part of Save */}
      {canCalibrate && (
        <div style={{ padding: 14, borderRadius: 12, border: `1px solid ${t.line}`, background: t.card2 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: t.ink, marginBottom: 4 }}>Calibration</div>
          <div style={{ fontSize: 12, color: t.ink2, marginBottom: 12 }}>
            {uart
              ? 'Enter only what you have just measured; leave the rest empty.'
              : 'Put a known reference load on first. The meter recalibrates as soon as it receives this.'}
          </div>

          <div role="radiogroup" aria-label="Phases" style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {(uart ? ['single', 'three'] as const : ['single', 'three', 'current'] as const).map(m => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} style={pick(mode === m)} onClick={() => setMode(m)}>
                {m === 'single' ? 'Single-phase' : m === 'three' ? 'Three-phase' : 'Current only'}
              </button>
            ))}
          </div>
          {curOnly && <div style={{ fontSize: 12, color: t.ink2, marginBottom: 12 }}>
            Keeps the voltage calibration. Enter the clamp-meter reading for each loaded phase; 0 leaves that phase as it is.
          </div>}

          {[0, 1, 2].slice(0, phases).map(n => (
            <div key={n} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
              {!curOnly && <div>
                <label style={label} htmlFor={`cal-v${n + 1}`}>{phases === 1 ? 'Voltage (V)' : `Phase ${'ABC'[n]} voltage (V)`}</label>
                <input id={`cal-v${n + 1}`} type="number" style={input} value={vOff(n) ? '' : v[n]} disabled={vOff(n)}
                  onChange={e => setV(prev => prev.map((x, k) => (k === n ? e.target.value : x)))} />
                {uart && <div style={{ fontSize: 11, color: t.ink2, marginTop: 4 }}>
                  {reading(`v${n + 1}`) == null ? 'No readings in the last 2 minutes'
                    : `Meter reads ${reading(`v${n + 1}`)!.toFixed(1)} V${vOff(n) ? ': phase not connected' : ''}`}
                </div>}
              </div>}
              <div>
                <label style={label} htmlFor={`cal-i${n + 1}`}>{phases === 1 ? 'Current (A)' : `Phase ${'ABC'[n]} current (A)`}</label>
                <input id={`cal-i${n + 1}`} type="number" style={input} value={i[n]}
                  onChange={e => setI(prev => prev.map((x, k) => (k === n ? e.target.value : x)))} />
                {uart && reading(`i${n + 1}`) != null && <div style={{ fontSize: 11, color: t.ink2, marginTop: 4 }}>
                  Meter reads {reading(`i${n + 1}`)!.toFixed(2)} A
                </div>}
              </div>
            </div>
          ))}

          {calError && <div role="alert" style={{ fontSize: 12, color: t.waitInk, marginBottom: 8 }}>{calError}</div>}
          {error && <div role="alert" style={{ fontSize: 12, color: t.waitInk, marginBottom: 8 }}>{error}</div>}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            {live.is_online ? (
              <button type="button" disabled={!!calError || nothing || busy || status === 'pending'} onClick={() => setConfirming(true)}
                style={{ padding: '7px 16px', borderRadius: 999, border: 'none', cursor: calError ? 'not-allowed' : 'pointer',
                  background: 'var(--brand-green)', color: '#fff', fontSize: 13, fontWeight: 600, opacity: calError || nothing || status === 'pending' ? 0.5 : 1 }}>
                Calibrate meter
              </button>
            ) : (
              <span style={chip(t.idleBg, t.ink2)}>Meter offline: calibration needs it online</span>
            )}
            {status === 'pending' && <span style={chip(t.waitBg, t.waitInk)}>Waiting for meter</span>}
            {status === 'confirmed' && <span style={chip(t.goodBg, t.goodInk)}>Calibrated at {fmt(live.meter_calibration_confirmed_at)}</span>}
            {status === 'failed' && <span style={chip(t.waitBg, t.waitInk)}>Not confirmed: check the meter</span>}
          </div>

          {cal?.requested_at && (
            <div style={{ fontSize: 12, color: t.ink2, marginTop: 10, fontFamily: '"Fira Code", monospace' }}>
              Last: {cal.mode === 'three' ? 'three-phase' : cal.mode === 'current' ? 'current only' : 'single-phase'} · {cal.v1 ?? '–'}/{cal.v2 ?? '–'}/{cal.v3 ?? '–'} V · {cal.i1 ?? '–'}/{cal.i2 ?? '–'}/{cal.i3 ?? '–'} A
              {' '}· {cal.requested_by || 'unknown'} · {fmt(cal.requested_at)}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isDark={isDark}
        open={confirming}
        tone="primary"
        title="Calibrate this meter?"
        body={curOnly ? 'The meter will recalibrate current straight away on the phases you entered and keep its voltage calibration. Make sure the reference load is on and steady now.'
          : `The meter will recalibrate straight away against ${mode === 'single' ? 'one phase' : 'all three phases'}. Make sure the reference load is on now.`}
        confirmLabel="Calibrate"
        cancelLabel="Not yet"
        busy={busy}
        onConfirm={sendCalibration}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
