import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, AlertTriangle, CheckCircle2, Gamepad2, Link as LinkIcon, ShieldCheck, ArrowUpRight, FileText } from 'lucide-react';
import api from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { useLanguage } from '@/context/LanguageContext';

// ─── Dynamic Trend Line Chart ────────────────────────────────────────────────
function TrendChart({ points = [], emptyLabel = 'No security interactions logged in the last 7 days' }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const W = 520;
  const H = 160;

  const pts = points && points.length > 0 ? points : [
    { day: 'Day 1', count: 0, x: 0, y: 0 },
    { day: 'Day 7', count: 0, x: 6, y: 0 }
  ];

  const isAllZero = pts.every(p => (p.count !== undefined ? p.count : (p.y || 0)) === 0);
  const maxVal = Math.max(...pts.map(p => p.count !== undefined ? p.count : (p.y || 0)), 1);
  const maxX = pts.length > 1 ? pts.length - 1 : 1;

  const scaleX = (i) => 24 + (i / maxX) * (W - 48);
  const scaleY = (val) => {
    if (isAllZero) {
      return H - 35;
    }
    const ratio = val / maxVal;
    return (H - 30) - (ratio * (H - 65));
  };

  const coords = pts.map((pt, i) => ({
    x: scaleX(i),
    y: scaleY(pt.count !== undefined ? pt.count : (pt.y || 0)),
    day: pt.day || `Day ${i + 1}`,
    count: pt.count !== undefined ? pt.count : (pt.y || 0)
  }));

  const smooth = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cpx = (prev.x + pt.x) / 2;
    return `${acc} C ${cpx} ${prev.y} ${cpx} ${pt.y} ${pt.x} ${pt.y}`;
  }, '');

  const area = `${smooth} L ${coords[coords.length - 1].x} ${H} L ${coords[0].x} ${H} Z`;

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" style={{ height: H }} preserveAspectRatio="none">
        <defs>
          <linearGradient id="trendLine" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <linearGradient id="trendArea" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
          <filter id="lineGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle Horizontal Reference Grid Lines */}
        <line x1="20" y1={H - 30} x2={W - 20} y2={H - 30} stroke="rgba(255, 255, 255, 0.05)" strokeDasharray="4 4" strokeWidth="1" />
        <line x1="20" y1={(H - 30) / 2} x2={W - 20} y2={(H - 30) / 2} stroke="rgba(255, 255, 255, 0.03)" strokeDasharray="4 4" strokeWidth="1" />

        {/* Filled Area and Glow Line */}
        <path d={area} fill="url(#trendArea)" />
        <path d={smooth} fill="none" stroke="url(#trendLine)" strokeWidth="2.5" filter="url(#lineGlow)" strokeLinecap="round" />

        {/* Interactive Data Point Nodes */}
        {coords.map((pt, i) => (
          <g key={i} className="cursor-pointer" onMouseEnter={() => setHoveredIndex(i)} onMouseLeave={() => setHoveredIndex(null)}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIndex === i ? 6 : 4}
              className="transition-all duration-150"
              fill={hoveredIndex === i ? '#22d3ee' : '#10b981'}
              stroke="#040506"
              strokeWidth="2"
            />
          </g>
        ))}
      </svg>
      {isAllZero && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-[#0c0d10]/90 border border-white/10 rounded-full px-4 py-1.5 text-xs text-zinc-400 backdrop-blur-md shadow-lg">
            {emptyLabel}
          </div>
        </div>
      )}

      {/* Hover Tooltip */}
      {hoveredIndex !== null && coords[hoveredIndex] && (
        <div
          className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-md bg-[#0c0d10] border border-emerald-500/30 text-white text-[11px] font-medium shadow-xl backdrop-blur-md"
          style={{
            left: `${(coords[hoveredIndex].x / W) * 100}%`,
            top: `${(coords[hoveredIndex].y / H) * 100}%`,
            marginTop: '-10px'
          }}
        >
          <span className="text-emerald-400 font-bold">{coords[hoveredIndex].day}</span>: {coords[hoveredIndex].count} action{coords[hoveredIndex].count !== 1 ? 's' : ''}
        </div>
      )}

      {/* Dynamic X-Axis Date Labels */}
      <div className="flex justify-between mt-3 px-1 sm:px-3 text-[10px] sm:text-xs text-zinc-500 font-medium">
        {pts.map((p, i) => (
          <span key={i} className={`transition-colors truncate ${hoveredIndex === i ? 'text-emerald-400 font-bold' : ''}`}>
            {p.day || `Day ${i + 1}`}
          </span>
        ))}
      </div>
    </div>
  );
}

