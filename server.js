const express = require('express');
const cors = require('cors');
const app = express();

const PORT = process.env.PORT || 3000;
const API_SECRET = process.env.API_SECRET || "MyTankSecret2026";

app.use(cors());
app.use(express.json());

// In-memory telemetry cache
let latestData = {
  freshPercent: 0.0,
  freshCm: 0.0,
  saltPercent: 0.0,
  saltCm: 0.0,
  batteryVoltage: 0.0,
  bootCount: 0,
  lastUpdated: null
};

// Endpoint 1: Telemetry receiver from Indoor ESP32
app.post('/api/telemetry', (req, res) => {
  const authHeader = req.headers['x-api-key'];
  if (authHeader !== API_SECRET) {
    return res.status(401).json({ error: "Unauthorized access" });
  }

  const { freshPercent, freshCm, saltPercent, saltCm, batteryVoltage, bootCount } = req.body;

  latestData = {
    freshPercent: Number(freshPercent) || 0.0,
    freshCm: Number(freshCm) || 0.0,
    saltPercent: Number(saltPercent) || 0.0,
    saltCm: Number(saltCm) || 0.0,
    batteryVoltage: Number(batteryVoltage) || 0.0,
    bootCount: Number(bootCount) || 0,
    lastUpdated: new Date().toISOString()
  };

  console.log(`[DATA] Fresh: ${latestData.freshPercent}% | Salt: ${latestData.saltPercent}% | Batt: ${latestData.batteryVoltage}V`);
  return res.status(200).json({ status: "success", received: latestData });
});

// Endpoint 2: Real-time JSON data for dashboard polling
app.get('/api/data', (req, res) => {
  res.json(latestData);
});

// Endpoint 3: Mobile-First Glassmorphic Dashboard
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rooftop Tank Monitor</title>
  <style>
    :root {
      --bg: #090d16;
      --card-bg: rgba(22, 30, 49, 0.7);
      --fresh-primary: #0284c7;
      --fresh-accent: #38bdf8;
      --salt-primary: #0f766e;
      --salt-accent: #2dd4bf;
      --text-main: #f1f5f9;
      --text-sub: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text-main);
      padding: 20px 14px;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    header { text-align: center; margin-bottom: 24px; width: 100%; max-width: 520px; }
    header h1 { font-size: 1.45rem; font-weight: 700; letter-spacing: -0.5px; }
    header p { color: var(--text-sub); font-size: 0.85rem; margin-top: 4px; }
    
    .grid { display: flex; flex-direction: column; gap: 18px; width: 100%; max-width: 520px; }
    
    .card {
      background: var(--card-bg);
      border-radius: 20px;
      padding: 20px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(12px);
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4);
    }
    .card-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; }
    .tank-title { font-size: 1.05rem; font-weight: 600; }
    .tank-dist { font-size: 0.85rem; color: var(--text-sub); }
    
    .tank-visual {
      height: 130px;
      background: rgba(10, 15, 26, 0.8);
      border-radius: 14px;
      position: relative;
      overflow: hidden;
      border: 1.5px solid rgba(255, 255, 255, 0.07);
    }
    .water-fill {
      position: absolute;
      bottom: 0;
      width: 100%;
      height: 0%;
      transition: height 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .fresh-fill { background: linear-gradient(180deg, var(--fresh-accent), var(--fresh-primary)); }
    .salt-fill { background: linear-gradient(180deg, var(--salt-accent), var(--salt-primary)); }
    
    .card-bottom {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 14px;
    }
    .percent-val { font-size: 2.1rem; font-weight: 800; line-height: 1; }
    .tag { font-size: 0.75rem; color: var(--text-sub); text-transform: uppercase; letter-spacing: 0.6px; }
    
    .meta-card {
      background: rgba(15, 23, 42, 0.5);
      border-radius: 14px;
      padding: 12px 18px;
      width: 100%;
      max-width: 520px;
      margin-top: 18px;
      border: 1px solid rgba(255, 255, 255, 0.05);
      display: flex;
      justify-content: space-between;
      font-size: 0.8rem;
      color: var(--text-sub);
    }
    .dot { height: 8px; width: 8px; border-radius: 50%; display: inline-block; margin-right: 5px; background: #64748b; }
    .dot-online { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
    .dot-stale { background: #eab308; }
  </style>
</head>
<body>
  <header>
    <h1>Dual Water Monitor</h1>
    <p>Live Rooftop Ultrasonic Telemetry</p>
  </header>

  <div class="grid">
    <!-- Fresh Water Tank -->
    <div class="card">
      <div class="card-top">
        <span class="tank-title">Fresh Water Tank</span>
        <span class="tank-dist" id="fresh-cm">-- cm</span>
      </div>
      <div class="tank-visual">
        <div class="water-fill fresh-fill" id="fresh-bar"></div>
      </div>
      <div class="card-bottom">
        <div class="percent-val" id="fresh-pct">--%</div>
        <div class="tag">Drinking / Household</div>
      </div>
    </div>

    <!-- Salt Water Tank -->
    <div class="card">
      <div class="card-top">
        <span class="tank-title">Salt Water Tank</span>
        <span class="tank-dist" id="salt-cm">-- cm</span>
      </div>
      <div class="tank-visual">
        <div class="water-fill salt-fill" id="salt-bar"></div>
      </div>
      <div class="card-bottom">
        <div class="percent-val" id="salt-pct">--%</div>
        <div class="tag">Groundwater Line</div>
      </div>
    </div>
  </div>

  <div class="meta-card">
    <div><span class="dot" id="status-dot"></span><span id="node-status">Connecting...</span></div>
    <div>Solar Battery: <span id="batt-volts">-- V</span></div>
    <div id="sync-time">Sync: --</div>
  </div>

  <script>
    async function fetchLevels() {
      try {
        const res = await fetch('/api/data');
        const d = await res.json();
        
        if (!d.lastUpdated) {
          document.getElementById('node-status').innerText = 'Awaiting 1st Packet';
          return;
        }

        document.getElementById('fresh-pct').innerText = d.freshPercent.toFixed(1) + '%';
        document.getElementById('fresh-bar').style.height = d.freshPercent + '%';
        document.getElementById('fresh-cm').innerText = d.freshCm.toFixed(0) + ' cm dist';

        document.getElementById('salt-pct').innerText = d.saltPercent.toFixed(1) + '%';
        document.getElementById('salt-bar').style.height = d.saltPercent + '%';
        document.getElementById('salt-cm').innerText = d.saltCm.toFixed(0) + ' cm dist';

        document.getElementById('batt-volts').innerText = d.batteryVoltage.toFixed(2) + 'V';

        const secondsAgo = Math.floor((new Date() - new Date(d.lastUpdated)) / 1000);
        document.getElementById('sync-time').innerText = secondsAgo + 's ago';

        const dot = document.getElementById('status-dot');
        const statusText = document.getElementById('node-status');
        if (secondsAgo < 180) {
          dot.className = 'dot dot-online';
          statusText.innerText = 'Rooftop Online';
        } else {
          dot.className = 'dot dot-stale';
          statusText.innerText = 'Node Offline';
        }
      } catch (err) {
        document.getElementById('node-status').innerText = 'Server Disconnected';
      }
    }
    setInterval(fetchLevels, 3000);
    fetchLevels();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});