import crypto from 'node:crypto';
import http from 'node:http';
import {
  addWorker,
  removeWorker,
  setDisabled,
  setKey,
  setModel,
  setRoute,
  showConfig,
} from './config-cmd.mjs';
import { detectEnvironment } from './detect.mjs';
import { runDoctor } from './doctor.mjs';
import { runFanout } from './fanout.mjs';
import { readHistory } from './history.mjs';
import { fetchProviderModels } from './models.mjs';
import { routeTask } from './router.mjs';
import { runWorker } from './workers.mjs';

const FLOW_MODES = ['review', 'debate', 'plan', 'implement', 'fix', 'deploy'];

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function computeRoutesPlan(detect, config) {
  return FLOW_MODES.map((mode) => {
    const plan = routeTask(mode, detect, config, { mode, conductor: null });
    return {
      mode,
      parallel: Boolean(plan.parallel),
      writeSafety: plan.writeSafety || 'read-only-parallel',
      requiresConfirmation: Boolean(plan.requiresConfirmation),
      workers: Array.isArray(plan.workers) ? plan.workers : [],
      deployTargets: Array.isArray(plan.deployTargets) ? plan.deployTargets : [],
      configuredOrder: Array.isArray(config?.routes?.[mode]) ? config.routes[mode] : [],
      rationale: plan.rationale || '',
    };
  });
}

function renderPanelHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="dark light" />
  <title>orcdeck — Orchestration Control Panel</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" />
  <style>
    :root {
      color-scheme: dark light;

      --bg-dark: #09090B;
      --sidebar-dark: #0E0E11;
      --card-dark: #111114;
      --elev-dark: #18181B;
      --elev-hover-dark: #222227;
      --border-dark: rgba(255, 255, 255, 0.08);
      --border-strong-dark: rgba(255, 255, 255, 0.16);
      --text-dark: #FAFAFA;
      --muted-dark: #A1A1AA;
      --primary-dark: #6366F1;
      --primary-hover-dark: #818CF8;
      --primary-soft-dark: rgba(99, 102, 241, 0.14);
      --success-dark: #10B981;
      --success-soft-dark: rgba(16, 185, 129, 0.14);
      --warn-dark: #F59E0B;
      --warn-soft-dark: rgba(245, 158, 11, 0.14);
      --danger-dark: #EF4444;
      --danger-soft-dark: rgba(239, 68, 68, 0.14);
      --shadow-dark: 0 1px 2px rgba(0, 0, 0, 0.35);

      --bg-light: #F4F4F5;
      --sidebar-light: #FFFFFF;
      --card-light: #FFFFFF;
      --elev-light: #F4F4F5;
      --elev-hover-light: #E4E4E7;
      --border-light: #E4E4E7;
      --border-strong-light: #D4D4D8;
      --text-light: #09090B;
      --muted-light: #52525B;
      --primary-light: #4F46E5;
      --primary-hover-light: #4338CA;
      --primary-soft-light: rgba(79, 70, 229, 0.1);
      --success-light: #059669;
      --success-soft-light: rgba(5, 150, 105, 0.1);
      --warn-light: #D97706;
      --warn-soft-light: rgba(217, 119, 6, 0.12);
      --danger-light: #DC2626;
      --danger-soft-light: rgba(220, 38, 38, 0.1);
      --shadow-light: 0 1px 2px rgba(9, 9, 11, 0.05);

      --bg: var(--bg-dark);
      --sidebar: var(--sidebar-dark);
      --card: var(--card-dark);
      --elev: var(--elev-dark);
      --elev-hover: var(--elev-hover-dark);
      --border: var(--border-dark);
      --border-strong: var(--border-strong-dark);
      --text: var(--text-dark);
      --muted: var(--muted-dark);
      --primary: var(--primary-dark);
      --primary-hover: var(--primary-hover-dark);
      --primary-soft: var(--primary-soft-dark);
      --success: var(--success-dark);
      --success-soft: var(--success-soft-dark);
      --warn: var(--warn-dark);
      --warn-soft: var(--warn-soft-dark);
      --danger: var(--danger-dark);
      --danger-soft: var(--danger-soft-dark);
      --shadow: var(--shadow-dark);

      --font-sans: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

      accent-color: var(--primary);
      caret-color: var(--primary);
      scrollbar-color: var(--border-strong) var(--bg);
    }

    @media (prefers-color-scheme: light) {
      :root {
        --bg: var(--bg-light);
        --sidebar: var(--sidebar-light);
        --card: var(--card-light);
        --elev: var(--elev-light);
        --elev-hover: var(--elev-hover-light);
        --border: var(--border-light);
        --border-strong: var(--border-strong-light);
        --text: var(--text-light);
        --muted: var(--muted-light);
        --primary: var(--primary-light);
        --primary-hover: var(--primary-hover-light);
        --primary-soft: var(--primary-soft-light);
        --success: var(--success-light);
        --success-soft: var(--success-soft-light);
        --warn: var(--warn-light);
        --warn-soft: var(--warn-soft-light);
        --danger: var(--danger-light);
        --danger-soft: var(--danger-soft-light);
        --shadow: var(--shadow-light);
      }
    }

    @supports (color: light-dark(white, black)) {
      :root {
        --bg: light-dark(var(--bg-light), var(--bg-dark));
        --sidebar: light-dark(var(--sidebar-light), var(--sidebar-dark));
        --card: light-dark(var(--card-light), var(--card-dark));
        --elev: light-dark(var(--elev-light), var(--elev-dark));
        --elev-hover: light-dark(var(--elev-hover-light), var(--elev-hover-dark));
        --border: light-dark(var(--border-light), var(--border-dark));
        --border-strong: light-dark(var(--border-strong-light), var(--border-strong-dark));
        --text: light-dark(var(--text-light), var(--text-dark));
        --muted: light-dark(var(--muted-light), var(--muted-dark));
        --primary: light-dark(var(--primary-light), var(--primary-dark));
        --primary-hover: light-dark(var(--primary-hover-light), var(--primary-hover-dark));
        --primary-soft: light-dark(var(--primary-soft-light), var(--primary-soft-dark));
        --success: light-dark(var(--success-light), var(--success-dark));
        --success-soft: light-dark(var(--success-soft-light), var(--success-soft-dark));
        --warn: light-dark(var(--warn-light), var(--warn-dark));
        --warn-soft: light-dark(var(--warn-soft-light), var(--warn-soft-dark));
        --danger: light-dark(var(--danger-light), var(--danger-dark));
        --danger-soft: light-dark(var(--danger-soft-light), var(--danger-soft-dark));
        --shadow: light-dark(var(--shadow-light), var(--shadow-dark));
      }
    }

    * { box-sizing: border-box; }
    ::selection { background: var(--primary); color: #FFFFFF; }

    html, body {
      margin: 0;
      min-height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .mono {
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
    }

    .skip-link {
      position: absolute;
      left: -9999px;
      top: 0;
      padding: 8px 14px;
      background: var(--primary);
      color: #FFFFFF;
      font-weight: 600;
      border-radius: 6px;
      text-decoration: none;
      z-index: 300;
    }
    .skip-link:focus { left: 12px; top: 12px; }

    :focus-visible {
      outline: 2px solid var(--primary);
      outline-offset: 2px;
    }

    /* App Shell */
    .shell {
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      min-height: 100vh;
    }

    /* Sidebar */
    .sidebar {
      background: var(--sidebar);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      padding: 18px 14px 16px;
      gap: 20px;
      position: sticky;
      top: 0;
      height: 100vh;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 8px 14px;
      border-bottom: 1px solid var(--border);
    }

    .brand-mark {
      width: 28px;
      height: 28px;
      border-radius: 7px;
      background: var(--primary);
      color: #FFFFFF;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }

    .brand-name {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.2;
    }

    .brand-sub {
      font-size: 12px;
      color: var(--muted);
      line-height: 1.2;
    }

    .nav-section {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      padding: 0 10px 4px;
      letter-spacing: 0.02em;
    }

    .nav-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 500;
      padding: 9px 10px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      cursor: pointer;
      text-align: left;
      transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
    }

    .nav-btn:hover {
      background: var(--elev);
      color: var(--text);
    }

    .nav-btn[aria-current="page"] {
      background: var(--elev);
      border-color: var(--border);
      color: var(--text);
      font-weight: 600;
    }

    .nav-btn-left {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }

    .nav-btn[aria-current="page"] svg {
      color: var(--primary);
    }

    .nav-count {
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: var(--muted);
      background: var(--bg);
      border: 1px solid var(--border);
      padding: 1px 7px;
      border-radius: 999px;
    }

    .sidebar-footer {
      margin-top: auto;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .scope-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .scope-title {
      font-size: 12px;
      font-weight: 500;
      color: var(--muted);
      padding: 0 2px;
    }

    .segmented {
      display: grid;
      grid-template-columns: 1fr 1fr;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 3px;
      gap: 3px;
    }

    .seg-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--muted);
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
    }

    .seg-btn[aria-pressed="true"] {
      background: var(--card);
      color: var(--text);
      box-shadow: var(--shadow);
    }

    .theme-btn {
      appearance: none;
      width: 100%;
      border: 1px solid var(--border);
      background: var(--elev);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 13px;
      font-weight: 500;
      padding: 8px 10px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
    }
    .theme-btn:hover { background: var(--elev-hover); border-color: var(--border-strong); }

    /* Main Workspace */
    .workspace {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .topbar {
      min-height: 64px;
      padding: 14px 28px;
      border-bottom: 1px solid var(--border);
      background: var(--sidebar);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .topbar-left h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.25;
    }

    .topbar-sub {
      margin: 2px 0 0;
      font-size: 13px;
      color: var(--muted);
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .live-pill {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--elev);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 11px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      cursor: pointer;
    }
    .live-pill:hover { border-color: var(--border-strong); }
    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
    }
    .live-pill[data-live="false"] .live-dot { background: var(--muted); }

    /* Buttons */
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--elev);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 13px;
      font-weight: 600;
      padding: 7px 13px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      transition: background 120ms ease, border-color 120ms ease;
    }
    .btn:hover:not(:disabled) { background: var(--elev-hover); border-color: var(--border-strong); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }

    .btn-primary {
      background: var(--primary);
      border-color: var(--primary);
      color: #FFFFFF;
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--primary-hover);
      border-color: var(--primary-hover);
    }

    .btn-sm {
      font-size: 12px;
      padding: 5px 10px;
      border-radius: 6px;
    }

    .btn-danger {
      color: var(--danger);
      border-color: var(--border);
      background: transparent;
    }
    .btn-danger:hover:not(:disabled) {
      background: var(--danger-soft);
      border-color: var(--danger);
    }

    /* Main Content Container */
    .main-content {
      padding: 24px 28px 40px;
      max-width: 1320px;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .view { display: none; flex-direction: column; gap: 20px; }
    .view.active { display: flex; }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }

    .kpi-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
      box-shadow: var(--shadow);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .kpi-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
    }

    .kpi-value {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
    }

    .kpi-meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Cards */
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      box-shadow: var(--shadow);
      overflow: hidden;
    }

    .card-header {
      padding: 15px 18px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .card-header h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .card-sub {
      margin: 2px 0 0;
      font-size: 13px;
      color: var(--muted);
    }

    .card-body {
      padding: 16px 18px;
    }

    /* Badges */
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--elev);
      color: var(--muted);
      white-space: nowrap;
    }
    .badge-ok { background: var(--success-soft); color: var(--success); border-color: transparent; }
    .badge-warn { background: var(--warn-soft); color: var(--warn); border-color: transparent; }
    .badge-err { background: var(--danger-soft); color: var(--danger); border-color: transparent; }
    .badge-primary { background: var(--primary-soft); color: var(--primary); border-color: transparent; }

    /* Visual Flow Map */
    .flow-list {
      display: flex;
      flex-direction: column;
    }

    .flow-row {
      padding: 14px 18px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .flow-row:last-child { border-bottom: 0; }

    .flow-main {
      display: grid;
      grid-template-columns: 168px minmax(0, 1fr) auto;
      align-items: center;
      gap: 14px;
    }

    .flow-cmd {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .cmd-name {
      font-family: var(--font-mono);
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
    }

    .flow-lane {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      min-width: 0;
    }

    .flow-node {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--elev);
      font-size: 13px;
      font-weight: 500;
      color: var(--text);
    }

    .flow-node.conductor {
      background: var(--primary-soft);
      border-color: transparent;
      color: var(--primary);
      font-weight: 600;
    }

    .flow-node .node-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
      flex-shrink: 0;
    }

    .flow-node .node-role {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--muted);
    }

    .flow-arrow {
      color: var(--muted);
      font-size: 14px;
      user-select: none;
    }

    .flow-editor {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      background: var(--elev);
      border: 1px solid var(--border);
      border-radius: 8px;
      flex-wrap: wrap;
    }

    .flow-editor input {
      flex: 1 1 240px;
      min-width: 180px;
    }

    /* Activity Table */
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    th {
      text-align: left;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      padding: 10px 16px;
      border-bottom: 1px solid var(--border);
      background: var(--elev);
    }

    td {
      padding: 11px 16px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }

    tr:last-child td { border-bottom: 0; }

    .lat-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .lat-bar-track {
      width: 72px;
      height: 6px;
      border-radius: 999px;
      background: var(--elev);
      overflow: hidden;
      flex-shrink: 0;
    }

    .lat-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--primary);
    }

    /* Two-column Workers layout */
    .two-col {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.95fr);
      gap: 20px;
      align-items: start;
    }
    .two-col > *, .stack > *, .doctor-grid > * { min-width: 0; }

    .stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .worker-list {
      display: flex;
      flex-direction: column;
    }

    .worker-row {
      padding: 12px 18px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .worker-row:last-child { border-bottom: 0; }

    .worker-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .worker-model-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .model-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      min-width: 44px;
    }

    .model-input {
      flex: 1 1 190px;
      min-width: 0;
      padding: 5px 9px !important;
      font-size: 12px !important;
      border-radius: 6px !important;
    }

    .tab-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 3px;
      gap: 3px;
      margin-bottom: 14px;
    }

    .tab-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--muted);
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      padding: 7px 8px;
      border-radius: 6px;
      cursor: pointer;
    }

    .tab-btn[aria-selected="true"] {
      background: var(--card);
      color: var(--text);
      box-shadow: var(--shadow);
    }

    .tab-pane { display: none; }
    .tab-pane.active { display: flex; flex-direction: column; gap: 14px; }

    .check-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--text);
      cursor: pointer;
    }
    .check-row input[type="checkbox"] {
      width: 16px;
      height: 16px;
      margin: 0;
      cursor: pointer;
    }

    .worker-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .worker-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .worker-name {
      font-family: var(--font-mono);
      font-size: 13px;
      font-weight: 600;
    }

    .worker-meta {
      font-size: 12px;
      color: var(--muted);
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .worker-controls {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .ping-res {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--muted);
    }
    .ping-res.ok { color: var(--success); }
    .ping-res.err { color: var(--danger); }

    /* Accessible Toggle Switch */
    .switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 38px;
      height: 22px;
      cursor: pointer;
      flex-shrink: 0;
    }

    .switch input {
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      position: absolute;
      inset: 0;
      cursor: pointer;
      z-index: 2;
    }

    .slider {
      position: absolute;
      inset: 0;
      background: var(--border-strong);
      border-radius: 999px;
      transition: background 140ms ease;
    }

    .slider::before {
      content: "";
      position: absolute;
      width: 16px;
      height: 16px;
      left: 3px;
      top: 3px;
      background: #FFFFFF;
      border-radius: 50%;
      transition: transform 140ms ease;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    }

    .switch input:checked + .slider {
      background: var(--success);
    }

    .switch input:checked + .slider::before {
      transform: translateX(16px);
    }

    .switch input:focus-visible + .slider {
      outline: 2px solid var(--primary);
      outline-offset: 2px;
    }

    /* Forms */
    .form-grid {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .field label {
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
    }

    .field-hint {
      font-size: 12px;
      color: var(--muted);
    }

    input[type="text"],
    input[type="password"],
    input[type="url"],
    select {
      width: 100%;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      padding: 8px 11px;
      border-radius: 8px;
      transition: border-color 120ms ease;
    }

    input:focus, select:focus {
      border-color: var(--primary);
      outline: none;
      box-shadow: 0 0 0 2px var(--primary-soft);
    }

    .inline-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .divider {
      height: 1px;
      background: var(--border);
      margin: 4px 0;
    }

    .empty-state {
      padding: 28px 18px;
      text-align: center;
      color: var(--muted);
      font-size: 13px;
    }

    /* Doctor Grid */
    .doctor-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
    }

    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      background: var(--card);
      border: 1px solid var(--border-strong);
      color: var(--text);
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 160ms ease, transform 160ms ease;
      z-index: 250;
      max-width: 360px;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    @media (max-width: 1080px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .two-col, .doctor-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 880px) {
      .shell { grid-template-columns: minmax(0, 1fr); }
      .sidebar {
        position: static;
        height: auto;
        min-width: 0;
        max-width: 100%;
        border-right: 0;
        border-bottom: 1px solid var(--border);
        padding: 12px 16px;
        gap: 12px;
      }
      .brand { padding-bottom: 10px; }
      .nav-section {
        flex-direction: row;
        overflow-x: auto;
        gap: 6px;
      }
      .nav-label { display: none; }
      .nav-btn { white-space: nowrap; flex-shrink: 0; }
      .sidebar-footer {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        padding-top: 10px;
      }
      .theme-btn { width: auto; }
      .topbar { padding: 14px 16px; }
      .main-content { padding: 16px 16px 32px; }
      .flow-main { grid-template-columns: 1fr; gap: 8px; }
    }

    @media (max-width: 520px) {
      .kpi-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#content">Skip to main content</a>
  <div class="shell">
    <aside class="sidebar" aria-label="Primary navigation">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
            <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
          </svg>
        </div>
        <div>
          <div class="brand-name">orcdeck</div>
          <div class="brand-sub">/orc control panel</div>
        </div>
      </div>

      <nav class="nav-section" aria-label="Views">
        <div class="nav-label">Workspace</div>
        <button type="button" class="nav-btn" data-view="overview" aria-current="page">
          <span class="nav-btn-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 5-6"/></svg>
            <span>Overview &amp; Flow</span>
          </span>
          <span class="nav-count" id="navFlowCount">6</span>
        </button>
        <button type="button" class="nav-btn" data-view="workers">
          <span class="nav-btn-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/><circle cx="8" cy="7" r="1"/><circle cx="8" cy="17" r="1"/></svg>
            <span>Workers &amp; Routers</span>
          </span>
          <span class="nav-count" id="navWorkerCount">0</span>
        </button>
        <button type="button" class="nav-btn" data-view="doctor">
          <span class="nav-btn-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
            <span>Doctor &amp; Diagnostics</span>
          </span>
          <span class="nav-count" id="navDoctorBadge">—</span>
        </button>
      </nav>

      <div class="sidebar-footer">
        <div class="scope-group">
          <div class="scope-title">Config Write Scope</div>
          <div class="segmented" role="group" aria-label="Config write scope">
            <button type="button" class="seg-btn" data-scope="global" aria-pressed="true">Global</button>
            <button type="button" class="seg-btn" data-scope="project" aria-pressed="false">Project</button>
          </div>
        </div>
        <button type="button" id="themeToggle" class="theme-btn">
          <span id="themeLabel">Theme: Auto</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
        </button>
      </div>
    </aside>

    <div class="workspace">
      <header class="topbar">
        <div class="topbar-left">
          <h1 id="viewTitle">Overview &amp; Flow</h1>
          <p class="topbar-sub" id="viewSub">Visual orchestration routes and live IDE telemetry for /orc</p>
        </div>
        <div class="topbar-actions">
          <button type="button" id="liveToggle" class="live-pill" data-live="true" aria-pressed="true">
            <span class="live-dot" aria-hidden="true"></span>
            <span id="liveText">Live · 4s</span>
          </button>
          <button type="button" id="refreshBtn" class="btn">Refresh</button>
        </div>
      </header>

      <main id="content" class="main-content" tabindex="-1">
        <!-- VIEW 1: OVERVIEW & FLOW -->
        <section id="view-overview" class="view active" aria-label="Overview and Orchestration Flow">
          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Active Workers</span>
                <span class="badge badge-ok" id="kpiWorkersBadge">Ready</span>
              </div>
              <div class="kpi-value mono" id="kpiWorkersVal">0</div>
              <div class="kpi-meta" id="kpiWorkersMeta">Scanning local CLIs and APIs…</div>
            </div>

            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Routing Modes</span>
                <span class="badge badge-primary">Deterministic</span>
              </div>
              <div class="kpi-value mono" id="kpiRoutesVal">6</div>
              <div class="kpi-meta">review · debate · plan · implement · fix · deploy</div>
            </div>

            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Avg Latency</span>
                <span class="badge" id="kpiRunsBadge">0 runs</span>
              </div>
              <div class="kpi-value mono" id="kpiLatencyVal">—</div>
              <div class="kpi-meta" id="kpiLatencyMeta">From sanitized local history</div>
            </div>

            <div class="kpi-card">
              <div class="kpi-top">
                <span class="kpi-label">Doctor Health</span>
                <button type="button" id="quickDoctorBtn" class="btn btn-sm">Run Doctor</button>
              </div>
              <div class="kpi-value" id="kpiDoctorVal">Ready</div>
              <div class="kpi-meta" id="kpiDoctorMeta">Click Run Doctor to probe CLIs &amp; APIs</div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2>Visual Orchestration Flow Map</h2>
                <p class="card-sub">Live worker pipelines resolved when you invoke <span class="mono">/orc &lt;mode&gt;</span> inside your IDE</p>
              </div>
              <span class="badge">Zero-token routing</span>
            </div>
            <div id="flowList" class="flow-list">
              <div class="empty-state">Loading orchestration routes…</div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2>Live Activity Monitor</h2>
                <p class="card-sub">Auto-refreshes every 4 seconds from sanitized local run telemetry (zero prompts or secrets stored)</p>
              </div>
              <span class="badge mono" id="historyCount">0 entries</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Mode</th>
                    <th>Workers</th>
                    <th>Status</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody id="historyBody">
                  <tr><td colspan="5" class="empty-state">No runs recorded yet. Trigger /orc review or /orc debate from your IDE.</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- VIEW 2: WORKERS & ROUTERS -->
        <section id="view-workers" class="view" aria-label="Workers and Routers Configuration">
          <div class="two-col">
            <div class="stack">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h2>Coding Agent CLIs</h2>
                    <p class="card-sub">Toggle installed CLIs for routing and test responsiveness</p>
                  </div>
                  <span class="badge mono" id="cliCountBadge">0 / 9 installed</span>
                </div>
                <div id="cliList" class="worker-list"></div>
              </div>

              <div class="card">
                <div class="card-header">
                  <div>
                    <h2>API Providers &amp; Multi-Model Routers</h2>
                    <p class="card-sub">Direct API providers and custom multi-model aliases (e.g. 9router, OpenRouter)</p>
                  </div>
                  <span class="badge mono" id="apiCountBadge">0 configured</span>
                </div>
                <div id="apiList" class="worker-list"></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h2>Add &amp; Connect</h2>
                  <p class="card-sub">Save API keys, register multi-model router aliases, or plug in any external CLI</p>
                </div>
              </div>
              <div class="card-body">
                <div class="tab-bar" role="tablist" aria-label="Add worker or credential">
                  <button type="button" class="tab-btn" role="tab" data-add-tab="key" aria-selected="true">API Key</button>
                  <button type="button" class="tab-btn" role="tab" data-add-tab="model" aria-selected="false">Add Model</button>
                  <button type="button" class="tab-btn" role="tab" data-add-tab="cli" aria-selected="false">Add CLI</button>
                </div>

                <!-- TAB 1: API KEY & DISCOVERY -->
                <form id="keyForm" class="tab-pane active" data-tab-pane="key" novalidate>
                  <div class="field">
                    <label for="providerSelect">Provider / Router</label>
                    <select id="providerSelect">
                      <option value="9router">9router (Local Multi-Model Router)</option>
                      <option value="openrouter">OpenRouter</option>
                      <option value="deepseek">DeepSeek API</option>
                      <option value="openai">OpenAI API</option>
                      <option value="anthropic">Anthropic API</option>
                      <option value="gemini-api">Gemini API</option>
                      <option value="ollama">Ollama (Local)</option>
                    </select>
                  </div>

                  <div class="field">
                    <label for="keyValue">API Key</label>
                    <input id="keyValue" type="password" placeholder="sk-..." aria-describedby="keyHint" autocorrect="off" autocapitalize="none" spellcheck="false" autocomplete="off" />
                    <span id="keyHint" class="field-hint">Saved locally with 0600 permissions; never returned by /api/state.</span>
                  </div>

                  <div class="field">
                    <label for="baseUrlInput">Custom Base URL (optional)</label>
                    <input id="baseUrlInput" type="url" placeholder="http://127.0.0.1:20128/v1/chat/completions" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <div class="inline-row">
                    <button type="submit" class="btn btn-primary">Save Key</button>
                    <button type="button" id="fetchModelsBtn" class="btn">Fetch Live /v1/models</button>
                  </div>
                  <span id="modelsSummary" class="field-hint">Click Fetch Live /v1/models to populate model dropdowns and role suggestions.</span>
                </form>

                <!-- TAB 2: ADD MODEL ALIAS -->
                <form id="modelAliasForm" class="tab-pane" data-tab-pane="model" novalidate>
                  <div class="field">
                    <label for="aliasProviderSelect">Router / API Provider</label>
                    <select id="aliasProviderSelect">
                      <option value="9router">9router (Local Multi-Model Router)</option>
                      <option value="openrouter">OpenRouter</option>
                      <option value="deepseek">DeepSeek API</option>
                      <option value="openai">OpenAI API</option>
                      <option value="anthropic">Anthropic API</option>
                      <option value="gemini-api">Gemini API</option>
                      <option value="ollama">Ollama (Local)</option>
                    </select>
                  </div>

                  <div class="field">
                    <label for="modelSelect">Discovered Model ID</label>
                    <select id="modelSelect">
                      <option value="">Fetch models in API Key tab or type below…</option>
                    </select>
                  </div>

                  <div class="field">
                    <label for="aliasInput">Worker Alias Name</label>
                    <input id="aliasInput" type="text" placeholder="r-claude" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <div class="field">
                    <label for="manualModelInput">Model ID</label>
                    <input id="manualModelInput" type="text" list="modelSuggestions" placeholder="claude-sonnet-5-5" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <div class="inline-row">
                    <button type="button" id="addAliasBtn" class="btn btn-primary">Add Model Alias</button>
                  </div>
                </form>

                <!-- TAB 3: ADD CUSTOM CLI -->
                <form id="cliAddForm" class="tab-pane" data-tab-pane="cli" novalidate>
                  <div class="field">
                    <label for="cliAliasInput">CLI Worker Alias</label>
                    <input id="cliAliasInput" type="text" placeholder="aider" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <div class="field">
                    <label for="cliCommandInput">Binary / Command</label>
                    <input id="cliCommandInput" type="text" placeholder="aider" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <div class="field">
                    <label for="cliArgsInput">Args Template</label>
                    <input id="cliArgsInput" type="text" value="--model {model} --message {prompt}" aria-describedby="cliArgsHint" autocorrect="off" autocapitalize="none" spellcheck="false" />
                    <span id="cliArgsHint" class="field-hint">Use <span class="mono">{prompt}</span> and optional <span class="mono">{model}</span> placeholders.</span>
                  </div>

                  <div class="field">
                    <label for="cliModelInput">Default Model (optional)</label>
                    <input id="cliModelInput" type="text" list="modelSuggestions" placeholder="claude-sonnet-5-5" autocorrect="off" autocapitalize="none" spellcheck="false" />
                  </div>

                  <label class="check-row">
                    <input id="cliStdinInput" type="checkbox" />
                    <span>Pass prompt via stdin</span>
                  </label>

                  <div class="inline-row">
                    <button type="button" id="addCliBtn" class="btn btn-primary">Add Custom CLI</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <datalist id="modelSuggestions">
            <option value="claude-opus-5-5"></option>
            <option value="claude-sonnet-5-5"></option>
            <option value="gpt-6.2-sol"></option>
            <option value="gpt-6.2-astra"></option>
            <option value="gemini-4-neon"></option>
            <option value="gemini-3.5-flash-lite"></option>
            <option value="deepseek-v4-pro"></option>
            <option value="qwen3:32b"></option>
          </datalist>
        </section>

        <!-- VIEW 3: DOCTOR & DIAGNOSTICS -->
        <section id="view-doctor" class="view" aria-label="Doctor and Diagnostics">
          <div class="card">
            <div class="card-header">
              <div>
                <h2>Environment Diagnostics</h2>
                <p class="card-sub">Probes installed CLI binaries (<span class="mono">--version</span>) and verifies live API/router endpoints</p>
              </div>
              <button type="button" id="runDoctorBtn" class="btn btn-primary">Run Full Health Check</button>
            </div>
            <div class="card-body" id="doctorSummary">
              <span class="field-hint">Click <strong>Run Full Health Check</strong> to test all detected workers and routers.</span>
            </div>
          </div>

          <div class="doctor-grid">
            <div class="card">
              <div class="card-header">
                <h2>CLI Binary Probes</h2>
              </div>
              <div id="doctorCliList" class="worker-list">
                <div class="empty-state">No probe results yet.</div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h2>API &amp; Router Endpoints</h2>
              </div>
              <div id="doctorApiList" class="worker-list">
                <div class="empty-state">No probe results yet.</div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>

  <script>
    const TOKEN = new URLSearchParams(location.search).get('token') || '';
    if (TOKEN && history.replaceState) {
      const cleanUrl = location.pathname + location.hash;
      history.replaceState(null, '', cleanUrl);
    }

    let state = null;
    let currentScope = 'global';
    let currentView = 'overview';
    let editingRoute = null;
    let liveEnabled = true;
    let pollTimer = null;
    let toastTimer = null;
    let lastDoctor = null;

    const $ = (id) => document.getElementById(id);

    function esc(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg) {
      const el = $('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
    }

    async function api(path, opts = {}) {
      const res = await fetch(path, {
        ...opts,
        headers: {
          'content-type': 'application/json',
          'x-orcdeck-token': TOKEN,
          ...(opts.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
      return data;
    }

    const VIEW_META = {
      overview: {
        title: 'Overview & Flow',
        sub: 'Visual orchestration routes and live IDE telemetry for /orc',
      },
      workers: {
        title: 'Workers & Routers',
        sub: 'Enable or disable 9 coding CLIs, manage API keys, and register multi-model router aliases',
      },
      doctor: {
        title: 'Doctor & Diagnostics',
        sub: 'Verify local CLI binaries and live router / API endpoint connectivity',
      },
    };

    function switchView(view) {
      currentView = view;
      document.querySelectorAll('.nav-btn').forEach((btn) => {
        if (btn.dataset.view === view) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      });
      document.querySelectorAll('.view').forEach((sec) => {
        sec.classList.toggle('active', sec.id === 'view-' + view);
      });
      $('viewTitle').textContent = VIEW_META[view].title;
      $('viewSub').textContent = VIEW_META[view].sub;
    }

    function formatTime(iso) {
      if (!iso) return '—';
      try {
        const d = new Date(iso);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      } catch {
        return String(iso).slice(11, 19);
      }
    }

    function safetyBadge(mode, writeSafety) {
      if (mode === 'deploy' || writeSafety === 'confirmation-gated') {
        return '<span class="badge badge-warn">Confirmation gated</span>';
      }
      if (mode === 'implement' || mode === 'fix' || writeSafety === 'single-writer') {
        return '<span class="badge badge-primary">Single writer + review</span>';
      }
      return '<span class="badge badge-ok">Read-only parallel</span>';
    }

    function renderOverview() {
      const d = state.detect || {};
      const s = d.summary || {};
      const hist = Array.isArray(state.history) ? state.history : [];
      const routesPlan = Array.isArray(state.routesPlan) ? state.routesPlan : [];

      const totalActive = (s.availableWorkers || []).length;
      const cliCount = Number(s.cliCount || 0);
      const apiCount = Number(s.apiCount || 0);
      const customCount = Number(s.customCount || 0);

      $('kpiWorkersVal').textContent = String(totalActive);
      $('kpiWorkersMeta').textContent = cliCount + ' CLIs · ' + apiCount + ' APIs · ' + customCount + ' custom aliases';
      $('kpiWorkersBadge').textContent = totalActive > 0 ? 'Ready' : 'Setup needed';
      $('kpiWorkersBadge').className = 'badge ' + (totalActive > 0 ? 'badge-ok' : 'badge-warn');
      $('navWorkerCount').textContent = String(totalActive);
      $('navFlowCount').textContent = String(routesPlan.length);

      const durations = hist.map((h) => Number(h.durationMs)).filter((n) => Number.isFinite(n) && n > 0);
      const avgMs = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;
      $('kpiLatencyVal').textContent = avgMs !== null ? avgMs + ' ms' : '—';
      $('kpiRunsBadge').textContent = hist.length + (hist.length === 1 ? ' run' : ' runs');
      $('kpiLatencyMeta').textContent = hist.length ? 'Across last ' + hist.length + ' local runs' : 'Waiting for first /orc run';

      // Flow Map
      const cfgModels = (state.config && state.config.config && state.config.config.models) || {};
      const customMap = d.custom || {};
      const flowHtml = routesPlan
        .map((r) => {
          let nodesHtml = '';
          if (r.mode === 'deploy') {
            if (r.deployTargets.length) {
              nodesHtml = r.deployTargets
                .map((t) => '<span class="flow-node"><span class="node-dot"></span><span class="mono">' + esc(t) + '</span><span class="node-role">deploy</span></span>')
                .join('');
            } else {
              nodesHtml = '<span class="flow-node"><span class="node-role">No deploy CLI detected</span></span>';
            }
          } else if (r.workers.length) {
            nodesHtml = r.workers
              .map((w) => {
                const assignedModel = cfgModels[w.name] || (customMap[w.name] && customMap[w.name].model) || '';
                const modelTag = assignedModel ? '<span class="node-role">· ' + esc(assignedModel) + '</span>' : '';
                return '<span class="flow-node"><span class="node-dot"></span><span class="mono">' + esc(w.name) + '</span>' + modelTag + '<span class="node-role">' + esc(w.role || w.mode) + '</span></span>';
              })
              .join('');
          } else {
            nodesHtml = '<span class="flow-node"><span class="node-role">Conductor handles directly</span></span>';
          }

          const editBtn = r.mode === 'deploy'
            ? '<span class="badge badge-warn">Approval gate</span>'
            : '<button type="button" class="btn btn-sm" data-edit-route="' + esc(r.mode) + '">' + (editingRoute === r.mode ? 'Close' : 'Edit') + '</button>';

          const editorHtml = editingRoute === r.mode
            ? '<div class="flow-editor">' +
                '<input type="text" id="routeInput-' + esc(r.mode) + '" value="' + esc(r.configuredOrder.join(', ')) + '" placeholder="e.g. r-claude, r-gpt, omp, codex" aria-label="Worker order for ' + esc(r.mode) + '" />' +
                '<button type="button" class="btn btn-primary btn-sm" data-save-route="' + esc(r.mode) + '">Save Route</button>' +
                '<button type="button" class="btn btn-sm" data-cancel-route="1">Cancel</button>' +
              '</div>'
            : '';

          return (
            '<div class="flow-row">' +
              '<div class="flow-main">' +
                '<div class="flow-cmd">' +
                  '<span class="cmd-name">/orc ' + esc(r.mode) + '</span>' +
                  '<div>' + safetyBadge(r.mode, r.writeSafety) + '</div>' +
                '</div>' +
                '<div class="flow-lane">' +
                  '<span class="flow-node conductor">Conductor</span>' +
                  '<span class="flow-arrow" aria-hidden="true">&#8594;</span>' +
                  nodesHtml +
                '</div>' +
                '<div>' + editBtn + '</div>' +
              '</div>' +
              editorHtml +
            '</div>'
          );
        })
        .join('');
      $('flowList').innerHTML = flowHtml;

      // Live Activity Table
      $('historyCount').textContent = hist.length + (hist.length === 1 ? ' entry' : ' entries');
      if (!hist.length) {
        $('historyBody').innerHTML = '<tr><td colspan="5" class="empty-state">No runs recorded yet. Trigger <span class="mono">/orc review</span> or <span class="mono">/orc debate</span> from your IDE.</td></tr>';
      } else {
        const maxMs = Math.max(200, ...hist.map((h) => Number(h.durationMs) || 0));
        $('historyBody').innerHTML = hist
          .slice(0, 12)
          .map((h) => {
            const ok = Number(h.failed || 0) === 0;
            const partial = Number(h.succeeded || 0) > 0 && Number(h.failed || 0) > 0;
            const statusHtml = ok
              ? '<span class="badge badge-ok">OK</span>'
              : partial
                ? '<span class="badge badge-warn">PARTIAL</span>'
                : '<span class="badge badge-err">FAILED</span>';
            const ms = Number(h.durationMs) || 0;
            const pct = Math.min(100, Math.max(8, Math.round((ms / maxMs) * 100)));
            const workersText = Array.isArray(h.workers) ? h.workers.join(', ') : '—';
            return (
              '<tr>' +
                '<td class="mono">' + esc(formatTime(h.ts || h.timestamp)) + '</td>' +
                '<td class="mono">' + esc(h.mode || h.kind || 'run') + '</td>' +
                '<td class="mono">' + esc(workersText) + '</td>' +
                '<td>' + statusHtml + '</td>' +
                '<td>' +
                  '<div class="lat-cell">' +
                    '<div class="lat-bar-track" aria-hidden="true"><div class="lat-bar-fill" style="width:' + pct + '%"></div></div>' +
                    '<span class="mono">' + ms + ' ms</span>' +
                  '</div>' +
                '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    function renderWorkers() {
      const d = state.detect || {};
      const cli = d.clis || {};
      const apis = d.apis || {};
      const custom = d.custom || {};
      const models = (state.config && state.config.config && state.config.config.models) || {};
      const disabledSet = new Set((state.config && state.config.config && state.config.config.disabledWorkers) || []);

      const cliNames = Object.keys(cli);
      const customCliNames = Object.keys(custom).filter((k) => custom[k] && custom[k].type === 'cli');
      const customApiNames = Object.keys(custom).filter((k) => custom[k] && custom[k].type !== 'cli');

      const installedCli = cliNames.filter((k) => cli[k] && cli[k].available).length + customCliNames.length;
      $('cliCountBadge').textContent = installedCli + ' / ' + (cliNames.length + customCliNames.length) + ' ready';

      const builtInCliRows = cliNames.map((name) => {
        const item = cli[name] || {};
        const installed = Boolean(item.available);
        const disabled = disabledSet.has(name);
        const ready = Boolean(installed && !disabled);
        const assignedModel = models[name] || '';
        const badge = !installed
          ? '<span class="badge">Not installed</span>'
          : disabled
            ? '<span class="badge badge-warn">Disabled</span>'
            : '<span class="badge badge-ok">Installed</span>';
        const checked = !disabled && installed ? 'checked' : '';
        const toggleDisabled = !installed ? 'disabled' : '';
        return (
          '<div class="worker-row">' +
            '<div class="worker-top">' +
              '<div class="worker-info">' +
                '<div class="worker-title-row">' +
                  '<span class="worker-name">' + esc(name) + '</span>' +
                  badge +
                '</div>' +
                '<div class="worker-meta mono">' + esc(item.path || 'Not found on PATH') + '</div>' +
              '</div>' +
              '<div class="worker-controls">' +
                '<span class="ping-res" id="ping-' + esc(name) + '"></span>' +
                (ready ? '<button type="button" class="btn btn-sm" data-ping="' + esc(name) + '">Test</button>' : '') +
                '<label class="switch" title="Toggle ' + esc(name) + '">' +
                  '<input type="checkbox" role="switch" aria-label="Enable ' + esc(name) + '" data-toggle-worker="' + esc(name) + '" ' + checked + ' ' + toggleDisabled + ' />' +
                  '<span class="slider"></span>' +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div class="worker-model-bar">' +
              '<span class="model-label">Model</span>' +
              '<input type="text" class="model-input mono" list="modelSuggestions" value="' + esc(assignedModel) + '" placeholder="CLI default (auto)" aria-label="Model for ' + esc(name) + '" data-model-input="' + esc(name) + '" autocorrect="off" autocapitalize="none" spellcheck="false" />' +
              '<button type="button" class="btn btn-sm" data-save-model="' + esc(name) + '">Save</button>' +
            '</div>' +
          '</div>'
        );
      });

      const customCliRows = customCliNames.map((alias) => {
        const item = custom[alias] || {};
        const disabled = disabledSet.has(alias);
        const ready = Boolean(item.available && !disabled);
        const assignedModel = models[alias] || item.model || '';
        const badge = disabled
          ? '<span class="badge badge-warn">Disabled</span>'
          : '<span class="badge badge-primary">Custom CLI</span>';
        const checked = !disabled ? 'checked' : '';
        const cmdLine = [item.command || '', ...(item.args || [])].join(' ').trim();
        return (
          '<div class="worker-row">' +
            '<div class="worker-top">' +
              '<div class="worker-info">' +
                '<div class="worker-title-row">' +
                  '<span class="worker-name">' + esc(alias) + '</span>' +
                  badge +
                '</div>' +
                '<div class="worker-meta mono">' + esc(cmdLine || 'custom cli') + '</div>' +
              '</div>' +
              '<div class="worker-controls">' +
                '<span class="ping-res" id="ping-' + esc(alias) + '"></span>' +
                (ready ? '<button type="button" class="btn btn-sm" data-ping="' + esc(alias) + '">Test</button>' : '') +
                '<button type="button" class="btn btn-sm btn-danger" data-remove-alias="' + esc(alias) + '">Remove</button>' +
                '<label class="switch" title="Toggle ' + esc(alias) + '">' +
                  '<input type="checkbox" role="switch" aria-label="Enable ' + esc(alias) + '" data-toggle-worker="' + esc(alias) + '" ' + checked + ' />' +
                  '<span class="slider"></span>' +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div class="worker-model-bar">' +
              '<span class="model-label">Model</span>' +
              '<input type="text" class="model-input mono" list="modelSuggestions" value="' + esc(assignedModel) + '" placeholder="CLI default (auto)" aria-label="Model for ' + esc(alias) + '" data-model-input="' + esc(alias) + '" autocorrect="off" autocapitalize="none" spellcheck="false" />' +
              '<button type="button" class="btn btn-sm" data-save-model="' + esc(alias) + '">Save</button>' +
            '</div>' +
          '</div>'
        );
      });

      $('cliList').innerHTML = [...customCliRows, ...builtInCliRows].join('');

      const apiNames = Object.keys(apis);
      const readyApiCount = apiNames.filter((k) => apis[k] && apis[k].available && !disabledSet.has(k)).length + customApiNames.filter((k) => !disabledSet.has(k)).length;
      $('apiCountBadge').textContent = readyApiCount + ' active';

      const apiRows = apiNames.map((name) => {
        const item = apis[name] || {};
        const configured = Boolean(item.available);
        const disabled = disabledSet.has(name);
        const ready = Boolean(configured && !disabled);
        const badge = !configured
          ? '<span class="badge">Not configured</span>'
          : disabled
            ? '<span class="badge badge-warn">Disabled</span>'
            : '<span class="badge badge-ok">Configured</span>';
        const checked = !disabled && configured ? 'checked' : '';
        const toggleDisabled = !configured ? 'disabled' : '';
        const modelName = models[name] || '';
        return (
          '<div class="worker-row">' +
            '<div class="worker-top">' +
              '<div class="worker-info">' +
                '<div class="worker-title-row">' +
                  '<span class="worker-name">' + esc(name) + '</span>' +
                  badge +
                '</div>' +
                '<div class="worker-meta mono">' + esc(item.envKey || 'API provider') + '</div>' +
              '</div>' +
              '<div class="worker-controls">' +
                '<span class="ping-res" id="ping-' + esc(name) + '"></span>' +
                (ready ? '<button type="button" class="btn btn-sm" data-ping="' + esc(name) + '">Test</button>' : '') +
                '<label class="switch" title="Toggle ' + esc(name) + '">' +
                  '<input type="checkbox" role="switch" aria-label="Enable ' + esc(name) + '" data-toggle-worker="' + esc(name) + '" ' + checked + ' ' + toggleDisabled + ' />' +
                  '<span class="slider"></span>' +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div class="worker-model-bar">' +
              '<span class="model-label">Model</span>' +
              '<input type="text" class="model-input mono" list="modelSuggestions" value="' + esc(modelName) + '" placeholder="Provider default" aria-label="Model for ' + esc(name) + '" data-model-input="' + esc(name) + '" autocorrect="off" autocapitalize="none" spellcheck="false" />' +
              '<button type="button" class="btn btn-sm" data-save-model="' + esc(name) + '">Save</button>' +
            '</div>' +
          '</div>'
        );
      });

      const customApiRows = customApiNames.map((alias) => {
        const item = custom[alias] || {};
        const disabled = disabledSet.has(alias);
        const ready = Boolean(item.available && !disabled);
        const badge = disabled
          ? '<span class="badge badge-warn">Disabled</span>'
          : '<span class="badge badge-primary">Alias · ' + esc(item.provider || 'router') + '</span>';
        const checked = !disabled ? 'checked' : '';
        const modelName = models[alias] || item.model || '';
        return (
          '<div class="worker-row">' +
            '<div class="worker-top">' +
              '<div class="worker-info">' +
                '<div class="worker-title-row">' +
                  '<span class="worker-name">' + esc(alias) + '</span>' +
                  badge +
                '</div>' +
                '<div class="worker-meta mono">' + esc(item.envKey || item.provider || 'custom model') + '</div>' +
              '</div>' +
              '<div class="worker-controls">' +
                '<span class="ping-res" id="ping-' + esc(alias) + '"></span>' +
                (ready ? '<button type="button" class="btn btn-sm" data-ping="' + esc(alias) + '">Test</button>' : '') +
                '<button type="button" class="btn btn-sm btn-danger" data-remove-alias="' + esc(alias) + '">Remove</button>' +
                '<label class="switch" title="Toggle ' + esc(alias) + '">' +
                  '<input type="checkbox" role="switch" aria-label="Enable ' + esc(alias) + '" data-toggle-worker="' + esc(alias) + '" ' + checked + ' />' +
                  '<span class="slider"></span>' +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div class="worker-model-bar">' +
              '<span class="model-label">Model</span>' +
              '<input type="text" class="model-input mono" list="modelSuggestions" value="' + esc(modelName) + '" placeholder="Model ID" aria-label="Model for ' + esc(alias) + '" data-model-input="' + esc(alias) + '" autocorrect="off" autocapitalize="none" spellcheck="false" />' +
              '<button type="button" class="btn btn-sm" data-save-model="' + esc(alias) + '">Save</button>' +
            '</div>' +
          '</div>'
        );
      });

      $('apiList').innerHTML = [...customApiRows, ...apiRows].join('');
    }

    function renderDoctor(rep) {
      lastDoctor = rep;
      const ok = Boolean(rep.ok);
      const issues = Array.isArray(rep.issues) ? rep.issues : [];
      $('kpiDoctorVal').textContent = ok ? 'Healthy' : issues.length + ' Issue(s)';
      $('kpiDoctorMeta').textContent = ok ? 'All active CLIs and routers responded' : issues[0] || 'Check Diagnostics view';
      $('navDoctorBadge').textContent = ok ? 'OK' : String(issues.length);

      $('doctorSummary').innerHTML =
        '<div class="inline-row">' +
          '<span class="badge ' + (ok ? 'badge-ok' : 'badge-err') + '">' + (ok ? 'HEALTHY' : 'ISSUES FOUND') + '</span>' +
          '<span class="field-hint">' + esc(ok ? 'All checked CLIs and configured endpoints passed.' : issues.join(' · ')) + '</span>' +
        '</div>';

      const cliChecks = rep.cliChecks || [];
      $('doctorCliList').innerHTML = cliChecks.length
        ? cliChecks
            .map((c) => (
              '<div class="worker-row">' +
                '<div class="worker-info">' +
                  '<span class="worker-name">' + esc(c.name) + '</span>' +
                  '<span class="worker-meta mono">' + esc(c.version || c.error || '—') + '</span>' +
                '</div>' +
                '<span class="badge ' + (c.ok ? 'badge-ok' : 'badge-err') + '">' + (c.ok ? 'OK' : 'FAIL') + '</span>' +
              '</div>'
            ))
            .join('')
        : '<div class="empty-state">No installed CLIs found.</div>';

      const apiChecks = rep.apiChecks || [];
      $('doctorApiList').innerHTML = apiChecks.length
        ? apiChecks
            .map((a) => (
              '<div class="worker-row">' +
                '<div class="worker-info">' +
                  '<span class="worker-name">' + esc(a.provider || a.name) + '</span>' +
                  '<span class="worker-meta mono">' + esc(a.ok ? (a.modelCount + ' models reachable') : (a.error || 'Unreachable')) + '</span>' +
                '</div>' +
                '<span class="badge ' + (a.ok ? 'badge-ok' : 'badge-err') + '">' + (a.ok ? 'OK' : 'FAIL') + '</span>' +
              '</div>'
            ))
            .join('')
        : '<div class="empty-state">No configured API providers or routers yet.</div>';
    }

    async function loadState(silent = false) {
      state = await api('/api/state');
      renderOverview();
      renderWorkers();
      if (!silent) showToast('Workspace state synced');
    }

    async function triggerDoctor() {
      const btn = $('runDoctorBtn');
      const qBtn = $('quickDoctorBtn');
      btn.disabled = true;
      qBtn.disabled = true;
      showToast('Running environment health check…');
      try {
        const rep = await api('/api/doctor');
        renderDoctor(rep);
        showToast(rep.ok ? 'Doctor: All checks healthy' : 'Doctor found ' + rep.issues.length + ' issue(s)');
      } catch (err) {
        showToast('Doctor error: ' + err.message);
      } finally {
        btn.disabled = false;
        qBtn.disabled = false;
      }
    }

    // Navigation
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Scope switcher
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentScope = btn.dataset.scope;
        document.querySelectorAll('.seg-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.scope === currentScope));
        });
        showToast('Config write scope: ' + currentScope);
      });
    });

    // Theme toggle
    function syncThemeLabel() {
      const cur = document.documentElement.style.colorScheme;
      if (cur === 'dark') $('themeLabel').textContent = 'Theme: Dark';
      else if (cur === 'light') $('themeLabel').textContent = 'Theme: Light';
      else $('themeLabel').textContent = 'Theme: Auto';
    }

    $('themeToggle').addEventListener('click', () => {
      const cur = document.documentElement.style.colorScheme;
      const isDark = cur ? cur === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
      const next = isDark ? 'light' : 'dark';
      document.documentElement.style.colorScheme = next;
      syncThemeLabel();
      showToast('Switched theme to ' + next);
    });

    // Live polling toggle
    function restartPolling() {
      clearInterval(pollTimer);
      if (liveEnabled) {
        pollTimer = setInterval(() => {
          const active = document.activeElement;
          const typingModel = active && active.matches && active.matches('[data-model-input]');
          if (!editingRoute && !typingModel) loadState(true).catch(() => {});
        }, 4000);
      }
    }

    // Right-card 3-tab switcher (API Key | Add Model | Add CLI)
    document.querySelectorAll('[data-add-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.addTab;
        document.querySelectorAll('[data-add-tab]').forEach((b) => {
          b.setAttribute('aria-selected', String(b.dataset.addTab === target));
        });
        document.querySelectorAll('[data-tab-pane]').forEach((pane) => {
          pane.classList.toggle('active', pane.dataset.tabPane === target);
        });
      });
    });

    async function saveWorkerModel(worker) {
      const input = document.querySelector('[data-model-input="' + CSS.escape(worker) + '"]');
      const model = input ? input.value.trim() : '';
      try {
        const rep = await api('/api/config/model', {
          method: 'POST',
          body: JSON.stringify({ worker, model, scope: currentScope }),
        });
        await loadState(true);
        showToast(rep.cleared ? ('Reset ' + worker + ' to default model') : ('Saved ' + worker + ' → ' + rep.model));
      } catch (err) {
        showToast('Model error: ' + err.message);
      }
    }

    $('liveToggle').addEventListener('click', () => {
      liveEnabled = !liveEnabled;
      $('liveToggle').dataset.live = String(liveEnabled);
      $('liveToggle').setAttribute('aria-pressed', String(liveEnabled));
      $('liveText').textContent = liveEnabled ? 'Live · 4s' : 'Paused';
      restartPolling();
    });

    $('refreshBtn').addEventListener('click', () => loadState(false).catch((e) => showToast(e.message)));
    $('quickDoctorBtn').addEventListener('click', () => {
      switchView('doctor');
      triggerDoctor();
    });
    $('runDoctorBtn').addEventListener('click', triggerDoctor);

    // Delegated clicks for Flow Map & Workers
    document.addEventListener('click', async (ev) => {
      const editBtn = ev.target.closest('[data-edit-route]');
      if (editBtn) {
        const mode = editBtn.dataset.editRoute;
        editingRoute = editingRoute === mode ? null : mode;
        renderOverview();
        return;
      }

      if (ev.target.closest('[data-cancel-route]')) {
        editingRoute = null;
        renderOverview();
        return;
      }

      const saveBtn = ev.target.closest('[data-save-route]');
      if (saveBtn) {
        const mode = saveBtn.dataset.saveRoute;
        const input = $('routeInput-' + mode);
        const workers = (input ? input.value : '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        try {
          await api('/api/config/route', {
            method: 'POST',
            body: JSON.stringify({ mode, workers, scope: currentScope }),
          });
          editingRoute = null;
          await loadState(true);
          showToast('Saved /orc ' + mode + ' route (' + currentScope + ')');
        } catch (err) {
          showToast('Route error: ' + err.message);
        }
        return;
      }

      const pingBtn = ev.target.closest('[data-ping]');
      if (pingBtn) {
        const worker = pingBtn.dataset.ping;
        const resEl = $('ping-' + worker);
        pingBtn.disabled = true;
        if (resEl) {
          resEl.className = 'ping-res';
          resEl.textContent = 'Testing…';
        }
        try {
          const rep = await api('/api/ping', {
            method: 'POST',
            body: JSON.stringify({ worker }),
          });
          if (resEl) {
            resEl.className = 'ping-res ' + (rep.ok ? 'ok' : 'err');
            resEl.textContent = rep.ok ? ('OK · ' + rep.durationMs + 'ms') : (rep.error || 'Failed');
          }
        } catch (err) {
          if (resEl) {
            resEl.className = 'ping-res err';
            resEl.textContent = err.message;
          }
        } finally {
          pingBtn.disabled = false;
        }
        return;
      }

      const saveModelBtn = ev.target.closest('[data-save-model]');
      if (saveModelBtn) {
        await saveWorkerModel(saveModelBtn.dataset.saveModel);
        return;
      }

      const removeBtn = ev.target.closest('[data-remove-alias]');
      if (removeBtn) {
        const alias = removeBtn.dataset.removeAlias;
        try {
          await api('/api/config/worker', {
            method: 'POST',
            body: JSON.stringify({ action: 'remove', alias, scope: currentScope }),
          });
          await loadState(true);
          showToast('Removed worker ' + alias);
        } catch (err) {
          showToast('Remove error: ' + err.message);
        }
      }
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target && ev.target.matches && ev.target.matches('[data-model-input]')) {
        ev.preventDefault();
        saveWorkerModel(ev.target.dataset.modelInput);
      }
    });

    // Delegated toggle switches
    document.addEventListener('change', async (ev) => {
      const toggle = ev.target.closest('[data-toggle-worker]');
      if (!toggle) return;
      const worker = toggle.dataset.toggleWorker;
      const disable = !toggle.checked;
      try {
        await api('/api/config/disable', {
          method: 'POST',
          body: JSON.stringify({ workers: [worker], disable, scope: currentScope }),
        });
        await loadState(true);
        showToast((disable ? 'Disabled ' : 'Enabled ') + worker + ' (' + currentScope + ')');
      } catch (err) {
        toggle.checked = !toggle.checked;
        showToast('Toggle error: ' + err.message);
      }
    });

    // Save API key
    $('keyForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const target = $('providerSelect').value;
      const value = $('keyValue').value.trim();
      if (!value) {
        showToast('Enter an API key first');
        return;
      }
      try {
        await api('/api/config/key', {
          method: 'POST',
          body: JSON.stringify({ target, value, scope: currentScope }),
        });
        $('keyValue').value = '';
        await loadState(true);
        showToast('Saved key for ' + target + ' (' + currentScope + ')');
      } catch (err) {
        showToast('Key error: ' + err.message);
      }
    });

    // Fetch live /v1/models
    $('fetchModelsBtn').addEventListener('click', async () => {
      const provider = $('providerSelect').value;
      const baseUrl = $('baseUrlInput').value.trim() || undefined;
      $('fetchModelsBtn').disabled = true;
      showToast('Fetching models from ' + provider + '…');
      try {
        const rep = await api('/api/models', {
          method: 'POST',
          body: JSON.stringify({ provider, baseUrl }),
        });
        const models = Array.isArray(rep.models) ? rep.models : [];
        $('modelSelect').innerHTML = models.length
          ? models.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.id) + '</option>').join('')
          : '<option value="">No models returned</option>';
        if (models.length) {
          const dl = $('modelSuggestions');
          const existing = new Set([...dl.options].map((o) => o.value));
          for (const m of models) {
            if (m.id && !existing.has(m.id)) {
              const opt = document.createElement('option');
              opt.value = m.id;
              dl.appendChild(opt);
              existing.add(m.id);
            }
          }
          $('manualModelInput').value = models[0].id;
        }
        $('aliasProviderSelect').value = provider;
        const rec = rep.recommended || {};
        $('modelsSummary').textContent = rep.ok
          ? ('Found ' + rep.count + ' models' + (rec.architect ? ' · Architect: ' + rec.architect : ''))
          : (rep.error || 'Could not reach endpoint');
        showToast(rep.ok ? ('Loaded ' + rep.count + ' models') : ('Fetch failed: ' + (rep.error || 'error')));
      } catch (err) {
        showToast('Models error: ' + err.message);
      } finally {
        $('fetchModelsBtn').disabled = false;
      }
    });

    $('modelSelect').addEventListener('change', () => {
      if ($('modelSelect').value) {
        $('manualModelInput').value = $('modelSelect').value;
      }
    });

    // Add multi-model alias
    $('addAliasBtn').addEventListener('click', async () => {
      const provider = $('aliasProviderSelect').value;
      const alias = $('aliasInput').value.trim();
      const model = ($('manualModelInput').value.trim() || $('modelSelect').value || '').trim();
      const baseUrl = $('baseUrlInput').value.trim() || undefined;
      if (!alias || !model) {
        showToast('Provide both an alias name and a model ID');
        return;
      }
      try {
        await api('/api/config/worker', {
          method: 'POST',
          body: JSON.stringify({ action: 'add', alias, provider, model, baseUrl, scope: currentScope }),
        });
        $('aliasInput').value = '';
        await loadState(true);
        showToast('Added model alias ' + alias + ' (' + model + ')');
      } catch (err) {
        showToast('Alias error: ' + err.message);
      }
    });

    // Add custom CLI worker
    $('addCliBtn').addEventListener('click', async () => {
      const alias = $('cliAliasInput').value.trim();
      const command = $('cliCommandInput').value.trim();
      const args = $('cliArgsInput').value.trim();
      const model = $('cliModelInput').value.trim() || undefined;
      const stdin = Boolean($('cliStdinInput').checked);
      if (!alias || !command) {
        showToast('Provide both a CLI alias and binary/command');
        return;
      }
      try {
        await api('/api/config/worker', {
          method: 'POST',
          body: JSON.stringify({ action: 'add', alias, provider: 'cli', command, args, model, stdin, scope: currentScope }),
        });
        $('cliAliasInput').value = '';
        $('cliCommandInput').value = '';
        $('cliModelInput').value = '';
        await loadState(true);
        showToast('Added custom CLI ' + alias + ' (' + command + ')');
      } catch (err) {
        showToast('CLI error: ' + err.message);
      }
    });

    syncThemeLabel();
    loadState(true).catch((err) => showToast('Init error: ' + err.message));
    restartPolling();
  </script>