const ICON_MAP = {
  link: LinkIcon,
  game: Gamepad2,
  zap: Zap,
  shield: ShieldCheck,
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [username, setUsername] = useState('');

  useEffect(() => {
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload?.sub) {
          setUsername(payload.sub);
        }
      }
    } catch {
      // ignore token parse error
    }
  }, []);

  const [metrics, setMetrics] = useState([
    { id: 'links', labelKey: 'total_scans', value: '0', icon: 'link', accent: '#10b981', metaKey: 'lifetime_scans', route: '/scan' },
    { id: 'games', labelKey: 'simulation_drills', value: '0', icon: 'game', accent: '#22d3ee', metaKey: 'current_streak', route: '/game' },
    { id: 'blocked', labelKey: 'threats_blocked', value: '0', icon: 'zap', accent: '#10b981', metaKey: 'threats_flagged', route: '/scan' },
    { id: 'score', labelKey: 'safety_score', value: '100%', icon: 'shield', accent: '#22d3ee', metaKey: 'security_standing', route: null },
  ]);

  const [trends, setTrends] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchUserData = async () => {
    try {
      const res = await api.getUserDashboardAnalytics();
      const data = res.data;

      if (data.metrics) {
        setMetrics([
          { id: 'links', labelKey: 'total_scans', value: data.metrics.total_scans || '0', icon: 'link', accent: '#10b981', metaKey: 'lifetime_scans', route: '/scan' },
          { id: 'games', labelKey: 'simulation_drills', value: data.metrics.games_played || '0', icon: 'game', accent: '#22d3ee', meta: `${data.metrics.streak || 0}`, metaKey: 'current_streak', route: '/game' },
          { id: 'blocked', labelKey: 'threats_blocked', value: data.metrics.threats_blocked || '0', icon: 'zap', accent: '#10b981', metaKey: 'threats_flagged', route: '/scan' },
          { id: 'score', labelKey: 'safety_score', value: data.metrics.safety_score || '100%', icon: 'shield', accent: '#22d3ee', metaKey: 'security_standing', route: null },
        ]);
      }

      if (data.trends) {
        setTrends(data.trends);
      }

      if (data.recent_activity) {
        setRecentActivity(data.recent_activity);
      }
    } catch (err) {
      console.error('Failed to fetch user dashboard analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserData();
  }, []);

  return (
    <PageWrapper>
      <PageHeader
        title={username ? `${t('welcome')}, ${username}` : t('welcome')}
        description={t('overview')}
      >
        <Button
          size="sm"
          variant="outline"
          onClick={() => navigate('/reports')}
          className="rounded-full border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-semibold h-9 px-4"
        >
          <FileText className="h-3.5 w-3.5 mr-1.5" /> {t('get_police_pdf')}
        </Button>
      </PageHeader>

      {/* 1. Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {metrics.map((m) => {
          const Icon = ICON_MAP[m.icon];
          return (
            <Card
              key={m.id}
              onClick={() => m.route && navigate(m.route)}
              className={`border border-white/10 bg-black/40 backdrop-blur-xl rounded-2xl shadow-inner transition-all group ${m.route
                  ? 'cursor-pointer hover:bg-white/[0.04] hover:border-white/20 hover:-translate-y-0.5'
                  : 'hover:bg-white/[0.02]'
                }`}
            >
              <CardContent className="p-3 sm:p-5">
                <div className="flex items-center justify-between mb-2 sm:mb-3">
                  <span className="text-[10.5px] xs:text-xs sm:text-sm font-medium text-zinc-400 group-hover:text-zinc-200 transition-colors">{t(m.labelKey)}</span>
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    {m.route && <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-zinc-500 opacity-60 group-hover:opacity-100 group-hover:text-emerald-400 transition-all" />}
                    <div className="p-1.5 sm:p-2 rounded-xl border border-white/5 bg-black/40 relative">
                      <div className="absolute inset-0 opacity-20 blur-md rounded-xl" style={{ backgroundColor: m.accent }} />
                      {Icon && <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 relative z-10" style={{ color: m.accent }} />}
                    </div>
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-bold tracking-tight mb-1 text-white">
                  {m.value}
                </div>
                <p className="text-[10px] sm:text-xs text-zinc-500 font-medium truncate">
                  {m.meta ? `${t(m.metaKey)}: ${m.meta}` : t(m.metaKey)}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 3. Charts & Activity/Checklist Row (Clean 2:1 Proportions) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6 items-stretch">

        {/* Trend Graph — full 2-column width */}
        <Card className="lg:col-span-2 border border-white/10 bg-black/40 backdrop-blur-xl rounded-3xl overflow-hidden shadow-inner flex flex-col justify-between h-[360px] sm:h-[380px]">
          <CardHeader className="pb-2 flex flex-row items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5 shrink-0">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-white tracking-tight">{t('activity_trends')}</CardTitle>
              <p className="text-xs text-zinc-400 mt-0.5 sm:mt-1">{t('activity_trends_desc')}</p>
            </div>
            <Badge variant="secondary" className="font-medium text-xs bg-white/5 text-zinc-300 rounded-full px-2.5 sm:px-3 py-1 border border-white/5 shrink-0">
              {t('last_7_days')}
            </Badge>
          </CardHeader>
          <CardContent className="px-4 sm:px-6 pb-4 sm:pb-6 pt-2 flex-1 flex flex-col justify-end">
            <TrendChart points={trends} emptyLabel={t('no_interactions_7d')} />
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card className="border border-white/10 bg-black/40 backdrop-blur-xl rounded-3xl shadow-inner flex flex-col h-[360px] sm:h-[380px] overflow-hidden">
          <CardHeader className="pb-3 flex flex-row items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5 shrink-0">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base sm:text-lg font-bold text-white tracking-tight">{t('recent_activity')}</CardTitle>
              {recentActivity.length > 0 && (
                <Badge variant="secondary" className="font-medium text-[11px] bg-white/5 text-zinc-400 rounded-full px-2 py-0.5 border border-white/5">
                  {recentActivity.length}
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-2.5 px-4 sm:px-6 pb-4 sm:pb-5 flex-1 overflow-y-auto custom-scrollbar pr-3 sm:pr-3.5 min-h-0">
            {recentActivity.length > 0 ? (
              recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  onClick={() => navigate(activity.source?.toLowerCase().includes('game') ? '/game' : '/scan')}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#0c0d10]/80 border border-white/10 hover:border-white/20 hover:bg-white/5 transition-colors group shadow-inner shrink-0 cursor-pointer"
                >
                  <div className="flex-1 min-w-0 pr-3">
                    <p className="text-xs font-semibold text-zinc-200 truncate">{activity.title}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 font-medium">{activity.source} · {activity.time}</p>
                  </div>
                  <div className={`p-1.5 rounded-full border shrink-0 ${activity.safe
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/20 text-red-400'
                    }`}>
                    {activity.safe ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 rounded-2xl border border-dashed border-white/10 bg-white/[0.01]">
                <p className="text-sm text-zinc-400 font-medium">{t('no_activity_yet')}</p>
                <p className="text-xs text-zinc-600 mt-1 max-w-[200px]">{t('no_activity_hint')}</p>
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </PageWrapper>
  );
}
