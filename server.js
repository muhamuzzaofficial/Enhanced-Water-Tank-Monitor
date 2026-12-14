const express = require('express');
const cors = require('cors');
const app = express();

const PORT = process.env.PORT || 3000;
const API_SECRET = process.env.API_SECRET || "MyTankSecret2026";

app.use(cors());
app.use(express.json());

function getWifiQualityFromRssi(rssi) {
  if (typeof rssi !== 'number' || Number.isNaN(rssi) || rssi === 0) {
    return 'N/A';
  }
  if (rssi >= -50) return 'Excellent';
  if (rssi >= -65) return 'Good';
  if (rssi >= -75) return 'Fair / Usable';
  if (rssi >= -85) return 'Weak / Poor';
  return 'Very Weak / Unstable';
}

// Comprehensive Diagnostic & Telemetry State
let telemetry = {
  indoorOnline: false,
  indoorLastSeen: null,
  wifiRssi: null,
  wifiQuality: 'N/A',
  tankOnline: false,
  tankLastSeen: null,
  freshPercent: 0.0,
  freshCm: 0.0,
  freshSensorOk: false,
  freshLastUpdated: null,
  saltPercent: 0.0,
  saltCm: 0.0,
  saltSensorOk: false,
  saltLastUpdated: null,
  batteryVoltage: 0.0,
  batteryPercent: 0,
  bootCount: 0
};

// Indoor ESP32 Heartbeat / Telemetry Endpoint
app.post('/api/telemetry', (req, res) => {
  const authHeader = req.headers['x-api-key'];
  if (authHeader !== API_SECRET) {
    return res.status(401).json({ error: "Unauthorized access" });
  }

  const {
    freshPercent, freshCm,
    saltPercent, saltCm,
    batteryVoltage, bootCount,
    rssi, wifiRssi, wifiQuality,
    isHeartbeat
  } = req.body;

  const now = new Date();
  telemetry.indoorOnline = true;
  telemetry.indoorLastSeen = now.toISOString();

  const rawRssi = (wifiRssi !== undefined && wifiRssi !== null)
    ? Number(wifiRssi)
    : (rssi !== undefined && rssi !== null)
      ? Number(rssi)
      : null;

  if (rawRssi !== null && !Number.isNaN(rawRssi) && rawRssi !== 0) {
    telemetry.wifiRssi = Math.round(rawRssi);
    telemetry.wifiQuality = (typeof wifiQuality === 'string' && wifiQuality.trim().length > 0)
      ? wifiQuality.trim()
      : getWifiQualityFromRssi(telemetry.wifiRssi);
  }

  // If payload contains actual tank telemetry
  if (!isHeartbeat) {
    telemetry.tankOnline = true;
    telemetry.tankLastSeen = now.toISOString();

    const fCm = Number(freshCm) || 0.0;
    const sCm = Number(saltCm) || 0.0;

    telemetry.freshPercent = Number(freshPercent) || 0.0;
    telemetry.freshCm = fCm;
    telemetry.freshSensorOk = (fCm > 2.0 && fCm < 450.0);
    if (telemetry.freshSensorOk) {
      telemetry.freshLastUpdated = now.toISOString();
    }

    telemetry.saltPercent = Number(saltPercent) || 0.0;
    telemetry.saltCm = sCm;
    telemetry.saltSensorOk = (sCm > 2.0 && sCm < 450.0);
    if (telemetry.saltSensorOk) {
      telemetry.saltLastUpdated = now.toISOString();
    }

    telemetry.batteryVoltage = Number(batteryVoltage) || 0.0;
    telemetry.bootCount = Number(bootCount) || 0;

    // Approximate Li-ion 1S capacity (3.2V empty to 4.2V full)
    const bPct = Math.round(((telemetry.batteryVoltage - 3.20) / (4.20 - 3.20)) * 100);
    telemetry.batteryPercent = Math.max(0, Math.min(100, bPct));
  }

  return res.status(200).json({ status: "success", received: telemetry });
});

