import { useEffect, useState } from 'react';
import { apiService } from '../../../services/api';
import OpsHealth from './OpsHealth';
import OpsLogFiles from './OpsLogFiles';
import './opsLogs.css';
import type { Dev } from './DevicePage';

// The Logs sub-tab: log files for every device; gateway health only for gateways and UART meters (meter_live
// is sent: a V1 gateway with the meter chip). EM26 meters upload logs from firmware v3.0.3 ('log on').
// Scenarios: docs/test-scenarios/viewer-operations-flex.md (S4-S8).
export default function OpsLogs({ dev }: { dev: Dev; isDark?: boolean }) {
  const isMeter = dev.device_type === 'energy_meter';
  const [detail, setDetail] = useState<any>(undefined);
  useEffect(() => { setDetail(undefined); apiService.getDevice(dev.device_id).then(setDetail).catch(() => setDetail(null)); }, [dev.device_id]);
  const uartMeter = isMeter && !!detail?.meter_live;
  return (
    <>
      <OpsLogFiles deviceId={dev.device_id} />
      {detail !== undefined && (!isMeter || uartMeter) && (
        <OpsHealth deviceId={dev.device_id} device={detail ?? undefined} />
      )}
    </>
  );
}
