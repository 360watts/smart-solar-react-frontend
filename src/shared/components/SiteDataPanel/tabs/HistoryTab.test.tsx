import '@testing-library/jest-dom';
import React from 'react'; // eslint-disable-line @typescript-eslint/no-unused-vars
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import HistoryTab from './HistoryTab';

// scenarios: docs/test-scenarios/history-tab-redesign.md (U1-U16)
const mockChart: { props: any } = { props: null };
jest.mock('react-chartjs-2', () => ({
  Line: (p: any) => { mockChart.props = p; return <div data-testid="chart" />; },
  Bar: (p: any) => { mockChart.props = p; return <div data-testid="bars" />; },
}));
jest.mock('../chartUtils', () => ({
  useChartZoomState: () => ({ chartRef: { current: null }, isZoomed: false, resetZoom: () => {}, onZoomComplete: { current: () => {} } }),
  ZoomResetButton: () => null,
  createDragZoomPlugins: () => ({ zoom: { drag: { enabled: true } } }),
}));
const mockGetDay = jest.fn();
const mockGetDaily = jest.fn();
const mockGetEvents = jest.fn();
jest.mock('../../../../services/api', () => ({
  apiService: {
    getHouseholdDay: (...a: any[]) => mockGetDay(...a),
    getHouseholdDaily: (...a: any[]) => mockGetDaily(...a),
    getSiteEvents: (...a: any[]) => mockGetEvents(...a),
  },
}));