</body>
</html>`;
}

/**
 * Start an authenticated loopback-only (127.0.0.1) zero-dependency local control panel.
 */
export async function startPanelServer(options = {}) {
  const host = options.host || '127.0.0.1';
  if (host !== '127.0.0.1' && host !== 'localhost') {
    const err = new Error('Refusing to bind orcdeck panel to a non-loopback address.');
    err.exitCode = 2;
    throw err;
  }

  const cwd = options.cwd || process.cwd();
  const homeDir = options.homeDir;
  const globalConfigPath = options.globalConfigPath;
  const globalEnvPath = options.globalEnvPath;
  const historyPath = options.historyPath;
  const baseEnv = options.baseEnv || process.env;
  const token = options.token || crypto.randomBytes(32).toString('hex');

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', `http://${host}`);

    if (req.method === 'GET' && urlObj.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && urlObj.pathname === '/') {
      const qToken = urlObj.searchParams.get('token') || '';
      if (!timingSafeMatch(qToken, token)) {
        res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Unauthorized: open the full URL with ?token=... printed by orcdeck panel.');
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(renderPanelHtml());
      return;
    }

    if (urlObj.pathname.startsWith('/api/')) {
      const headerToken = String(req.headers['x-orcdeck-token'] || '');
      if (!timingSafeMatch(headerToken, token)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }

      try {
        if (req.method === 'GET' && urlObj.pathname === '/api/state') {
          const cfg = showConfig({ cwd, homeDir, globalConfigPath, globalEnvPath, baseEnv });
          const detect = detectEnvironment({
            cwd,
            baseEnv,
            config: cfg.config,
            globalEnvPath: cfg.paths.globalEnvPath,
            resolveBinary: options.resolveBinary,
            gitDetector: options.gitDetector,
          });
          const routesPlan = computeRoutesPlan(detect, cfg.config);
          const history = readHistory({ limit: 25, historyPath, homeDir });
          return sendJson(res, 200, { detect, config: cfg, routesPlan, history });
        }

        if (req.method === 'GET' && urlObj.pathname === '/api/doctor') {
          const rep = await runDoctor({
            cwd,
            baseEnv,
            globalConfigPath,
            globalEnvPath,
            resolveBinary: options.resolveBinary,
            gitDetector: options.gitDetector,
            cliProbe: options.cliProbe,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/models') {
          const body = await readJsonBody(req);
          const rep = await fetchProviderModels({
            provider: body.provider,
            baseUrl: body.baseUrl,
            cwd,
            baseEnv,
            globalEnvPath,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/ping') {
          const body = await readJsonBody(req);
          if (!body.worker || typeof body.worker !== 'string') {
            return sendJson(res, 400, { error: 'worker is required' });
          }
          const cfg = showConfig({ cwd, homeDir, globalConfigPath, globalEnvPath, baseEnv });
          const rep = await runWorker(body.worker, 'Reply with exactly: OK', {
            mode: 'read-only',
            timeoutSec: 15,
            cwd,
            config: cfg.config,
            baseEnv,
            globalEnvPath: cfg.paths.globalEnvPath,
            resolveBinary: options.resolveBinary,
            recordHistory: false,
          });
          return sendJson(res, 200, {
            ok: Boolean(rep.ok),
            worker: body.worker,
            durationMs: rep.durationMs || 0,
            error: rep.error || null,
          });
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/config/disable') {
          const body = await readJsonBody(req);
          const rep = setDisabled({
            workers: body.workers || [],
            disable: Boolean(body.disable),
            scope: body.scope,
            cwd,
            homeDir,
            globalConfigPath,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/config/key') {
          const body = await readJsonBody(req);
          const rep = setKey({
            target: body.target,
            value: body.value,
            fromFile: body.fromFile,
            scope: body.scope,
            cwd,
            homeDir,
            globalConfigPath,
            globalEnvPath,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/config/model') {
          const body = await readJsonBody(req);
          const rep = setModel({
            worker: body.worker,
            model: body.model ?? '',
            scope: body.scope,
            cwd,
            homeDir,
            globalConfigPath,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/config/worker') {
          const body = await readJsonBody(req);
          const rep =
            body.action === 'remove'
              ? removeWorker({ alias: body.alias, scope: body.scope, cwd, homeDir, globalConfigPath })
              : addWorker({
                  alias: body.alias,
                  provider: body.provider,
                  command: body.command,
                  args: body.args,
                  stdin: Boolean(body.stdin),
                  model: body.model,
                  baseUrl: body.baseUrl,
                  envKey: body.envKey,
                  scope: body.scope,
                  cwd,
                  homeDir,
                  globalConfigPath,
                });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/config/route') {
          const body = await readJsonBody(req);
          const rep = setRoute({
            mode: body.mode,
            workers: body.workers || [],
            scope: body.scope,
            cwd,
            homeDir,
            globalConfigPath,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'POST' && urlObj.pathname === '/api/fanout') {
          const body = await readJsonBody(req);
          const cfg = showConfig({ cwd, homeDir, globalConfigPath, globalEnvPath, baseEnv });
          const rep = await runFanout({
            workers: body.workers || [],
            prompt: body.prompt || '',
            mode: body.mode || 'read-only',
            diff: Boolean(body.diff),
            cwd,
            config: cfg.config,
            baseEnv,
            globalEnvPath: cfg.paths.globalEnvPath,
            historyPath,
            homeDir,
            resolveBinary: options.resolveBinary,
          });
          return sendJson(res, 200, rep);
        }

        if (req.method === 'GET' && urlObj.pathname === '/api/history') {
          return sendJson(res, 200, { entries: readHistory({ limit: 50, historyPath, homeDir }) });
        }

        return sendJson(res, 404, { error: 'Not found' });
      } catch (err) {
        const status = err?.statusCode || (err?.exitCode === 2 ? 400 : 500);
        return sendJson(res, status, {
          error: err?.message || String(err),
        });
      }
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(options.port || 0, host, resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : options.port;
  const url = `http://${host}:${port}/?token=${token}`;

  return {
    server,
    host,
    port,
    token,
    url,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
