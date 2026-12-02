import React, { useState, useEffect } from 'react';
import { Info, AlertTriangle, Bell, Activity, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';

export default function Advisories() {
  const { language, t } = useLanguage();
  const [advisories, setAdvisories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAdvisories = async (isRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdvisories(language, isRefresh);
      setAdvisories(res.data);
    } catch (err) {
      console.error(err);
      setError('Could not fetch the latest Govt Alerts. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdvisories(false);
  }, [language]); // Refetch if language changes

  const getSeverityColor = (severity) => {
    switch(severity?.toLowerCase()) {
      case 'critical': return 'bg-red-500/20 text-red-500 border-red-500/30';
      case 'high': return 'bg-orange-500/20 text-orange-500 border-orange-500/30';
      case 'medium': return 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30';
      default: return 'bg-blue-500/20 text-blue-500 border-blue-500/30';
    }
  };

  return (
    <PageWrapper>
      <PageHeader 
        title={t('govt_alerts')}
        description={t('advisories_desc')}
      />

      <div className="flex justify-between items-center mb-6 mt-4">
        <p className="text-sm text-muted-foreground font-medium flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500" /> {t('live_feed_active')}
        </p>
        <Button variant="outline" size="sm" onClick={() => fetchAdvisories(true)} disabled={loading} className="rounded-full shadow-sm">
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> {t('refresh_btn')}
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-medium flex items-center gap-2 mb-6">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <Card key={i} className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl animate-pulse">
              <CardContent className="h-40" />
            </Card>
          ))}
        </div>
      ) : advisories.length === 0 ? (
        <div className="text-center py-16 bg-black/20 rounded-2xl border border-dashed border-white/5">
          <Bell className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
          <h3 className="text-xl font-bold">{t('no_active_alerts')}</h3>
          <p className="text-muted-foreground mt-2">{t('no_active_alerts_desc')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {advisories.map((adv) => (
            <Card key={adv.id} className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl overflow-hidden">
              <CardContent className="p-0">
                <div className="p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                    <Badge className={`px-3 py-1 text-xs font-bold uppercase tracking-wider border w-fit ${getSeverityColor(adv.severity)}`}>
                      {adv.severity} RISK
                    </Badge>
                    <span className="text-xs font-medium text-muted-foreground bg-white/5 px-3 py-1 rounded-full border border-white/5 w-fit">{adv.date}</span>
                  </div>
                  
                  <h3 className="text-xl sm:text-2xl font-black text-foreground leading-snug">{adv.simplified_title}</h3>
                  
                  <div className="p-3.5 sm:p-4 rounded-xl bg-black/30 border border-white/5">
                    <p className="text-xs sm:text-sm font-medium leading-relaxed text-zinc-300">
                      {adv.what_it_means}
                    </p>
                  </div>
                  
                  <div className="p-4 sm:p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2 flex items-center gap-2">
                      <Bell className="h-4 w-4" /> {t('action_required')}
                    </p>
                    <p className="text-sm sm:text-base font-bold text-emerald-300 leading-relaxed">
                      {adv.action_required}
                    </p>
                  </div>
                </div>

                <details className="group border-t border-white/5 bg-black/20">
                  <summary className="p-3.5 sm:p-4 px-4 sm:px-6 font-bold text-xs text-muted-foreground cursor-pointer hover:bg-white/[0.03] transition-colors list-none flex justify-between items-center uppercase tracking-widest">
                    <span className="flex items-center gap-2"><Info className="h-4 w-4" /> {t('geek_details')}</span>
                    <span className="group-open:hidden">{t('show_label')}</span>
                    <span className="hidden group-open:block">{t('hide_label')}</span>
                  </summary>
                  <div className="p-4 sm:p-6 border-t border-white/5 space-y-3 sm:space-y-4 bg-black/40 text-xs sm:text-sm">
                    <div>
                      <span className="font-bold text-muted-foreground mr-2">Advisory ID:</span>
                      <span className="font-mono text-zinc-300">{adv.id}</span>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground block mb-1">Affected Systems:</span>
                      <p className="font-medium text-foreground">{adv.affected_systems}</p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground block mb-1">Technical Description:</span>
                      <p className="text-muted-foreground leading-relaxed">{adv.description}</p>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