const NOW = Date.parse('2026-11-19T06:00:00Z');
const slot = (ts: string, whole = true) => ({
  ts, whole_home: whole, pv_kw: 4, home_kw: 4, from_solar_kw: 2, from_battery_kw: 0.4, from_grid_kw: 1.6, bought_kw: 1.6,
  solar_to_battery_kw: 1, exported_kw: 1, inverter_kw: 2, grid_board_kw: 2, inv_out_kw: 3, soc: 60,
});
const dayRow = (date: string, whole = true) => ({
  date, source: '5min', whole_home: whole, coverage: 1, pv_kwh: 30, home_kwh: 30, from_solar_kwh: 12,
  from_battery_kwh: 6, from_grid_kwh: 12, bought_kwh: 12, solar_to_battery_kwh: 8, exported_kwh: 10, soc_min: 25, soc_max: 95,
});
const addD = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00+05:30`) + n * 864e5 + 19_800_000).toISOString().slice(0, 10);

beforeEach(() => {
  mockChart.props = null;
  mockGetDay.mockReset(); mockGetDaily.mockReset(); mockGetEvents.mockReset();
  mockGetDay.mockImplementation((_s: string, date: string) => Promise.resolve({
    date, parts: ['grid_board', 'inverter'], whole_home: true, note: null,
    slots: [slot(`${date}T00:00:00Z`), slot(`${date}T00:15:00Z`)],
  }));
  mockGetDaily.mockImplementation((_s: string, start: string, end: string) => {
    const days: any[] = [];
    for (let d = start; d <= end; d = addD(d, 1)) days.push(dayRow(d, d >= '2026-11-01'));
    return Promise.resolve({ start, end, parts: ['grid_board', 'inverter'], note: null, days });
  });
  mockGetEvents.mockResolvedValue({ days: 7, events: [] });
});
const setup = () => render(<HistoryTab siteId="s1" isDark={false} nowMs={NOW} />);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const TILE = /^\w{3}, \d+ \w{3}:/;

describe('HistoryTab', () => {
  it('U1 Today: alerts on the toolbar, the answer first, then the chart and the comparison', async () => {
    setup();
    await screen.findByTestId('chart');
    // Nov 19 is today: the running day says "has run"; 2 slots: (2 + 0.4) / 4 kW
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent('The home has run 60% on its own power today'));
    const [f, w, c, t] = ['history-flags', 'history-where', 'history-chart', 'history-compare'].map(id => screen.getByTestId(id));
    for (const [a, b] of [[f, w], [w, c], [c, t]]) expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(f).toHaveTextContent('All clear · 3 checks');
    expect(screen.getByTestId('balance-pv')).toHaveAccessibleName('Solar made: 2.0 kWh.');
    expect(t).toHaveTextContent('Own power60%60%');
    expect(screen.queryByTestId('kpi')).toBeNull();
  });

  it('U2 7 days: stacked daily bars', async () => {
    setup();
    click('7 days');
    await screen.findByTestId('bars');
    expect(mockChart.props.data.labels).toHaveLength(7);
    expect(mockChart.props.data.datasets.map((d: any) => d.label)).toEqual(['From solar', 'From battery', 'From grid', 'Solar made']);
  });

  it('U3 30 days: calendar with clickable days', async () => {
    setup();
    click('30 days');
    const tiles = await screen.findAllByRole('button', { name: TILE });
    expect(tiles).toHaveLength(30);
    fireEvent.click(tiles[29]);
    expect(screen.getByRole('button', { name: 'Open this day' })).toBeInTheDocument();
  });

  it('U4 mixed days note', async () => {
    setup();
    click('30 days');
    await screen.findAllByRole('button', { name: TILE });
    // Oct 21 - Nov 18 are finished (today left out); whole home from Nov 1; each figure is the average day
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent('Average day from the 18 of 29 finished days with whole-home readings'));
    expect(screen.getByTestId('history-compare')).toHaveTextContent('Home used30.0');
  });

  it('U5 site without a meter', async () => {
    mockGetDay.mockImplementation((_s: string, date: string) => Promise.resolve({ date, parts: ['inverter'], whole_home: false, note: null, slots: [slot(`${date}T00:00:00Z`, false)] }));
    setup();
    await screen.findByTestId('chart');
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent('Inverter circuits only'));
    expect(screen.getByTestId('history-where')).toHaveTextContent('The inverter circuits have run 60% on their own power today');
    expect(screen.getByTestId('history-compare')).toBeInTheDocument();
  });

  it('U6 stepping back', async () => {
    setup();
    await screen.findByTestId('chart');
    expect(screen.getByRole('button', { name: 'Next period' })).toBeDisabled();
    click('Previous period');
    // Nov 18 is already fetched as "the day before" on load; stepping back must fetch Nov 17
    await waitFor(() => expect(mockGetDay).toHaveBeenCalledWith('s1', '2026-11-17'));
    expect(screen.getByRole('button', { name: 'Next period' })).not.toBeDisabled();
  });

  it('U7 inverter detail adds raw lines', async () => {
    setup();
    await screen.findByTestId('chart');
    click('Inverter detail');
    expect(mockChart.props.data.datasets.map((d: any) => d.label)).toEqual(expect.arrayContaining(['Inverter output', 'Inverter-side load']));
  });

  it('U8 table view', async () => {
    setup();
    await screen.findByTestId('chart');
    click('Table');
    const rows = [...screen.getByTestId('history-chart').querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent));
    expect(rows[0].slice(1, 6)).toEqual(['4.00', '4.00', '2.00', '0.40', '1.60']); // solar made, home, from solar / battery / grid
  });

  it('U30 7 days: solar made on its own panel above the home use bars; today says so far', async () => {
    setup();
    click('7 days');
    await screen.findByTestId('bars');
    const { scales } = mockChart.props.options;
    expect([scales.pv.stack, scales.y.stack]).toEqual(['panels', 'panels']);
    expect(scales.pv.weight).toBeGreaterThan(scales.y.weight); // heaviest weight sits on top
    const ds = mockChart.props.data.datasets;
    expect(ds.find((d: any) => d.label === 'Solar made').yAxisID).toBe('pv');
    expect(ds.filter((d: any) => d.type === 'bar').map((d: any) => d.yAxisID)).toEqual(['y', 'y', 'y']);
    const labels: string[] = mockChart.props.data.labels;
    expect(labels[6]).toMatch(/ · so far$/);
    expect(labels.slice(0, 6).some(l => l.includes('so far'))).toBe(false);
    expect(ds.find((d: any) => d.label === 'Solar made').pointBackgroundColor[6]).toBe('transparent');
  });

  it('U9 pick dates over 60 days gives weekly bars', async () => {
    setup();
    click('Pick dates');
    await screen.findByTestId('bars');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-08-22' } });
    await waitFor(() => expect(mockChart.props.data.labels).toHaveLength(13));
    expect(mockChart.props.data.labels[0]).toMatch(/^Week of /);
  });

  it('U11 Anything wrong? stays short: one line per issue, 3 shown, then Show all', async () => {
    const inc = (title: string, n: number) => Array.from({ length: n }, (_, i) => ({
      at: `2026-11-19T0${i}:00:00Z`, ended: i ? '2026-11-19T05:00:00Z' : null, kind: 'incident', title, severity: 'warning', serial: `D${i}`,
    }));
    mockGetEvents.mockResolvedValue({ days: 7, events: [...inc('Device Offline', 4), ...inc('A', 1), ...inc('B', 1), ...inc('C', 1), ...inc('D', 1)] });
    setup();
    const f = await screen.findByTestId('history-flags');
    await waitFor(() => expect(f).toHaveTextContent('5 issues · 5 open'));
    expect(screen.queryByTestId('history-flag-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /5 issues/ }));
    const list = screen.getByTestId('history-flag-list');
    expect(list.querySelectorAll('li')).toHaveLength(3);
    expect(list.querySelector('li')).toHaveTextContent('Device Offline×4open');
    click('Show all 5');
    expect(list.querySelectorAll('li')).toHaveLength(5);
  });

  it('U12 solar per kW of panels: tile, table column and tooltip', async () => {
    const day = (_s: string, date: string) => Promise.resolve({
      date, parts: ['inverter'], whole_home: true, note: null, panel_kw: 5, slots: [slot(`${date}T00:00:00Z`), slot(`${date}T00:15:00Z`)],
    });
    mockGetDay.mockImplementation(day);
    const base = mockGetDaily.getMockImplementation()!;
    mockGetDaily.mockImplementation((...a: any[]) => base(...a).then((r: any) => ({ ...r, panel_kw: 5 })));
    setup();
    await waitFor(() => expect(screen.getByTestId('history-compare')).toHaveTextContent('Solar per kW of panels0.40')); // 4 kW x 0.5 h / 5 kW
    expect(mockChart.props.options.plugins.tooltip.callbacks.footer([{ dataIndex: 0 }])).toBe('Solar per kW of panels: 0.40 kWh (30 min)');
    click('Table');
    expect(screen.getByText('Solar kWh per kW (30 min)')).toBeInTheDocument();
    const half = screen.getByText('Solar kWh per kW (30 min)').closest('table')!;
    expect([...half.querySelectorAll('tbody tr')].map(r => r.lastElementChild!.textContent)).toEqual(['0.40', '']); // once per half hour
    click('7 days');
    await waitFor(() => expect(screen.getByTestId('history-compare')).toHaveTextContent('Solar per kW of panels6.00')); // 30 kWh / 5 kW a full day
    expect(screen.getByText('Solar kWh per kW (day)')).toBeInTheDocument();
  });

  it('U13 legend names hide and show their series; drag zoom is on', async () => {
    setup();
    await screen.findByTestId('chart');
    const ds = mockChart.props.data.datasets;
    expect(ds.every((d: any) => d.fill === false)).toBe(true);
    expect(new Set(ds.map((d: any) => d.stack)).size).toBe(ds.length); // unstacked: each line at its own value
    const grid = () => mockChart.props.data.datasets.find((d: any) => d.label === 'From grid');
    expect(grid().hidden).toBe(false);
    click('From grid');
    expect(grid().hidden).toBe(true);
    expect(screen.getByRole('button', { name: 'From grid' })).toHaveAttribute('aria-pressed', 'false');
    click('From grid');
    expect(grid().hidden).toBe(false);
    expect(mockChart.props.options.plugins.zoom.zoom.drag.enabled).toBe(true);
  });

  it('U14 says when the grid circuits are estimated, on any period', async () => {
    const note = 'Grid circuits estimated from two meters since 11 Dec';
    const [day, daily] = [mockGetDay, mockGetDaily].map(m => m.getMockImplementation()!);
    mockGetDay.mockImplementation((...a: any[]) => day(...a).then((r: any) => ({ ...r, estimate_note: note })));
    mockGetDaily.mockImplementation((...a: any[]) => daily(...a).then((r: any) => ({ ...r, estimate_note: note })));
    setup();
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent(note));
    click('7 days');
    await screen.findByTestId('bars');
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent(note));
  });

  it('U15 Today: three panels on one time axis, solar made and home used on top', async () => {
    setup();
    await screen.findByTestId('chart');
    const { scales } = mockChart.props.options;
    expect([scales.y.stack, scales.src.stack, scales.soc.stack]).toEqual(['panels', 'panels', 'panels']);
    expect(scales.y.weight).toBeGreaterThan(scales.src.weight);
    expect(scales.src.weight).toBeGreaterThan(scales.soc.weight);
    const axis = (l: string) => mockChart.props.data.datasets.find((d: any) => d.label === l).yAxisID;
    expect(['Solar made', 'Home used', 'From solar', 'From grid', 'Battery %'].map(axis)).toEqual(['y', 'y', 'src', 'src', 'soc']);
    expect(scales.y.max).toBe(scales.src.max);
  });

  it('U17 grid-board meter missing today: says so, no "estimated from two meters" note', async () => {
    mockGetDay.mockImplementation((_s: string, date: string) => Promise.resolve({
      date, parts: ['grid_board', 'inverter'], whole_home: true, note: null, estimate_note: 'Grid circuits estimated from two meters since 11 Dec',
      slots: [slot(`${date}T00:00:00Z`, false), slot(`${date}T00:15:00Z`, false)],
    }));
    setup();
    await waitFor(() => expect(screen.getByTestId('history-where')).toHaveTextContent('Grid-board meter readings are missing, so only the inverter circuits are counted'));
    expect(screen.getByTestId('history-where')).not.toHaveTextContent('estimated from two meters');
    expect(screen.getByTestId('history-where')).not.toHaveTextContent('Inverter circuits only');
  });

  it('U22 the headline says how own power is worked out', async () => {
    setup();
    const h = await screen.findByRole('heading', { level: 2, name: /own power/ });
    expect(h).toHaveAttribute('title', 'Own power = (solar + battery that ran the home) ÷ home use');
  });


  const today = (o: Record<string, number>) => mockGetDay.mockImplementation((_s: string, date: string) => Promise.resolve({
    date, parts: ['grid_board', 'inverter'], whole_home: true, note: null,
    slots: [`${date}T00:00:00Z`, `${date}T00:15:00Z`].map(ts => ({ ...slot(ts), ...o })),
  }));

  it('U24 U28 in against out with a badge; every block names its kWh', async () => {
    setup();
    await screen.findByTestId('balance');
    expect(screen.getByTestId('balance')).toHaveTextContent('In3.0');
    expect(screen.getByTestId('balance')).toHaveTextContent('Out3.0');
    expect(screen.getByTestId('balance-verdict')).toHaveTextContent('Adds up');
    fireEvent.mouseEnter(screen.getByTestId('balance-pv'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent('Solar made: 2.0 kWh.');
    expect(screen.getByTestId('balance-home')).toHaveStyle({ opacity: '0.35' });
    fireEvent.mouseLeave(screen.getByTestId('balance-pv'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent('Point at a block for its figure');
    fireEvent.focus(screen.getByTestId('balance-bought'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent('Bought from the grid: 0.8 kWh.');
  });

  it('U25 a small gap is the inverter\'s own use', async () => {
    today({ bought_kw: 2 });
    setup();
    await waitFor(() => expect(screen.getByTestId('balance-verdict')).toHaveTextContent('Adds up'));
    fireEvent.mouseEnter(screen.getByTestId('balance-gap'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent("Inverter use: 0.2 kWh. Within the normal 0.4 kWh (the inverter's own 110 W over 0.5 h, ± 0.3 kWh meter rounding).");
  });

  it('U26 more in than out past the allowance is flagged', async () => {
    today({ pv_kw: 6 });
    setup();
    await waitFor(() => expect(screen.getByTestId('balance-verdict')).toHaveTextContent('1.0 kWh unaccounted for'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent('A reading on the out side is probably missing');
  });

  it('U27 more out than in is flagged on the in side', async () => {
    today({ pv_kw: 2 });
    setup();
    await waitFor(() => expect(screen.getByTestId('balance-verdict')).toHaveTextContent('1.0 kWh missing on the in side'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent("which can't happen");
  });

  it('U29 7 days: the average day, allowance over 24 h', async () => {
    mockGetDaily.mockImplementation((_s: string, start: string, end: string) => {
      const days: any[] = [];
      for (let d = start; d <= end; d = addD(d, 1)) days.push({ ...dayRow(d), bought_kwh: 14 });
      return Promise.resolve({ start, end, parts: ['grid_board', 'inverter'], note: null, days });
    });
    setup();
    await screen.findByTestId('balance');
    click('7 days');
    await waitFor(() => expect(screen.getByTestId('balance')).toHaveTextContent('In50.0'));
    expect(screen.getByTestId('balance-verdict')).toHaveTextContent('Adds up');
    fireEvent.mouseEnter(screen.getByTestId('balance-gap'));
    expect(screen.getByTestId('balance-line')).toHaveTextContent('over 24.0 h');
  });
});
