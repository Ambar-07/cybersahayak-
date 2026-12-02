// CyberSahayak - Shared Mock & Seed Data

export const SEVERITY_CONFIG = {
  Critical: { bg: 'rgba(255,84,73,0.12)', color: '#ff8a80', dot: '#ff5449' },
  High:     { bg: 'rgba(255,182,149,0.12)', color: '#ffb695', dot: '#ff8a65' },
  Medium:   { bg: 'rgba(250,204,21,0.12)', color: '#fde047', dot: '#eab308' },
  Low:      { bg: 'rgba(52,211,153,0.12)', color: '#6ee7b7', dot: '#34d399' },
};

export const STATUS_CONFIG = {
  Open:          { bg: 'rgba(239,68,68,0.12)', color: '#fca5a5' },
  Investigating: { bg: 'rgba(59,130,246,0.12)', color: '#93c5fd' },
  Closed:        { bg: 'rgba(16,185,129,0.12)', color: '#6ee7b7' },
};

export const METRIC_CARDS = [
  { id: 'total',    label: 'Total Threats Scanned', value: '1,284', icon: 'bar-chart',      accent: '#6366f1', meta: '+12% this week',    metaPositive: true },
  { id: 'active',   label: 'Active Incidents',      value: '7',     icon: 'inbox',          accent: '#eab308', meta: '3 need triage',     metaPositive: false },
  { id: 'critical', label: 'Critical Alerts',       value: '2',     icon: 'alert-triangle', accent: '#ef4444', meta: 'Immediate action',  metaPositive: false },
  { id: 'resolved', label: 'Threats Blocked',       value: '98.4%', icon: 'zap',            accent: '#10b981', meta: '+2.1% protection',  metaPositive: true },
];

export const TREND_POINTS = [
  { x: 0, y: 15 },
  { x: 1, y: 28 },
  { x: 2, y: 22 },
  { x: 3, y: 45 },
  { x: 4, y: 35 },
  { x: 5, y: 60 },
  { x: 6, y: 40 },
];

export const RECENT_SCANS = [
  { id: 1, url: 'https://secure-login-update-bank.xyz', status: 'malicious', score: 92, scannedAt: '10 mins ago', threats: ['Phishing pattern detected', 'Suspicious TLD .xyz', 'Credential harvesting attempt'] },
  { id: 2, url: 'http://verify-account-security-alert.top', status: 'malicious', score: 88, scannedAt: '25 mins ago', threats: ['No HTTPS', 'Brand impersonation', 'Suspicious TLD .top'] },
  { id: 3, url: 'https://docs.google.com/forms/d/e/sample', status: 'suspicious', score: 45, scannedAt: '1 hour ago', threats: ['Public form requesting sensitive credentials'] },
  { id: 4, url: 'https://github.com/cyber-security-guide', status: 'clean', score: 5, scannedAt: '2 hours ago', threats: [] },
  { id: 5, url: 'https://en.wikipedia.org/wiki/Computer_security', status: 'clean', score: 0, scannedAt: '3 hours ago', threats: [] },
];

export const RECENT_INCIDENTS = [
  { id: 'INC-2024-001', title: 'Credential stuffing attempt on Admin Portal', source: 'Auth Gateway', time: '12m ago', severity: 'Critical', status: 'Open', description: 'Repeated failed login attempts from coordinated proxy IPs targeting administrator accounts.', affectedSystems: ['Auth-Service-01', 'Admin-Gateway'] },
  { id: 'INC-2024-002', title: 'Suspicious outbound connection to blacklisted IP', source: 'Firewall', time: '45m ago', severity: 'High', status: 'Investigating', description: 'Workstation attempting beaconing to a known C2 server.', affectedSystems: ['Workstation-Fin-12'] },
  { id: 'INC-2024-003', title: 'Multiple failed MFA verification attempts', source: 'User Service', time: '2h ago', severity: 'Medium', status: 'Open', description: 'User triggered 15 consecutive SMS OTP retries in under 2 minutes.', affectedSystems: ['User-Auth-DB'] },
  { id: 'INC-2024-004', title: 'Anomalous file download from unverified repository', source: 'Endpoint Agent', time: '4h ago', severity: 'Low', status: 'Closed', description: 'Developer downloaded executable file without signed certificate. Sandboxed clean.', affectedSystems: ['Dev-Laptop-09'] },
];

export const ALL_INCIDENTS = [
  ...RECENT_INCIDENTS,
  { id: 'INC-2024-005', title: 'Phishing email with macro attachment detected', source: 'Email Gateway', time: '6h ago', severity: 'High', status: 'Closed', description: 'User reported an invoice email containing malicious Excel macro. Attachment isolated.', affectedSystems: ['Mail-Gateway', 'Workstation-HR-02'] },
  { id: 'INC-2024-006', title: 'Port scan originating from internal subnet', source: 'Internal IDS', time: '1d ago', severity: 'Medium', status: 'Closed', description: 'Internal scanner identified on VLAN 2. Verified as routine scheduled security audit.', affectedSystems: ['VLAN-2-Subnet'] },
];

export const SAVED_REPORTS = [
  { id: 1, title: 'Forensic Analysis — Ransomware Artifact', type: 'Forensic Analysis', incidentId: 'INC-2024-001', generatedAt: 'Nov 7, 2024', size: '245 KB', status: 'Complete' },
  { id: 2, title: 'Executive Brief — Q3 Threat Landscape', type: 'Executive Brief', incidentId: 'INC-2024-002', generatedAt: 'Nov 6, 2024', size: '180 KB', status: 'Complete' },
  { id: 3, title: 'Compliance Report — Incident Triage Audit', type: 'Compliance Report', incidentId: 'INC-2024-003', generatedAt: 'Nov 5, 2024', size: '310 KB', status: 'Complete' },
];
