import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, MessageSquare, Search, ArrowRight, Smartphone, Plus, Users } from 'lucide-react';
import api from '../services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { useLanguage } from '@/context/LanguageContext';

const VERDICT_CONFIG = {
  safe: {
    label: 'Safe',
    accent: '#10b981',
    badgeClass: 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10',
  },
  suspicious: {
    label: 'Caution',
    accent: '#f59e0b',
    badgeClass: 'border-amber-500/30 text-amber-400 bg-amber-500/10',
  },
  malicious: {
    label: 'High Risk',
    accent: '#ef4444',
    badgeClass: 'border-red-500/30 text-red-400 bg-red-500/10',
  },
};

export default function UrlScan() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [inputUrl, setInputUrl]   = useState('');
  const [inputText, setInputText] = useState('');
  const [inputUpi, setInputUpi]   = useState('');
  const [activeTab, setActiveTab] = useState('url');

  // Community Scam Registry state
  const [trendingScams, setTrendingScams] = useState([]);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportForm, setReportForm] = useState({ value: '', scam_category: 'UPI / Online Banking Fraud', amount_lost: '', notes: '' });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportMessage, setReportMessage] = useState('');

  const [scanning, setScanning]           = useState(false);
  const [currentResult, setCurrentResult] = useState(null);
  const [scanHistory, setScanHistory]     = useState([]);
  const [errorMsg, setErrorMsg]           = useState('');

  const fetchTrending = () => {
    api.getTrendingScams(8)
      .then(res => setTrendingScams(res.data?.items || []))
      .catch(() => {});
  };

  useEffect(() => {
    let isMounted = true;
    fetchTrending();
    api.getScanHistory(20).then(res => {
      if (!isMounted || !res.data) return;
      const history = res.data.map(item => ({
        id: item.id,
        text: item.target,
        status: item.verdict,
        score: Math.round((item.risk_score || 0) * 100),
        scannedAt: item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Recently'
      }));
      setScanHistory(history);
    }).catch(err => {
      console.warn('Failed to fetch past scans:', err);
    });
    return () => { isMounted = false; };
  }, []);

  const handleScan = async (activeTab, overrideUpi = null) => {
    setErrorMsg('');
    setScanning(true);
    setCurrentResult(null);
    try {
      if (activeTab === 'url') {
        if (!inputUrl.trim()) return;
        const res = await api.scanUrl({ url: inputUrl.trim() });
        const data = res.data;
        const result = {
          type: 'url', target: inputUrl.trim(),
          verdict: data.verdict || (data.is_safe ? 'safe' : 'malicious'),
          category: data.category || 'Website / Link',
          score: Math.round((data.risk_score || 0) * 100),
          summary: data.summary || data.details || "Scan completed.",
          flags: data.flags || [],
          recommendations: data.recommendations || [],
        };
        setCurrentResult(result);
        setScanHistory(p => [{ id: Date.now(), text: inputUrl.trim(), status: result.verdict, score: result.score, scannedAt: 'Just now' }, ...p]);
      } else if (activeTab === 'message') {
        if (!inputText.trim()) return;
        const res = await api.scanPhishing({ text: inputText.trim() });
        const data = res.data;
        const result = {
          type: 'message', target: inputText.trim().substring(0, 70) + (inputText.length > 70 ? '...' : ''),
          verdict: data.verdict || data.threat_level || 'safe',
          category: data.category || 'SMS / Text Message',
          score: Math.round((data.score || 0) * 100),
          summary: data.summary || data.details || "Scan completed.",
          flags: data.indicators || [],
          recommendations: data.recommendations || [],
        };
        setCurrentResult(result);
        setScanHistory(p => [{ id: Date.now(), text: `[SMS] ${inputText.trim().substring(0, 40)}...`, status: result.verdict, score: result.score, scannedAt: 'Just now' }, ...p]);
      } else if (activeTab === 'upi') {
        const query = (typeof overrideUpi === 'string' ? overrideUpi : inputUpi).trim();
        if (!query) return;
        if (typeof overrideUpi === 'string') setInputUpi(overrideUpi);
        const res = await api.lookupScamIndicator(query);
        const data = res.data;
        const result = {
          type: data.indicator_type || 'upi',
          target: data.normalized_value || query,
          verdict: data.verdict || 'safe',
          category: data.scam_category || 'Community Scam Registry',
          score: Math.round((data.risk_score || 0) * 100),
          summary: data.summary,
          flags: data.flags || [],
          reportCount: data.report_count || 0,
          totalLoss: data.total_reported_loss || 0,
          recommendations: [],
        };
        setCurrentResult(result);
        setScanHistory(p => [{ id: Date.now(), text: `[${(data.indicator_type || 'UPI').toUpperCase()}] ${result.target}`, status: result.verdict, score: result.score, scannedAt: 'Just now' }, ...p]);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Oops, something went wrong checking this. Please try again.');
    } finally {
      setScanning(false);
    }
  };

  const handleReportIndicator = async (e) => {
    e.preventDefault();
    if (!reportForm.value.trim()) return;
    setReportSubmitting(true);
    setReportMessage('');
    setErrorMsg('');
    try {
      const res = await api.reportScamIndicator({
        value: reportForm.value.trim(),
        scam_category: reportForm.scam_category,
        amount_lost: parseFloat(String(reportForm.amount_lost).replace(/,/g, '')) || 0,
        notes: reportForm.notes.trim(),
      });
      setReportMessage(res.data?.message || 'Reported to Community Scam Registry.');
      setReportForm({ value: '', scam_category: 'UPI / Online Banking Fraud', amount_lost: '', notes: '' });
      setShowReportForm(false);
      fetchTrending();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Could not submit report. Check the UPI ID or phone number format.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const vConfig = currentResult ? (VERDICT_CONFIG[currentResult.verdict] || VERDICT_CONFIG.safe) : null;

  return (
    <PageWrapper>
      <PageHeader 
        title={t('scan_page_title')} 
        description={t('scan_page_desc')} 
      />

      {/* Scanner Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-black/40 border border-white/5 p-1 rounded-xl backdrop-blur-md grid grid-cols-3 w-full max-w-xl h-auto gap-1">
          <TabsTrigger value="url" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center"><Globe className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('check_a_link')}</TabsTrigger>
          <TabsTrigger value="message" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center"><MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('check_a_message')}</TabsTrigger>
          <TabsTrigger value="upi" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center"><Smartphone className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('check_upi_phone')}</TabsTrigger>
        </TabsList>

        <Card className="mt-4 border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
          <CardContent className="pt-6 space-y-4">
            <TabsContent value="url" className="mt-0 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  type="text"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleScan('url')}
                  placeholder={t('scan_url_placeholder')}
                  className="flex-1 h-12 rounded-xl bg-black/40 border-white/10 focus-visible:border-emerald-500/50 font-mono text-sm shadow-inner"
                />
                <Button variant="indigo" size="xl" onClick={() => handleScan('url')} disabled={scanning || !inputUrl.trim()} className="w-full sm:w-auto shrink-0 rounded-xl shadow-glow-primary px-6">
                  <Search className="h-5 w-5 mr-2" />{scanning ? t('checking') : t('check_link_btn')}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="message" className="mt-0 space-y-4">
              <Textarea
                rows={5}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={t('scan_msg_placeholder')}
                className="bg-black/40 border-white/10 focus-visible:border-emerald-500/50 rounded-xl resize-none text-base p-4 shadow-inner"
              />
              <div className="flex justify-end">
                <Button variant="indigo" size="xl" onClick={() => handleScan('message')} disabled={scanning || !inputText.trim()} className="w-full sm:w-auto shrink-0 rounded-xl shadow-glow-primary px-6">
                  <MessageSquare className="h-5 w-5 mr-2" />{scanning ? t('checking') : t('check_text_btn')}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="upi" className="mt-0 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  type="text"
                  value={inputUpi}
                  onChange={(e) => setInputUpi(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleScan('upi')}
                  placeholder={t('scan_upi_placeholder')}
                  className="flex-1 h-12 rounded-xl bg-black/40 border-white/10 focus-visible:border-emerald-500/50 font-mono text-sm shadow-inner"
                />
                <Button variant="indigo" size="xl" onClick={() => handleScan('upi')} disabled={scanning || !inputUpi.trim()} className="w-full sm:w-auto shrink-0 rounded-xl shadow-glow-primary px-6">
                  <Search className="h-5 w-5 mr-2" />{scanning ? t('checking') : t('check_upi_btn')}
                </Button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => { setShowReportForm(v => !v); setReportMessage(''); }}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {t('report_scam_upi')}
                </button>
                {reportMessage && (
                  <span className="text-xs font-semibold text-emerald-400">{reportMessage}</span>
                )}
              </div>

              {showReportForm && (
                <form onSubmit={handleReportIndicator} className="p-4 rounded-xl bg-black/50 border border-white/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Input
                      required
                      value={reportForm.value}
                      onChange={(e) => setReportForm({ ...reportForm, value: e.target.value })}
                      placeholder={t('scan_upi_placeholder')}
                      className="bg-black/40 border-white/10 text-xs font-mono"
                    />
                    <select
                      value={reportForm.scam_category}
                      onChange={(e) => setReportForm({ ...reportForm, scam_category: e.target.value })}
                      className="h-10 rounded-md bg-black/60 border border-white/10 px-3 text-xs text-white"
                    >
                      <option value="UPI / Online Banking Fraud">UPI / Online Banking Fraud</option>
                      <option value="Electricity Bill Disconnection Fraud">Electricity Bill Disconnection Fraud</option>
                      <option value="Banking KYC Suspension Scam">Banking KYC Suspension Scam</option>
                      <option value="Digital Arrest / Police Impersonation">Digital Arrest / Police Impersonation</option>
                      <option value="Part-Time Job / Telegram Task Scam">Part-Time Job / Telegram Task Scam</option>
                    </select>
                    <Input
                      type="number"
                      min="0"
                      value={reportForm.amount_lost}
                      onChange={(e) => setReportForm({ ...reportForm, amount_lost: e.target.value })}
                      placeholder="Amount Lost INR (optional)"
                      className="bg-black/40 border-white/10 text-xs"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      value={reportForm.notes}
                      onChange={(e) => setReportForm({ ...reportForm, notes: e.target.value })}
                      placeholder="Brief note on how the scammer operated..."
                      className="flex-1 bg-black/40 border-white/10 text-xs"
                    />
                    <Button type="submit" size="sm" disabled={reportSubmitting} className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 h-10 shrink-0">
                      {reportSubmitting ? t('checking') : t('submit_registry_btn')}
                    </Button>
                  </div>
                </form>
              )}
            </TabsContent>

            {errorMsg && (
              <Alert variant="destructive" className="py-3 bg-red-500/10 border-red-500/20 text-red-400 rounded-xl mt-4">
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </Tabs>

      {/* Minimalist Results Card */}
      {currentResult && vConfig && (
        <Card className="mt-5 border border-white/10 bg-[#0c0d10]/90 backdrop-blur-xl rounded-2xl overflow-hidden">
          <CardContent className="p-5 space-y-4">
            {/* Header: Verdict + Target + Risk Score */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: vConfig.accent }} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-semibold text-white">{vConfig.label}</span>
                    {currentResult.category && currentResult.verdict !== 'safe' && (
                      <span className="text-xs text-zinc-400">· {currentResult.category}</span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-zinc-500 break-all line-clamp-1 mt-0.5">
                    {currentResult.target}
                  </p>
                </div>
              </div>
              <span className={`text-xs font-mono font-semibold px-2.5 py-1 rounded-md border shrink-0 ${vConfig.badgeClass}`}>
                {currentResult.score}/100
              </span>
            </div>

            {/* Plain 1-line summary */}
            <p className="text-sm text-zinc-300 leading-relaxed">
              {currentResult.summary}
            </p>

            {/* Concrete flags (only when present) */}
            {currentResult.flags?.length > 0 && (
              <ul className="space-y-1.5 pt-2 border-t border-white/5">
                {currentResult.flags.map((flag, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-zinc-300">
                    <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: vConfig.accent }} />
                    <span>{flag}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Compact 1930 Action (only when unsafe) */}
            {currentResult.verdict !== 'safe' && (
              <div className="pt-3 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span className="text-xs text-zinc-400">{t('lost_funds_notice')}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/reports')}
                  className="w-full sm:w-auto rounded-lg text-xs font-semibold border-red-500/30 text-red-300 hover:bg-red-500/15 hover:text-white shrink-0 h-8"
                >
                  {t('generate_1930_report')} <ArrowRight className="h-3 w-3 ml-1.5" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Community Scam Registry Live Feed (shown on UPI / Phone tab) */}
      {activeTab === 'upi' && trendingScams.length > 0 && (
        <Card className="mt-6 border border-white/10 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
          <CardHeader className="pb-3 px-4 sm:px-6 pt-5 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-bold flex items-center gap-2 text-white">
              <Users className="h-4 w-4 text-emerald-400" /> {t('trending_scams_title')}
            </CardTitle>
            <Badge variant="outline" className="text-xs border-white/10 text-zinc-400">
              {trendingScams.length} active
            </Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 px-4 sm:px-6 pb-6">
            {trendingScams.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleScan('upi', item.value)}
                className="text-left p-3.5 rounded-xl bg-[#0c0d10]/80 border border-white/10 hover:border-red-500/40 hover:bg-white/[0.03] transition-all flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase font-bold px-1.5 py-0 border-white/15 text-zinc-300">
                      {item.indicator_type}
                    </Badge>
                    <span className="text-xs font-mono font-bold text-white truncate">{item.value}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 truncate">{item.scam_category}</p>
                </div>
                <div className="text-right shrink-0">
                  <Badge variant={item.risk_level === 'critical' ? 'danger' : 'warning'} className="text-[10px] font-bold">
                    {item.report_count} {t('reports_count_label')}
                  </Badge>
                  {item.total_reported_loss > 0 && (
                    <p className="text-[10px] text-red-400 font-mono mt-1">Rs. {Math.round(item.total_reported_loss).toLocaleString()}</p>
                  )}
                </div>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Scan History */}
      <Card className="mt-8 border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
        <CardHeader className="pb-3 sm:pb-4 px-4 sm:px-6 pt-5 sm:pt-6">
          <CardTitle className="text-base sm:text-lg font-bold">{t('checked_so_far')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6 pb-6">
          {scanHistory.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8 bg-black/20 rounded-xl border border-dashed border-white/5">
              {t('no_scans_yet')}
            </p>
          )}
          {scanHistory.map((scan) => {
            const variantMap = { malicious: 'danger', suspicious: 'warning', safe: 'success' };
            const labelMap = { malicious: t('danger_label'), suspicious: t('caution_label'), safe: t('safe_label') };
            return (
              <div
                key={scan.id}
                className="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-black/30 border border-white/5 hover:bg-white/[0.03] transition-colors"
                style={{ borderLeft: `4px solid ${scan.status === 'malicious' ? '#ef4444' : scan.status === 'suspicious' ? '#f59e0b' : '#10b981'}` }}
              >
                <div className="flex-1 min-w-0 pr-3 sm:pr-4">
                  <p className="text-xs sm:text-sm font-medium text-foreground truncate">{scan.text}</p>
                </div>
                <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                  <span className="text-[11px] sm:text-xs font-medium text-muted-foreground hidden sm:inline-block">{scan.scannedAt}</span>
                  <Badge variant={variantMap[scan.status] || 'success'} className="uppercase text-[11px] sm:text-xs font-bold px-2 py-0.5">{labelMap[scan.status]}</Badge>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </PageWrapper>
  );
}
