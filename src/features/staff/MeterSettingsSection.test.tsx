import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import MeterSettingsSection, { MeterFields } from './MeterSettingsSection';
import { apiService } from '../../services/api';

// docs/test-scenarios/meter-controls.md (IDs in test names)
jest.mock('../../services/api', () => ({ apiService: { calibrateMeter: jest.fn(), getDevice: jest.fn() } }));
const api = apiService as unknown as { calibrateMeter: jest.Mock; getDevice: jest.Mock };

const METER: MeterFields = { id: 9, is_online: true };

const renderSection = (device: Partial<MeterFields> = {}, canCalibrate = true) =>
  render(<MeterSettingsSection device={{ ...METER, ...device }} isDark={false} intervalMs={null}
    onIntervalChange={jest.fn()} canCalibrate={canCalibrate} />);

beforeEach(() => { api.calibrateMeter.mockReset(); api.getDevice.mockReset(); });

it('C1: single-phase shows only V1/I1, three-phase shows all six', () => {
  renderSection();
  expect(screen.getByLabelText('Voltage (V)')).not.toBeNull();
  expect(screen.queryByLabelText('Phase B voltage (V)')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: 'Three-phase' }));
  for (const p of 'ABC') {
    expect(screen.getByLabelText(`Phase ${p} voltage (V)`)).not.toBeNull();
    expect(screen.getByLabelText(`Phase ${p} current (A)`)).not.toBeNull();
  }
});

