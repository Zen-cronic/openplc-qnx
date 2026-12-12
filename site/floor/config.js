// HMI settings. Line geometry follows CONTRACT.md: positions are millimetres past the arrival beam
// (the beam is at 0). In live mode GET /api/config replaces the geometry below.
window.HMI_CONFIG = {
  layout: {
    gate_mm: 300,        // sensor_to_gate_mm: the gate, measured from the arrival beam
    window_mm: 20,       // divert_window_mm: the box's leading edge must be this far past the gate at most
    box_mm: 40,          // box_len_mm
    belt_mm: 530,        // belt_len_mm: belt end, mm past the arrival beam (boxes drop off here)
    infeed_mm: 100,      // infeed_mm: belt before the arrival beam
    box_start_mm: -20,   // box_start_mm: where a new box's leading edge is placed
  },
  // Display names for program ids reported in plc.program
  programs: {
    gate_time: 'Gate on timer',
    gate_position: 'Gate on encoder',
  },
  // Seconds without a state update before values are marked out of date
  staleAfterS: 3,
  // Scan panel: 'number' shows the scan period and the last scan time,
  // 'ontime' shows only whether every scan finished on time. ?scan=number|ontime overrides it.
  scanDisplay: 'number',
};
