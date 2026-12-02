import React, { useState, useEffect, useRef } from 'react';
import { HardDrive, Upload, Activity, FileText, Clock, AlertTriangle, ShieldCheck, Search, ChevronRight } from 'lucide-react';
import api from '../services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { useLanguage } from '@/context/LanguageContext';

import { useNavigate } from 'react-router-dom';

export default function Forensics() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [selectedFile, setSelectedFile] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [report, setReport] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchTimeline();
  }, []);

  const fetchTimeline = async () => {
    try {
      const res = await api.getTimeline();
      setTimeline(res.data.events || []);
    } catch (err) {
      console.error('Failed to fetch timeline:', err);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
      setErrorMsg('');
      setReport(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setSelectedFile(e.dataTransfer.files[0]);
      setErrorMsg('');
      setReport(null);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setIsAnalyzing(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await api.analyseFile(formData);
      setReport(res.data);
      fetchTimeline();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Oops, something went wrong checking this file. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const renderRiskBadge = (score) => {
    if (score > 0.7) return <Badge variant="destructive" className="bg-red-500/20 text-red-500 font-bold px-3 py-1 text-sm">{t('danger_label')}</Badge>;
    if (score > 0.3) return <Badge className="bg-amber-500/20 text-amber-500 font-bold px-3 py-1 text-sm">{t('caution_label')}</Badge>;
    return <Badge className="bg-emerald-500/20 text-emerald-500 font-bold px-3 py-1 text-sm">{t('looks_safe')}</Badge>;
  };

  return (
    <PageWrapper>
      <PageHeader 
        title={t('file_page_title')} 
        description={t('file_page_desc')} 
      />

      <Tabs defaultValue="analyzer">
        <TabsList className="bg-black/40 border border-white/5 p-1 rounded-xl mb-4 backdrop-blur-md grid grid-cols-2 w-full max-w-md h-auto gap-1">
          <TabsTrigger value="analyzer" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center"><HardDrive className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('scan_a_file')}</TabsTrigger>
          <TabsTrigger value="timeline" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center"><Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('scan_history')}</TabsTrigger>
        </TabsList>

        <TabsContent value="analyzer" className="mt-0 space-y-6">
          {/* Upload Area */}
          <Card className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
            <CardContent className="pt-6">
              <div 
                className={`border-2 border-dashed rounded-2xl p-5 sm:p-10 text-center transition-colors ${selectedFile ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.02]'}`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
              >
                <input 
                  type="file" 
                  ref={fileInputRef}
                  className="hidden" 
                  onChange={handleFileChange}
                />
                
                {selectedFile ? (
                  <div className="space-y-4">
                    <div className="mx-auto w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center">
                      <FileText className="h-8 w-8 text-emerald-400" />
                    </div>
                    <div>
                      <p className="font-bold text-lg text-foreground break-all">{selectedFile.name}</p>
                      <p className="text-sm font-medium text-muted-foreground">{(selectedFile.size / 1024).toFixed(2)} KB</p>
                    </div>
                    <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 mt-6">
                      <Button variant="outline" size="lg" className="w-full sm:w-auto rounded-xl border-white/10 hover:border-white/20 text-zinc-300 hover:bg-white/5" onClick={() => setSelectedFile(null)}>{t('choose_another')}</Button>
                      <Button variant="indigo" size="lg" className="w-full sm:w-auto rounded-xl shadow-glow-primary px-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold" onClick={handleAnalyze} disabled={isAnalyzing}>
                        {isAnalyzing ? <Activity className="h-5 w-5 animate-spin mr-2" /> : <ShieldCheck className="h-5 w-5 mr-2" />}
                        {isAnalyzing ? t('analyzing_file') : t('scan_now')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 cursor-pointer py-4" onClick={() => fileInputRef.current?.click()}>
                    <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center">
                      <Upload className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-bold text-lg text-foreground">{t('upload_prompt')}</p>
                      <p className="text-sm font-medium text-muted-foreground mt-1">{t('upload_hint')}</p>
                    </div>
                  </div>
                )}
              </div>
              
              {errorMsg && (
                <div className="mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-medium flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  {errorMsg}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results Area */}
          {report && (
            <div className="space-y-6">
              <Card className={`border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl overflow-hidden shadow-xl`} style={{ borderTopWidth: 4, borderTopColor: report.risk_score > 0.7 ? '#ef4444' : report.risk_score > 0.3 ? '#f59e0b' : '#10b981' }}>
                <CardContent className="pt-6 space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        {renderRiskBadge(report.risk_score)}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold">{report.risk_score > 0.7 ? "Danger: Malware Detected" : report.risk_score > 0.3 ? "Suspicious File" : "Looks Clean"}</h2>
                    </div>
                    <div className="text-left sm:text-right space-y-2 min-w-[150px] bg-black/30 p-4 rounded-xl border border-white/5">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('danger_level')}</p>
                      <p className="text-3xl font-black" style={{ color: report.risk_score > 0.7 ? '#ef4444' : report.risk_score > 0.3 ? '#f59e0b' : '#10b981' }}>
                        {Math.round(report.risk_score * 100)}<span className="text-lg text-muted-foreground">/100</span>
                      </p>
                      <Progress value={report.risk_score * 100} className="w-full h-2 rounded-full" indicatorClassName={report.risk_score > 0.7 ? "bg-red-500" : report.risk_score > 0.3 ? "bg-amber-500" : "bg-emerald-500"} />
                    </div>
                  </div>

                  <div className="p-5 rounded-xl bg-black/30 border border-white/5 shadow-inner">
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                      <Activity className="h-4 w-4" /> {t('ai_explanation')}
                    </p>
                    <p className="text-base leading-relaxed font-medium">{report.summary}</p>
                  </div>

                  {report.risk_flags && report.risk_flags.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-sm font-bold text-foreground flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-red-400" /> {t('red_flags_found')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {report.risk_flags.map((flag, idx) => (
                          <Badge key={idx} variant="outline" className="border-red-500/30 text-red-500 bg-red-500/10 px-3 py-1 font-semibold rounded-lg text-sm">
                            {flag.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Action Plan */}
                  {report.risk_score > 0.3 && (
                    <div className="space-y-3 mt-6">
                      <p className="text-sm font-bold text-emerald-500 flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5" /> {t('your_action_plan')}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-black/30 border border-white/5 shadow-sm relative">
                          <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold shadow-md">1</div>
                          <h4 className="font-bold text-sm mb-2 mt-2">{t('delete_immediately')}</h4>
                          <p className="text-xs text-muted-foreground">{t('delete_immediately_desc')}</p>
                        </div>
                        <div className="p-4 rounded-xl bg-black/30 border border-white/5 shadow-sm relative">
                          <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold shadow-md">2</div>
                          <h4 className="font-bold text-sm mb-2 mt-2">{t('run_antivirus')}</h4>
                          <p className="text-xs text-muted-foreground">{t('run_antivirus_desc')}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Emergency Callout */}
                  {report.risk_score > 0.3 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between p-5 rounded-2xl bg-destructive/10 border border-destructive/30 gap-4 mt-6">
                      <p className="text-sm text-muted-foreground">{t('lost_funds_notice')}</p>
                      <Button variant="destructive" size="lg" className="rounded-full shadow-md whitespace-nowrap w-full sm:w-auto font-bold flex items-center justify-center gap-1.5" onClick={() => navigate('/reports')}>
                        {t('generate_1930_report')} <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="timeline" className="mt-0 space-y-6">
          <Card className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
            <CardContent className="pt-8 pb-8 px-4 sm:px-6">
              {timeline.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground flex flex-col items-center">
                  <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                    <Clock className="h-8 w-8 opacity-50" />
                  </div>
                  <p className="font-bold text-lg text-foreground mb-1">{t('no_history_yet')}</p>
                  <p className="text-sm font-medium">{t('no_history_hint')}</p>
                </div>
              ) : (
                <div className="relative pl-8 sm:pl-10 md:pl-0 space-y-8 before:absolute before:inset-0 before:left-4 sm:before:left-5 md:before:left-1/2 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-white/10 before:to-transparent">
                  {timeline.map((event, i) => (
                    <div key={event.event_id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full border-4 border-[#0c0d10] bg-emerald-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow-sm absolute left-4 sm:left-5 md:left-1/2 -translate-x-1/2 transform z-10">
                        <Activity className="h-3 w-3 text-white" />
                      </div>
                      <div className="w-full md:w-[calc(50%-2.5rem)] p-4 sm:p-5 rounded-xl border border-white/5 bg-black/30 shadow-sm transition-all hover:border-emerald-500/30 hover:bg-white/[0.02]">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2 gap-2">
                          <span className="font-bold text-foreground text-sm uppercase tracking-wide">{event.event_type.replace(/_/g, ' ')}</span>
                          <span className="text-xs font-semibold text-muted-foreground">{new Date(event.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-sm font-medium text-muted-foreground leading-relaxed">{event.description}</p>
                        {event.artifact && (
                          <div className="mt-3 text-xs bg-black/20 p-2 rounded-xl inline-flex items-center font-medium text-foreground border border-white/5">
                            <FileText className="h-3 w-3 mr-2 text-muted-foreground" />
                            {event.artifact}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageWrapper>
  );
}
