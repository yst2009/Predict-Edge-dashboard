export const THRESHOLDS = {
  temperature: 75, // °C
  vibration: 1.5,  // mm/s (aligned with Motor_01 sensor range)
  current: 15.0,   // A
};

export function evaluateTelemetry({ temperature, vibration, current, mode, riskScore }) {
  const tempStatus = Number(temperature) >= THRESHOLDS.temperature ? 'Danger' : 'Safe';
  const vibStatus = Number(vibration) >= THRESHOLDS.vibration ? 'Danger' : 'Safe';
  const currStatus = Number(current) >= THRESHOLDS.current ? 'Danger' : 'Safe';

  const dangerCount = [tempStatus, vibStatus, currStatus].filter((s) => s === 'Danger').length;
  const isDangerMode = String(mode || '').toLowerCase() === 'danger';
  const risk = Number(riskScore || 0);

  let overallStatus = 'Online / Running';
  if (dangerCount >= 2 || (isDangerMode && risk >= 0.9)) {
    overallStatus = 'Critical';
  } else if (dangerCount === 1 || isDangerMode) {
    overallStatus = 'Warning';
  }

  return {
    tempStatus,
    vibStatus,
    currStatus,
    overallStatus,
  };
}