// JSON polling endpoint
app.get('/api/data', (req, res) => {
  const now = new Date();

  // Dynamic online/offline evaluation
  if (telemetry.indoorLastSeen) {
    const indoorDiffSec = (now - new Date(telemetry.indoorLastSeen)) / 1000;
    telemetry.indoorOnline = indoorDiffSec < 90;
  }
  if (telemetry.tankLastSeen) {
    const tankDiffSec = (now - new Date(telemetry.tankLastSeen)) / 1000;
    telemetry.tankOnline = tankDiffSec < 180;
  }

  res.json(telemetry);
});

// Dashboard Interface
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rooftop HydroTelemetry | Dual Tank Monitor</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #07090e;
      --card: #0e131f;
      --card-border: rgba(255, 255, 255, 0.07);
      --fresh: #0284c7;
      --fresh-glow: rgba(2, 132, 199, 0.35);
      --salt: #0d9488;
      --salt-glow: rgba(13, 148, 136, 0.35);
      --text: #f8fafc;
      --text-muted: #64748b;
      --online: #10b981;
      --offline: #ef4444;
      --warning: #f59e0b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      padding: 24px 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      background-image:
        radial-gradient(circle at 15% 15%, rgba(2, 132, 199, 0.08) 0%, transparent 40%),
        radial-gradient(circle at 85% 85%, rgba(13, 148, 136, 0.08) 0%, transparent 40%);
    }
    .wrapper { width: 100%; max-width: 860px; }

    header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--card-border);
    }
    .brand h1 { font-size: 1.3rem; font-weight: 800; letter-spacing: -0.5px; }
    .brand p { font-size: 0.78rem; color: var(--text-muted); margin-top: 2px; }

    /* Centered Live Clock */
    .center-clock {
      text-align: center;
      background: rgba(255, 255, 255, 0.03);
      padding: 8px 18px;
      border-radius: 12px;
      border: 1px solid var(--card-border);
      backdrop-filter: blur(8px);
    }
    .clock-time {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.15rem;
      font-weight: 700;
      color: #38bdf8;
      letter-spacing: 0.5px;
    }
    .clock-date {
      font-size: 0.72rem;
      color: var(--text-muted);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-top: 2px;
    }

    .top-badge-container {
      display: flex;
      justify-content: flex-end;
    }
    .top-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--card-border);
      border-radius: 99px;
      font-size: 0.78rem;
      font-family: 'JetBrains Mono', monospace;
    }

    /* Diagnostics Grid */
    .section-title {
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1.2px;
      color: var(--text-muted);
      margin-bottom: 12px;
    }
    .diag-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 28px;
    }
    .diag-card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .diag-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.75rem;
      color: var(--text-muted);
      font-weight: 600;
    }
    .diag-status {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 0.9rem;
      font-weight: 700;
    }
    .led {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--offline);
      box-shadow: 0 0 10px var(--offline);
      transition: all 0.3s ease;
    }
    .led.active {
      background: var(--online);
      box-shadow: 0 0 10px var(--online);
    }
    .diag-sub {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.72rem;
      color: var(--text-muted);
    }
    .diag-wifi {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.72rem;
      color: #94a3b8;
      font-weight: 600;
    }

    /* Tank Display Grid */
    .tanks-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 20px;
      margin-bottom: 24px;
    }
    .tank-card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 22px;
      padding: 22px;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .tank-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .tank-name { font-size: 1.15rem; font-weight: 700; }
    .tank-desc { font-size: 0.78rem; color: var(--text-muted); margin-top: 2px; }
    .tank-status-pill {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 8px;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    /* Graphical Tank Reservoir */
    .tank-assembly {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .reservoir-outer {
      width: 110px;
      height: 180px;
      border-radius: 24px;
      border: 3px solid rgba(255, 255, 255, 0.12);
      background: rgba(0, 0, 0, 0.4);
      position: relative;
      overflow: hidden;
      flex-shrink: 0;
      box-shadow: inset 0 0 15px rgba(0, 0, 0, 0.6);
    }
    .reservoir-fill {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      width: 100%;
      height: 0%;
      transition: height 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .fresh-water {
      background: linear-gradient(180deg, #38bdf8 0%, var(--fresh) 100%);
      box-shadow: 0 0 25px var(--fresh-glow);
    }
    .salt-water {
      background: linear-gradient(180deg, #2dd4bf 0%, var(--salt) 100%);
      box-shadow: 0 0 25px var(--salt-glow);
    }
    .scale-mark {
      position: absolute;
      right: 4px;
      width: 8px;
      height: 1px;
      background: rgba(255, 255, 255, 0.2);
    }
    .scale-75 { bottom: 75%; }
    .scale-50 { bottom: 50%; }
    .scale-25 { bottom: 25%; }

    .tank-metrics {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .pct-val {
      font-size: 2.7rem;
      font-weight: 800;
      line-height: 1;
      font-feature-settings: "tnum";
    }
    .stat-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      font-size: 0.8rem;
    }
    .stat-row:last-child { border-bottom: none; }
    .stat-lbl { color: var(--text-muted); }
    .stat-num { font-family: 'JetBrains Mono', monospace; font-weight: 600; }

    .tank-update-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: rgba(255, 255, 255, 0.02);
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.04);
      font-size: 0.74rem;
      color: var(--text-muted);
    }
    .tank-update-bar svg {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      flex-shrink: 0;
    }
    .update-time-highlight {
      color: #cbd5e1;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 600;
    }

    footer {
      text-align: center;
      font-size: 0.75rem;
      color: var(--text-muted);
      margin-top: 10px;
      padding-top: 14px;
      border-top: 1px solid var(--card-border);
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    @media (max-width: 768px) {
      header {
        grid-template-columns: 1fr;
        text-align: center;
        gap: 12px;
      }
      .brand { order: 1; }
      .center-clock { order: 2; width: 100%; }
      .top-badge-container { order: 3; justify-content: center; }
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <header>
      <div class="brand">
        <h1>Dual-Tank Monitor</h1>
        <p>Overhead HydroTelemetry Dashboard</p>
      </div>

      <!-- Live Date and Time on Top in Middle -->
      <div class="center-clock">
        <div class="clock-time" id="live-time">--:--:-- --</div>
        <div class="clock-date" id="live-date">FETCHING DATE...</div>
      </div>

      <div class="top-badge-container">
        <div class="top-badge">
          <span class="led" id="master-led"></span>
          <span id="sync-timer">SYNCING...</span>
        </div>
      </div>
    </header>

    <!-- System Diagnostic Status Bar -->
    <div class="section-title">Hardware Link & Sensor Integrity</div>
    <div class="diag-grid">
      <!-- Node 1: Downstairs ESP32 -->
      <div class="diag-card">
        <div class="diag-header">
          <span>INDOOR BRIDGE</span>
          <span>ESP32 #1</span>
        </div>
        <div class="diag-status">
          <span class="led" id="indoor-led"></span>
          <span id="indoor-status">Connecting...</span>
        </div>
        <div class="diag-sub" id="indoor-sub">LAN / Wi-Fi Active</div>
        <div class="diag-wifi" id="indoor-wifi">Wi-Fi: -- dBm (-- )</div>
      </div>

      <!-- Node 2: Terrace ESP32 -->
      <div class="diag-card">
        <div class="diag-header">
          <span>ROOFTOP NODE</span>
          <span>ESP32 #2</span>
        </div>
        <div class="diag-status">
          <span class="led" id="tank-led"></span>
          <span id="tank-status">Searching...</span>
        </div>
        <div class="diag-sub" id="tank-sub">Boot Cycles: --</div>
      </div>

      <!-- Sensor 1: Fresh Water -->
      <div class="diag-card">
        <div class="diag-header">
          <span>FRESH SENSOR</span>
          <span>JSN-SR04T</span>
        </div>
        <div class="diag-status">
          <span class="led" id="fresh-sensor-led"></span>
          <span id="fresh-sensor-status">No Echo</span>
        </div>
        <div class="diag-sub" id="fresh-sensor-sub">Acoustic Ping: -- cm</div>
      </div>

      <!-- Sensor 2: Salt Water -->
      <div class="diag-card">
        <div class="diag-header">
          <span>SALT SENSOR</span>
          <span>JSN-SR04T</span>
        </div>
        <div class="diag-status">
          <span class="led" id="salt-sensor-led"></span>
          <span id="salt-sensor-status">No Echo</span>
        </div>
        <div class="diag-sub" id="salt-sensor-sub">Acoustic Ping: -- cm</div>
      </div>
    </div>

    <!-- Live Water Gauges -->
    <div class="section-title">Capacity & Depth Levels</div>
    <div class="tanks-grid">
      <!-- Fresh Tank -->
      <div class="tank-card">
        <div class="tank-header">
          <div>
            <div class="tank-name">Fresh Water Tank</div>
            <div class="tank-desc">Potable / Household Overhead Supply</div>
          </div>
          <span class="tank-status-pill" id="fresh-pill" style="background: rgba(2,132,199,0.15); color: #38bdf8;">CALCULATING</span>
        </div>

        <div class="tank-assembly">
          <div class="reservoir-outer">
            <div class="scale-mark scale-75"></div>
            <div class="scale-mark scale-50"></div>
            <div class="scale-mark scale-25"></div>
            <div class="reservoir-fill fresh-water" id="fresh-fill"></div>
          </div>
          <div class="tank-metrics">
            <div class="pct-val" id="fresh-pct" style="color: #38bdf8;">--%</div>
            <div class="stat-row">
              <span class="stat-lbl">Sensor Clearance</span>
              <span class="stat-num" id="fresh-cm-txt">-- cm</span>
            </div>
            <div class="stat-row">
              <span class="stat-lbl">Estimated State</span>
              <span class="stat-num" id="fresh-state">Tracking</span>
            </div>
          </div>
        </div>

        <!-- Individual Timestamp Bar for Fresh Tank -->
        <div class="tank-update-bar">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span>Updated: <span class="update-time-highlight" id="fresh-timestamp">Awaiting telemetry...</span></span>
        </div>
      </div>

      <!-- Salt Tank -->
      <div class="tank-card">
        <div class="tank-header">
          <div>
            <div class="tank-name">Salt Water Tank</div>
            <div class="tank-desc">General Groundwater / Borewell Line</div>
          </div>
          <span class="tank-status-pill" id="salt-pill" style="background: rgba(13,148,136,0.15); color: #2dd4bf;">CALCULATING</span>
        </div>

        <div class="tank-assembly">
          <div class="reservoir-outer">
            <div class="scale-mark scale-75"></div>
            <div class="scale-mark scale-50"></div>
            <div class="scale-mark scale-25"></div>
            <div class="reservoir-fill salt-water" id="salt-fill"></div>
          </div>
          <div class="tank-metrics">
            <div class="pct-val" id="salt-pct" style="color: #2dd4bf;">--%</div>
            <div class="stat-row">
              <span class="stat-lbl">Sensor Clearance</span>
              <span class="stat-num" id="salt-cm-txt">-- cm</span>
            </div>
            <div class="stat-row">
              <span class="stat-lbl">Estimated State</span>
              <span class="stat-num" id="salt-state">Tracking</span>
            </div>
          </div>
        </div>

        <!-- Individual Timestamp Bar for Salt Tank -->
        <div class="tank-update-bar">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span>Updated: <span class="update-time-highlight" id="salt-timestamp">Awaiting telemetry...</span></span>
        </div>
      </div>
    </div>

    <footer>
      <div>Solar Battery Pack: <strong id="batt-volts" style="color: #f8fafc;">-- V</strong> (<span id="batt-pct">--%</span>)</div>
      <div id="last-ping">Telemetry: Awaiting Ingestion</div>
    </footer>
  </div>

  <script>
    function getWifiQualityClient(rssi) {
      if (typeof rssi !== 'number' || Number.isNaN(rssi) || rssi === 0) {
        return 'N/A';
      }
      if (rssi >= -50) return 'Excellent';
      if (rssi >= -65) return 'Good';
      if (rssi >= -75) return 'Fair / Usable';
      if (rssi >= -85) return 'Weak / Poor';
      return 'Very Weak / Unstable';
    }

    function getWifiColor(rssi) {
      if (typeof rssi !== 'number' || Number.isNaN(rssi) || rssi === 0) return '#64748b';
      if (rssi >= -65) return '#10b981';
      if (rssi >= -75) return '#f59e0b';
      return '#ef4444';
    }

    // 1. Live Real-Time Clock on Top Center
    function updateLiveClock() {
      const now = new Date();

      let hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      const formattedTime = hours + ':' + minutes + ':' + seconds + ' ' + ampm;

      const options = { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' };
      const formattedDate = now.toLocaleDateString('en-IN', options);

      document.getElementById('live-time').innerText = formattedTime;
      document.getElementById('live-date').innerText = formattedDate;
    }
    setInterval(updateLiveClock, 1000);
    updateLiveClock();

    function formatTankTimestamp(isoString) {
      if (!isoString) return 'Awaiting telemetry...';
      const date = new Date(isoString);
      const diffSec = Math.floor((new Date() - date) / 1000);

      const dStr = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      let hours = date.getHours();
      const min = String(date.getMinutes()).padStart(2, '0');
      const sec = String(date.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      const tStr = hours + ':' + min + ':' + sec + ' ' + ampm;

      let relative = diffSec < 60 ? (diffSec + 's ago') : (Math.floor(diffSec / 60) + 'm ago');
      return dStr + ' ' + tStr + ' (' + relative + ')';
    }

    // 2. Fetch Telemetry and Refresh UI
    async function updateDashboard() {
      try {
        const res = await fetch('/api/data');
        const d = await res.json();

        // Downstairs Indoor ESP32
        const inLed = document.getElementById('indoor-led');
        const inTxt = document.getElementById('indoor-status');
        const inWifi = document.getElementById('indoor-wifi');

        if (d.indoorOnline) {
          inLed.className = 'led active';
          inTxt.innerText = 'ONLINE';
          inTxt.style.color = 'var(--online)';
        } else {
          inLed.className = 'led';
          inTxt.innerText = 'OFFLINE';
          inTxt.style.color = 'var(--offline)';
        }

        if (typeof d.wifiRssi === 'number' && !Number.isNaN(d.wifiRssi) && d.wifiRssi !== 0) {
          const qLabel = d.wifiQuality || getWifiQualityClient(d.wifiRssi);
          inWifi.innerText = 'Wi-Fi: ' + d.wifiRssi + ' dBm (' + qLabel + ')';
          inWifi.style.color = getWifiColor(d.wifiRssi);
        } else {
          inWifi.innerText = 'Wi-Fi: -- dBm (Awaiting RSSI)';
          inWifi.style.color = '#64748b';
        }

        // Rooftop Transmitter ESP32
        const tankLed = document.getElementById('tank-led');
        const tankTxt = document.getElementById('tank-status');
        const tankSub = document.getElementById('tank-sub');
        if (d.tankOnline) {
          tankLed.className = 'led active';
          tankTxt.innerText = 'ACTIVE';
          tankTxt.style.color = 'var(--online)';
          tankSub.innerText = 'Boot #' + d.bootCount + ' | 60s Sleep';
        } else {
          tankLed.className = 'led';
          tankTxt.innerText = 'OFFLINE';
          tankTxt.style.color = 'var(--offline)';
          tankSub.innerText = 'Check Rooftop Power';
        }

        // Fresh Water Sensor JSN-SR04T #1
        const fSLed = document.getElementById('fresh-sensor-led');
        const fSTxt = document.getElementById('fresh-sensor-status');
        const fSSub = document.getElementById('fresh-sensor-sub');
        if (d.freshSensorOk) {
          fSLed.className = 'led active';
          fSTxt.innerText = 'TRANSMITTING';
          fSTxt.style.color = 'var(--online)';
          fSSub.innerText = 'Echo: ' + d.freshCm.toFixed(1) + ' cm';
        } else {
          fSLed.className = 'led';
          fSTxt.innerText = 'FAULT / NO ECHO';
          fSTxt.style.color = 'var(--offline)';
          fSSub.innerText = 'Check Probe Wiring';
        }

        // Salt Water Sensor JSN-SR04T #2
        const sSLed = document.getElementById('salt-sensor-led');
        const sSTxt = document.getElementById('salt-sensor-status');
        const sSSub = document.getElementById('salt-sensor-sub');
        if (d.saltSensorOk) {
          sSLed.className = 'led active';
          sSTxt.innerText = 'TRANSMITTING';
          sSTxt.style.color = 'var(--online)';
          sSSub.innerText = 'Echo: ' + d.saltCm.toFixed(1) + ' cm';
        } else {
          sSLed.className = 'led';
          sSTxt.innerText = 'FAULT / NO ECHO';
          sSTxt.style.color = 'var(--offline)';
          sSSub.innerText = 'Check Probe Wiring';
        }

        // Fresh Tank Visual Fill & Individual Timestamp
        document.getElementById('fresh-pct').innerText = d.freshPercent.toFixed(1) + '%';
        document.getElementById('fresh-fill').style.height = d.freshPercent + '%';
        document.getElementById('fresh-cm-txt').innerText = d.freshCm.toFixed(1) + ' cm';
        document.getElementById('fresh-timestamp').innerText = formatTankTimestamp(d.freshLastUpdated);

        const fPill = document.getElementById('fresh-pill');
        if (d.freshPercent > 85) { fPill.innerText = 'NEAR CAPACITY'; fPill.style.color = '#38bdf8'; }
        else if (d.freshPercent < 25) { fPill.innerText = 'CRITICAL LOW'; fPill.style.color = '#f87171'; }
        else { fPill.innerText = 'NORMAL'; fPill.style.color = '#38bdf8'; }

        // Salt Tank Visual Fill & Individual Timestamp
        document.getElementById('salt-pct').innerText = d.saltPercent.toFixed(1) + '%';
        document.getElementById('salt-fill').style.height = d.saltPercent + '%';
        document.getElementById('salt-cm-txt').innerText = d.saltCm.toFixed(1) + ' cm';
        document.getElementById('salt-timestamp').innerText = formatTankTimestamp(d.saltLastUpdated);

        const sPill = document.getElementById('salt-pill');
        if (d.saltPercent > 85) { sPill.innerText = 'NEAR CAPACITY'; sPill.style.color = '#2dd4bf'; }
        else if (d.saltPercent < 25) { sPill.innerText = 'CRITICAL LOW'; sPill.style.color = '#f87171'; }
        else { sPill.innerText = 'NORMAL'; sPill.style.color = '#2dd4bf'; }

        // System Footer
        document.getElementById('batt-volts').innerText = d.batteryVoltage.toFixed(2) + ' V';
        document.getElementById('batt-pct').innerText = d.batteryPercent + '% capacity';

        const masterLed = document.getElementById('master-led');
        const syncTimer = document.getElementById('sync-timer');
        if (d.indoorOnline && d.tankOnline) {
          masterLed.className = 'led active';
          syncTimer.innerText = 'SYSTEM SYNCHRONIZED';
          syncTimer.style.color = 'var(--online)';
        } else {
          masterLed.className = 'led';
          syncTimer.innerText = 'LINK INTERRUPTED';
          syncTimer.style.color = 'var(--warning)';
        }

        if (d.indoorLastSeen) {
          const diff = Math.floor((new Date() - new Date(d.indoorLastSeen)) / 1000);
          document.getElementById('last-ping').innerText = 'Last bridge sync: ' + diff + 's ago';
        }
      } catch (err) {
        document.getElementById('sync-timer').innerText = 'SERVER OFFLINE';
      }
    }

    setInterval(updateDashboard, 2500);
    updateDashboard();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