it('C2: out-of-range values disable Calibrate', () => {
  renderSection();
  fireEvent.change(screen.getByLabelText('Voltage (V)'), { target: { value: '400' } });
  expect(screen.getByRole('alert').textContent).toMatch(/Voltage must be 180–270 V/);
  expect((screen.getByText('Calibrate meter') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Voltage (V)'), { target: { value: '230' } });
  fireEvent.change(screen.getByLabelText('Current (A)'), { target: { value: '0.05' } });
  expect(screen.getByRole('alert').textContent).toMatch(/Current must be/);
  fireEvent.change(screen.getByLabelText('Current (A)'), { target: { value: '' } });
  expect(screen.getByRole('alert').textContent).toMatch(/Current must be/);
});

it('C2b: 0 A (no-load calibration) is accepted', () => {
  renderSection();
  fireEvent.change(screen.getByLabelText('Current (A)'), { target: { value: '0' } });
  expect(screen.queryByRole('alert')).toBeNull();
  expect((screen.getByText('Calibrate meter') as HTMLButtonElement).disabled).toBe(false);
});

it('C3: Calibrate goes through the confirm dialog and sends once', async () => {
  api.calibrateMeter.mockResolvedValue({ ...METER, meter_calibration_status: 'pending' });
  renderSection();
  fireEvent.click(screen.getByText('Calibrate meter'));
  expect(api.calibrateMeter).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Calibrate' })); });
  expect(api.calibrateMeter).toHaveBeenCalledTimes(1);
  expect(api.calibrateMeter).toHaveBeenCalledWith(9, { mode: 'single', v: [230], i: [5] });
  expect(screen.getByText('Waiting for meter')).not.toBeNull();
});

it('C8: current only hides voltages, needs one current, sends v 0,0,0', async () => {
  api.calibrateMeter.mockResolvedValue({ ...METER, meter_calibration_status: 'pending' });
  renderSection();
  fireEvent.click(screen.getByRole('radio', { name: 'Current only' }));
  expect(screen.queryByLabelText(/voltage \(V\)/)).toBeNull();
  for (const p of 'ABC') fireEvent.change(screen.getByLabelText(`Phase ${p} current (A)`), { target: { value: '0' } });
  expect(screen.getByText('Enter the measured current for at least one phase')).not.toBeNull();
  fireEvent.change(screen.getByLabelText('Phase B current (A)'), { target: { value: '16.5' } });
  fireEvent.click(screen.getByText('Calibrate meter'));
  expect(screen.getByText(/keep its voltage calibration/)).not.toBeNull();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Calibrate' })); });
  expect(api.calibrateMeter).toHaveBeenCalledWith(9, { mode: 'current', v: [0, 0, 0], i: [0, 16.5, 0] });
});

it('C4: pending polls every 10 s and stops at confirmed', async () => {
  jest.useFakeTimers();
  try {
    api.getDevice
      .mockResolvedValueOnce({ ...METER, meter_calibration_status: 'pending' })
      .mockResolvedValueOnce({ ...METER, meter_calibration_status: 'confirmed', meter_calibration_confirmed_at: '2026-10-22T10:00:00Z' });
    renderSection({ meter_calibration_status: 'pending' });
    await act(async () => { jest.advanceTimersByTime(10_000); });
    expect(api.getDevice).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(10_000); });
    expect(screen.getByText(/Calibrated at/)).not.toBeNull();
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(api.getDevice).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

it('C5: offline meter has no Calibrate button', () => {
  renderSection({ is_online: false });
  expect(screen.queryByText('Calibrate meter')).toBeNull();
  expect(screen.getByText(/Meter offline/)).not.toBeNull();
});

it('C6: calibration hidden when not allowed; interval still shown', () => {
  renderSection({}, false);
  expect(screen.queryByText('Calibration')).toBeNull();
  expect(screen.getByLabelText(/How often the meter sends readings/)).not.toBeNull();
});

// docs/test-scenarios/uart-meter-calibration.md (backend repo)
const UART = { meter_live: { v1: 228.4, i1: 0.04, v2: 0.1, i2: 0, v3: 0, i3: 0 } };
const button = () => screen.getByText('Calibrate meter') as HTMLButtonElement;
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

it('U16: UART form starts empty and sends skipped values as 0', async () => {
  api.calibrateMeter.mockResolvedValue({ ...METER, ...UART });
  renderSection(UART);
  expect(field('Voltage (V)').value).toBe('');
  expect(button().disabled).toBe(true);
  fireEvent.change(field('Voltage (V)'), { target: { value: '231' } });
  fireEvent.click(button());
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Calibrate' })); });
  expect(api.calibrateMeter).toHaveBeenCalledWith(9, { mode: 'single', v: [231], i: [0] });
});

it('U17: current is enabled at 0 A; current alone can be sent', () => {
  renderSection(UART);
  expect(field('Current (A)').disabled).toBe(false);
  expect(screen.getByText('Meter reads 228.4 V')).not.toBeNull();
  cleanup();
  renderSection({ meter_live: { v1: 228, i1: 4.2 } });
  fireEvent.change(field('Current (A)'), { target: { value: '4.3' } });
  expect(button().disabled).toBe(false);
});

it('U17b: a phase with no voltage still lets current be calibrated', async () => {
  renderSection({ meter_live: { v1: 0.3, i1: 0.4 } });
  expect(field('Voltage (V)').disabled).toBe(true);
  expect(field('Current (A)').disabled).toBe(false);
  fireEvent.change(field('Current (A)'), { target: { value: '0.5' } });
  await act(async () => { fireEvent.click(button()); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Calibrate' })); });
  expect(api.calibrateMeter).toHaveBeenCalledWith(9, { mode: 'single', v: [0], i: [0.5] });
});

it('U18: silent meter disables the fields until a reading arrives', async () => {
  jest.useFakeTimers();
  try {
    api.getDevice.mockResolvedValue({ meter_live: { v1: 229, i1: 0 } });
    renderSection({ meter_live: { v1: null, i1: null } });
    expect(field('Voltage (V)').disabled).toBe(true);
    expect(screen.getByText('No readings in the last 2 minutes')).not.toBeNull();
    await act(async () => { jest.advanceTimersByTime(10_000); });
    expect(field('Voltage (V)').disabled).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});
