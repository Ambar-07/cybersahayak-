import React, { useState, useEffect, useRef } from 'react';
import { FileText, Download, FileCheck, FileOutput, AlertTriangle, RefreshCw, Pencil, Clock, Sparkles, Loader2, Mic, MicOff } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';

const SCENARIO_OPTIONS = [
  { label: 'UPI / Online Banking Fraud', type: 'phishing' },
  { label: 'Electricity Bill / KYC Phishing Scam', type: 'phishing' },
  { label: 'Digital Arrest / Police Impersonation', type: 'social_engineering' },
  { label: 'Part-Time Job / Telegram Task Fraud', type: 'social_engineering' },
  { label: 'Social Media / Account Takeover', type: 'unauthorised_access' },
  { label: 'Malicious APK / Malware Attack', type: 'malware' },
  { label: 'Ransomware / Online Blackmail', type: 'ransomware' },
];

const EMPTY_FORM = {
  fullName: '',
  mobile: '',
  email: '',
  cityState: '',
  address: '',
  scenarioLabel: SCENARIO_OPTIONS[0].label,
  incidentType: SCENARIO_OPTIONS[0].type,
  incidentDate: new Date().toISOString().split('T')[0],
  narrative: '',
  amount: '',
  upi: '',
  account: '',
  utr: '',
  suspectContact: '',
};

function loadMetaMap() {
  try {
    return JSON.parse(localStorage.getItem('cybersahayak_complaint_meta') || '{}');
  } catch {
    return {};
  }
}

function saveReportMeta(reportId, meta) {
  if (!reportId) return;
  const map = loadMetaMap();
  map[String(reportId)] = meta;
  localStorage.setItem('cybersahayak_complaint_meta', JSON.stringify(map));
}

function parseDossierMarkdown(text) {
  if (!text) return {
    complainant: '', date: '', category: '', summary: '',
    financial: null, urls: [], files: [], findings: []
  };
  const getMatch = (regex) => {
    const m = text.match(regex);
    return m ? m[1].trim().replace(/[`]/g, '') : '';
  };
  
  const complainant = getMatch(/- \*\*Name:\*\*\s*(.+)/);
  const date = getMatch(/- \*\*Date of Incident:\*\*\s*(.+)/);
  const category = getMatch(/- \*\*Category:\*\*\s*(.+)/);
  
  const summaryMatch = text.match(/- \*\*Incident Summary:\*\*\s*([\s\S]*?)(?=\n- \*\*|\n##|$)/);
  const summary = summaryMatch ? summaryMatch[1].trim().replace(/[`]/g, '') : '';
  
  const upi = getMatch(/- \*\*Suspect UPI ID:\*\*\s*(.+)/);
  const account = getMatch(/- \*\*Suspect Bank Account Number:\*\*\s*(.+)/);
  const amount = getMatch(/- \*\*Amount Defrauded \(INR\):\*\*\s*(.+)/);
  const utr = getMatch(/- \*\*Transaction UTR \/ Reference ID:\*\*\s*(.+)/);
  
  const urlsMatch = text.match(/- \*\*Suspect \/ Malicious URLs:\*\*([\s\S]*?)(?=##|\n- \*\*|$)/);
  const urls = urlsMatch ? [...urlsMatch[1].matchAll(/-\s*[`]?([^`\r\n]+)[`]?/g)].map(m => m[1].trim()) : [];
  
  const filesMatch = text.match(/- \*\*Flagged Malicious Files:\*\*([\s\S]*?)(?=##|\n- \*\*|$)/);
  const files = filesMatch ? [...filesMatch[1].matchAll(/-\s*[`]?([^`\r\n]+)[`]?/g)].map(m => m[1].trim()) : [];

  const findingsMatch = text.match(/- \*\*Key Findings:\*\*([\s\S]*?)(?=##|\n- \*\*|$)/);
  const findings = findingsMatch ? [...findingsMatch[1].matchAll(/-\s*([^\r\n]+)/g)].map(m => m[1].trim()) : [];
  
  return {
    complainant, date, category, summary,
    financial: (upi || account || amount || utr) ? { upi, account, amount, utr } : null,
    urls, files, findings
  };
}

export default function Reports() {
  const { language, t } = useLanguage();
  const [selectedReport, setSelectedReport]     = useState(null);
  const [selectedDossierText, setSelectedDossierText] = useState('');
  const [reportDetail, setReportDetail]         = useState(null);
  const [loadingDetail, setLoadingDetail]       = useState(false);
  const [generating, setGenerating]             = useState(false);
  const [pdfGenerating, setPdfGenerating]       = useState(false);
  const [reports, setReports]                   = useState([]);
  const [pageTab, setPageTab]                   = useState('draft'); // 'draft' | 'saved'
  const [editingId, setEditingId]               = useState(null);
  const [formData, setFormData]                 = useState(EMPTY_FORM);
  const [formError, setFormError]               = useState('');
  const [metaMap, setMetaMap]                   = useState(() => loadMetaMap());
  const [authUser, setAuthUser]                 = useState({ name: '', email: '' });
  const [aiStory, setAiStory]                   = useState('');
  const [aiExtracting, setAiExtracting]         = useState(false);
  const [aiStatus, setAiStatus]                 = useState('');
  const [isListening, setIsListening]           = useState(false);
  const pdfTemplateRef = useRef(null);
  const recognitionRef = useRef(null);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchWithFallback = async (url, options = {}) => {
    try {
      const res = await fetch(url, options);
      if (res.ok) return res;
    } catch (_) {}
    return fetch(`http://localhost:8000${url}`, options);
  };

  const fetchReports = async () => {
    try {
      const headers = { ...getAuthHeaders(), 'Content-Type': 'application/json' };
      const res = await fetchWithFallback('/api/v1/reports', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.reports) {
          const mapped = data.reports.map(r => {
            const reportId = r.id || r.report_id;
            const incId = r.incident_id;
            return {
              id: reportId,
              reportId: reportId,
              incidentId: incId,
              title: r.title || `Incident Report - Alert #${String(incId || reportId || '').substring(0, 6)}`,
              type: r.severity ? `${r.severity.toUpperCase()} Priority` : (r.type || 'Police Complaint (1930)'),
              severity: r.severity || 'high',
              generatedAt: (r.generated_at || r.created_at) ? new Date(r.generated_at || r.created_at).toLocaleDateString() : 'Recent',
              status: r.status || 'draft',
            };
          });
          setReports(mapped);
          if (mapped.length > 0 && !selectedReport) {
            handleSelectReport(mapped[0]);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    }
  };

  const handleSelectReport = async (report) => {
    setSelectedReport(report);
    setLoadingDetail(true);
    setSelectedDossierText('');
    setReportDetail(null);

    const reportId = report.id || report.reportId;
    const incId = report.incidentId;
    const headers = getAuthHeaders();

    try {
      // 1. Fetch NCCRP markdown dossier text
      let nccrpRes = await fetchWithFallback(`/api/v1/reports/${reportId}/export/nccrp`, { headers }).catch(() => null);
      if (!nccrpRes || !nccrpRes.ok) {
        if (incId) {
          nccrpRes = await fetchWithFallback(`/api/v1/incident/${incId}/export/nccrp`, { headers }).catch(() => null);
        }
      }
      if (nccrpRes && nccrpRes.ok) {
        const mdText = await nccrpRes.text();
        setSelectedDossierText(mdText);
      }

      // 2. Fetch full structured JSON report
      const jsonRes = await fetchWithFallback(`/api/v1/reports/${reportId}`, { headers }).catch(() => null);
      if (jsonRes && jsonRes.ok) {
        const jsonData = await jsonRes.json();
        setReportDetail(jsonData);
      }
    } catch (err) {
      console.error('Failed to fetch report details:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    fetchReports();
    fetchWithFallback('/api/v1/auth/me', { headers: getAuthHeaders() })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((user) => {
        if (user) {
          const u = { name: user.name || user.username || '', email: user.email || '' };
          setAuthUser(u);
          setFormData((prev) => ({
            ...prev,
            fullName: prev.fullName || u.name,
            email: prev.email || u.email,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const resetDraftForm = () => {
    setEditingId(null);
    setFormError('');
    setAiStory('');
    setAiStatus('');
    setFormData({
      ...EMPTY_FORM,
      fullName: authUser.name || '',
      email: authUser.email || '',
      incidentDate: new Date().toISOString().split('T')[0],
    });
  };

  const handleAiAutoFill = async () => {
    if (aiStory.trim().length < 10) {
      setFormError('Describe the incident in at least 10 characters so AI can extract the details.');
      return;
    }
    setFormError('');
    setAiStatus('');
    setAiExtracting(true);
    try {
      const res = await api.extractComplaintWithAI(aiStory.trim());
      const f = res.data?.fields || {};
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || authUser.name || '',
        email: prev.email || authUser.email || '',
        cityState: f.cityState || prev.cityState,
        address: f.address || prev.address,
        mobile: f.mobile || prev.mobile,
        scenarioLabel: f.scenarioLabel || prev.scenarioLabel,
        incidentType: f.incidentType || prev.incidentType,
        incidentDate: f.incidentDate || prev.incidentDate,
        narrative: f.narrative || prev.narrative,
        amount: f.amount || prev.amount,
        upi: f.upi || prev.upi,
        account: f.account || prev.account,
        utr: f.utr || prev.utr,
        suspectContact: f.suspectContact || prev.suspectContact,
      }));
      setAiStatus(t('ai_autofill_done'));
    } catch (err) {
      console.error('AI auto-fill failed:', err);
      setFormError('Could not auto-fill from description right now. Please try again or fill the form manually.');
    } finally {
      setAiExtracting(false);
    }
  };

  const toggleVoiceDictation = () => {
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setFormError('Voice dictation requires Chrome or Edge browser.');
      return;
    }
    if (isListening) {
      try { recognitionRef.current?.stop(); } catch (_) {}
      setIsListening(false);
      return;
    }
    setFormError('');
    const baseText = aiStory.trim();
    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onstart = () => setIsListening(true);
    rec.onresult = (event) => {
      let spoken = '';
      for (let i = 0; i < event.results.length; i++) {
        spoken += event.results[i][0].transcript;
      }
      setAiStory([baseText, spoken.trim()].filter(Boolean).join(' '));
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    rec.start();
  };

  const openEditDetailsWizard = () => {
    if (!selectedReport) return;
    const existing = metaMap[String(selectedReport.id)] || {};
    setEditingId(String(selectedReport.id));
    setFormError('');
    setFormData({
      fullName: existing.fullName || authUser.name || complainantName || '',
      mobile: existing.mobile || '',
      email: existing.email || authUser.email || '',
      cityState: existing.cityState || '',
      address: existing.address || '',
      scenarioLabel: existing.scenarioLabel || incidentCategory || SCENARIO_OPTIONS[0].label,
      incidentType: existing.incidentType || SCENARIO_OPTIONS[0].type,
      incidentDate: existing.incidentDate || incidentDate || new Date().toISOString().split('T')[0],
      narrative: existing.narrative || incidentSummary || '',
      amount: existing.amount || financial?.amount?.replace(/^Rs\.?\s*/i, '') || '',
      upi: existing.upi || financial?.upi || '',
      account: existing.account || financial?.account || '',
      utr: existing.utr || financial?.utr || '',
      suspectContact: existing.suspectContact || suspectUrls.join(', ') || '',
    });
    setPageTab('draft');
  };

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    setFormError('');
    if (formData.fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (formData.cityState.trim().length < 2) {
      setFormError('Please enter your city / district and state.');
      return;
    }
    if (formData.narrative.trim().length < 15) {
      setFormError('Please describe what happened in at least 15 characters.');
      return;
    }

    // Editing metadata on an already generated report
    if (editingId) {
      saveReportMeta(editingId, { ...formData });
      setMetaMap(loadMetaMap());
      resetDraftForm();
      setPageTab('saved');
      return;
    }

    setGenerating(true);
    try {
      const headers = { ...getAuthHeaders(), 'Content-Type': 'application/json' };
      const extraParts = [];
      if (formData.amount.trim()) extraParts.push(`Amount defrauded: Rs. ${formData.amount.trim()}.`);
      if (formData.upi.trim()) extraParts.push(`Suspect UPI ID: ${formData.upi.trim()}.`);
      if (formData.account.trim()) extraParts.push(`Suspect Bank Account: ${formData.account.trim()}.`);
      if (formData.utr.trim()) extraParts.push(`UTR: ${formData.utr.trim()}.`);
      if (formData.suspectContact.trim()) extraParts.push(`Suspect link/contact: ${formData.suspectContact.trim()}.`);

      const fullDescription = [
        formData.narrative.trim(),
        extraParts.length ? extraParts.join(' ') : '',
      ].filter(Boolean).join(' ');

      // 1. Create the real incident record in PostgreSQL
      const incRes = await fetchWithFallback('/api/v1/incident', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: `${formData.scenarioLabel} (${formData.cityState.trim()})`,
          description: fullDescription,
          incident_type: formData.incidentType,
          reported_by: formData.fullName.trim(),
          affected_systems: ['citizen-device'],
        }),
      });
      if (!incRes || !incRes.ok) throw new Error('Failed to save incident details');
      const createdInc = await incRes.json();

      // 2. Compile the formal report linked to that incident
      const repRes = await fetchWithFallback('/api/v1/reports', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          incident_id: createdInc.id,
          title: `${formData.scenarioLabel} - ${formData.fullName.trim()}`,
          status: 'final',
          include_forensics: false,
        }),
      });
      if (!repRes || !repRes.ok) throw new Error('Failed to generate complaint report');
      const newReport = await repRes.json();

      // 3. Persist complainant particulars locally so every PDF cell stays populated
      saveReportMeta(newReport.report_id, { ...formData });
      setMetaMap(loadMetaMap());
      resetDraftForm();
      await fetchReports();
      handleSelectReport({
        id: newReport.report_id,
        reportId: newReport.report_id,
        incidentId: newReport.incident_id,
        title: newReport.title,
        type: formData.scenarioLabel,
        severity: newReport.executive_summary?.severity || 'high',
        generatedAt: formData.incidentDate,
        status: newReport.status || 'final',
      });
      setPageTab('saved');
    } catch (err) {
      console.error('Error generating complaint:', err);
      setFormError('Could not save complaint. Please check your inputs and try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportNccrp = async (id, title) => {
    try {
      let text = displayMarkdown;
      if (!text) {
        const headers = getAuthHeaders();
        let res = await fetchWithFallback(`/api/v1/reports/${id}/export/nccrp`, { headers });
        if (!res || !res.ok) {
          if (selectedReport?.incidentId) {
            res = await fetchWithFallback(`/api/v1/incident/${selectedReport.incidentId}/export/nccrp`, { headers });
          }
        }
        if (!res || !res.ok) throw new Error('Failed to generate complaint markdown');
        text = await res.text();
      }
      const blob = new Blob([text], { type: 'text/markdown' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Cyber_Crime_Complaint_${(title || '1930').replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download complaint markdown:', err);
    }
  };

  const handleDownloadPDF = async () => {
    if (!selectedReport || !pdfTemplateRef.current) return;
    setPdfGenerating(true);
    try {
      const element = pdfTemplateRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        width: 794,
        height: 1122,
        windowWidth: 794,
        windowHeight: 1122,
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      const pdf = new jsPDF('p', 'mm', 'a4');
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      const fileId = String(selectedReport.incidentId || selectedReport.id || 'complaint').substring(0, 8);
      pdf.save(`Cyber_Crime_Complaint_${fileId}.pdf`);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
    }
    setPdfGenerating(false);
  };

  const exec = reportDetail?.executive_summary;
  const threat = reportDetail?.threat_section;
  const forensics = reportDetail?.forensics_section;

  const parsedDossier = parseDossierMarkdown(selectedDossierText);
  const customMeta = selectedReport ? (metaMap[String(selectedReport.id)] || null) : null;

  const complainantName = customMeta?.fullName || authUser.name || parsedDossier.complainant || exec?.reported_by || '';
  const complainantMobile = customMeta?.mobile || '';
  const complainantEmail = customMeta?.email || authUser.email || '';
  const complainantAddress = customMeta?.address || '';
  const complaintPlace = customMeta?.cityState || '';
  const incidentDate = customMeta?.incidentDate || parsedDossier.date || selectedReport?.generatedAt || new Date().toISOString().split('T')[0];
  const incidentCategory = customMeta?.scenarioLabel || parsedDossier.category || exec?.incident_type || selectedReport?.type || 'Cyber Crime';
  const incidentSummary = customMeta?.narrative || parsedDossier.summary || exec?.summary || 'Details of the cyber crime incident are submitted herewith for necessary legal action and investigation.';

  const suspectUrls = customMeta?.suspectContact
    ? [customMeta.suspectContact]
    : (parsedDossier.urls && parsedDossier.urls.length > 0)
      ? parsedDossier.urls
      : (threat?.malicious_urls ? threat.malicious_urls.filter(u => !u.includes('w3.org') && !u.includes('adobe.com') && !u.includes('github.com')) : []);
  const flaggedFiles = (parsedDossier.files && parsedDossier.files.length > 0)
    ? parsedDossier.files
    : (forensics?.suspicious_files ? forensics.suspicious_files.filter(f => !f.toLowerCase().includes('resume') && !f.toLowerCase().includes('question_bank')) : []);

  const customFinancial = (customMeta && (customMeta.amount || customMeta.upi || customMeta.account || customMeta.utr))
    ? {
        amount: customMeta.amount ? (customMeta.amount.toLowerCase().startsWith('rs') ? customMeta.amount : `Rs. ${customMeta.amount}`) : '',
        upi: customMeta.upi || '',
        account: customMeta.account || '',
        utr: customMeta.utr || '',
      }
    : null;
  const financial = customFinancial || parsedDossier.financial;

  const displayMarkdown = customMeta
    ? [
        `# Cyber Crime Complaint Application (NCCRP / 1930)`,
        ``,
        `**To,**  \nThe Station House Officer (SHO),  \nCyber Crime Police Station / Local Police Station,  \n${complaintPlace || '[City / District, State]'}  \n*(Copy for filing on National Cyber Crime Reporting Portal – Helpline 1930 / cybercrime.gov.in)*`,
        ``,
        `**Subject:** Formal Complaint regarding Cyber Crime / Online Fraud (${incidentCategory})`,
        ``,
        `Respected Sir / Madam,`,
        ``,
        `## 1. Particulars of the Complainant`,
        `- **Full Name:** ${complainantName}`,
        `- **Mobile Number:** ${complainantMobile || 'Not provided'}`,
        `- **Email ID:** ${complainantEmail || 'Not provided'}`,
        `- **Address:** ${complainantAddress || complaintPlace || 'Not provided'}`,
        ``,
        `## 2. Statement of Facts / Incident Details`,
        `- **Date of Incident:** ${incidentDate}`,
        `- **Nature of Offence:** ${incidentCategory}`,
        `- **Incident Summary:** ${incidentSummary}`,
        ``,
        `## 3. Details of Financial Loss & Fraudulent Transaction`,
        ...(financial
          ? [
              financial.amount ? `- **Amount Defrauded (INR):** ${financial.amount}` : null,
              financial.upi ? `- **Suspect UPI ID / VPA:** \`${financial.upi}\`` : null,
              financial.account ? `- **Beneficiary Bank Account No.:** \`${financial.account}\`` : null,
              financial.utr ? `- **Transaction Reference / UTR No.:** \`${financial.utr}\`` : null,
            ].filter(Boolean)
          : [`- Not applicable. No direct monetary loss or fraudulent bank transfer is reported in this incident.`]),
        ``,
        `## 4. Digital & Documentary Evidence Enclosed`,
        ...(suspectUrls.length > 0 ? [`- **Suspect URL / Contact:** \`${suspectUrls.join(', ')}\``] : []),
        `- Supporting copies of SMS/WhatsApp messages, call logs, bank statements, and transaction receipts are enclosed herewith.`,
        ``,
        `## 5. Prayer`,
        `1. Register an FIR / formal complaint under **Section 318 of BNS, 2023** and **Section 66D of the IT Act, 2000**.`,
        `2. Issue preservation notices under **Section 94 of BNSS, 2023** to banks, payment aggregators, and telecom operators.`,
        ...(financial ? [`3. Issue urgent directions under **Section 106 of BNSS, 2023** to freeze the beneficiary account(s) / UPI handle above.`] : []),
        ``,
        `---`,
        `**Complainant Signature:** _______________________  \n**Name:** ${complainantName}  \n**Date:** ${incidentDate}  \n**Place:** ${complaintPlace || '__________________'}`,
      ].join('\n')
    : selectedDossierText;

  return (
    <PageWrapper>
      <PageHeader 
        title={t('reports_title')} 
        description={t('reports_desc')}
      />

      <Tabs value={pageTab} onValueChange={setPageTab}>
        <TabsList className="bg-black/40 border border-white/5 p-1 rounded-xl mb-4 backdrop-blur-md grid grid-cols-2 w-full max-w-md h-auto gap-1">
          <TabsTrigger value="draft" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center">
            <FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {editingId ? t('tab_edit_complaint') : t('tab_draft_complaint')}
          </TabsTrigger>
          <TabsTrigger value="saved" className="gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold justify-center">
            <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> {t('tab_saved_complaints')}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Guided Inline Complaint Builder (File Checker style) */}
        <TabsContent value="draft" className="mt-0 space-y-5">
          {/* AI Incident Auto-Fill Card */}
          {!editingId && (
            <Card className="border border-emerald-500/20 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
              <CardContent className="p-5 sm:p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
                      {t('ai_autofill_title')}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">{t('ai_autofill_desc')}</p>
                  </div>
                </div>
                <Textarea
                  rows={3}
                  value={aiStory}
                  onChange={(e) => setAiStory(e.target.value)}
                  placeholder={t('ai_autofill_ph')}
                  className="bg-[#0c0d10]/80 border-white/10 text-sm text-white"
                  disabled={aiExtracting}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={toggleVoiceDictation}
                    disabled={aiExtracting}
                    className={cn(
                      "rounded-xl text-xs h-9 px-3 border-white/10",
                      isListening ? "bg-red-600/20 border-red-500/40 text-red-300 animate-pulse" : "bg-black/40 text-zinc-300 hover:text-white"
                    )}
                  >
                    {isListening ? <><MicOff className="h-3.5 w-3.5 mr-1.5" /> Stop Mic</> : <><Mic className="h-3.5 w-3.5 mr-1.5" /> Speak ({language === 'hi' ? 'Hindi' : 'English'})</>}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAiAutoFill}
                    disabled={aiExtracting || aiStory.trim().length < 10}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 h-9"
                  >
                    {aiExtracting ? (
                      <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> {t('ai_autofill_working')}</>
                    ) : (
                      <><Sparkles className="h-3.5 w-3.5 mr-1.5" /> {t('ai_autofill_btn')}</>
                    )}
                  </Button>
                </div>
                {aiStatus && (
                  <p className="text-xs font-semibold text-emerald-400 pt-1">{aiStatus}</p>
                )}
              </CardContent>
            </Card>
          )}

          <Card className="border border-white/10 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
            <CardContent className="p-5 sm:p-8">
              <form onSubmit={handleSubmitComplaint} className="space-y-6">
                {formError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                    {formError}
                  </div>
                )}

                {/* Section 1: Complainant & Place */}
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">{t('sec_1_complainant')}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_full_name')}</Label>
                      <Input
                        required
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_city_state')}</Label>
                      <Input
                        required
                        value={formData.cityState}
                        onChange={(e) => setFormData({ ...formData, cityState: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_mobile')}</Label>
                      <Input
                        value={formData.mobile}
                        onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_email')}</Label>
                      <Input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300">{t('field_address')}</Label>
                    <Input
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                    />
                  </div>
                </div>

                {/* Section 2: Case & Scenario */}
                <div className="space-y-3 border-t border-white/10 pt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">{t('sec_2_incident')}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_crime_type')}</Label>
                      <select
                        value={formData.scenarioLabel}
                        onChange={(e) => {
                          const opt = SCENARIO_OPTIONS.find(o => o.label === e.target.value) || SCENARIO_OPTIONS[0];
                          setFormData({ ...formData, scenarioLabel: opt.label, incidentType: opt.type });
                        }}
                        className="mt-1 w-full h-10 rounded-md bg-[#0c0d10]/80 border border-white/10 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        {SCENARIO_OPTIONS.map((o) => (
                          <option key={o.label} value={o.label} className="bg-[#0c0d10]">{o.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_incident_date')}</Label>
                      <Input
                        type="date"
                        required
                        value={formData.incidentDate}
                        onChange={(e) => setFormData({ ...formData, incidentDate: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300">{t('field_statement')}</Label>
                    <Textarea
                      required
                      rows={4}
                      value={formData.narrative}
                      onChange={(e) => setFormData({ ...formData, narrative: e.target.value })}
                      placeholder={t('field_statement_ph')}
                      className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                    />
                  </div>
                </div>

                {/* Section 3: Financial & Suspect Details */}
                <div className="space-y-3 border-t border-white/10 pt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">{t('sec_3_financial')}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_amount')}</Label>
                      <Input
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_upi')}</Label>
                      <Input
                        value={formData.upi}
                        onChange={(e) => setFormData({ ...formData, upi: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_account')}</Label>
                      <Input
                        value={formData.account}
                        onChange={(e) => setFormData({ ...formData, account: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-300">{t('field_utr')}</Label>
                      <Input
                        value={formData.utr}
                        onChange={(e) => setFormData({ ...formData, utr: e.target.value })}
                        className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300">{t('field_suspect_contact')}</Label>
                    <Input
                      value={formData.suspectContact}
                      onChange={(e) => setFormData({ ...formData, suspectContact: e.target.value })}
                      className="mt-1 bg-[#0c0d10]/80 border-white/10 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-white/10">
                  {editingId && (
                    <Button type="button" variant="outline" onClick={() => { resetDraftForm(); setPageTab('saved'); }} className="rounded-xl border-white/10 text-zinc-300">
                      {t('btn_cancel_edit')}
                    </Button>
                  )}
                  <Button type="submit" disabled={generating} className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 h-10">
                    {generating ? t('generating') : editingId ? t('btn_save_changes') : t('btn_generate_complaint')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Saved Complaints & PDF Download */}
        <TabsContent value="saved" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 items-start">
        {/* Left: Compact Complaints List */}
        <Card className="border border-white/10 bg-black/40 backdrop-blur-xl rounded-2xl overflow-hidden shadow-xl">
          <CardHeader className="py-3.5 px-4 border-b border-white/5 bg-white/[0.02] flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold flex items-center gap-2 text-white">
              <FileText className="h-4 w-4 text-emerald-400" /> {t('my_complaints')}
            </CardTitle>
            <Button variant="ghost" size="icon" onClick={fetchReports} className="h-7 w-7 text-zinc-400 hover:text-white">
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <div className="overflow-y-auto max-h-[260px] lg:max-h-[600px] p-2 space-y-1 custom-scrollbar">
            {reports.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <FileText className="h-7 w-7 text-zinc-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-zinc-300">{t('no_complaints_yet')}</p>
                <p className="text-xs text-zinc-500 mt-1">Click "Draft New Complaint" above to create one.</p>
              </div>
            ) : reports.map((report, idx) => {
              const isSelected = selectedReport?.id === report.id;
              return (
                <button
                  key={report.id ? `rep-${report.id}` : `rep-${idx}`}
                  onClick={() => handleSelectReport(report)}
                  className={cn(
                    'flex items-center gap-3 w-full px-3 py-2.5 text-left rounded-xl transition-all border cursor-pointer',
                    isSelected
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                  )}
                >
                  <FileCheck className={cn("h-4 w-4 shrink-0", isSelected ? "text-emerald-400" : "text-zinc-500")} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-xs font-semibold truncate", isSelected ? "text-emerald-300" : "text-zinc-200")}>{report.title}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{report.generatedAt}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Right: Clean Complaint Preview */}
        <Card className="border border-white/10 bg-black/40 backdrop-blur-xl rounded-2xl min-h-[520px] flex flex-col shadow-xl">
          <CardContent className="p-5 sm:p-6 flex-1 flex flex-col gap-4">
            {selectedReport ? (
              <>
                {/* Full-width Header + Clean Action Row */}
                <div className="space-y-3 border-b border-white/10 pb-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">{selectedReport.title}</h2>
                    <span className="text-xs text-zinc-400">Date: {incidentDate}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button 
                        size="sm"
                        onClick={handleDownloadPDF}
                        disabled={pdfGenerating}
                        className="rounded-xl font-bold px-4 bg-emerald-600 hover:bg-emerald-500 text-white h-9"
                      >
                        <Download className="h-4 w-4 mr-1.5" /> {pdfGenerating ? t('btn_creating_pdf') : t('btn_download_pdf')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={openEditDetailsWizard}
                        className="rounded-xl font-semibold px-3.5 border-white/10 hover:border-white/25 text-zinc-200 hover:bg-white/5 h-9"
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" /> {t('btn_edit_details')}
                      </Button>
                    </div>
                    <Button 
                      size="sm"
                      variant="ghost" 
                      className="rounded-xl text-xs text-zinc-400 hover:text-white h-8 px-2.5"
                      onClick={() => handleExportNccrp(selectedReport.id, selectedReport.title)}
                    >
                      <FileOutput className="h-3.5 w-3.5 mr-1.5" /> {t('btn_save_text')}
                    </Button>
                  </div>
                </div>

                {/* Gentle Citizen Prompt if personal info isn't filled yet */}
                {(!complaintPlace || !complainantMobile) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                    <span>{t('missing_info_banner')}</span>
                    <button
                      type="button"
                      onClick={openEditDetailsWizard}
                      className="font-bold text-amber-300 hover:text-white underline underline-offset-2 cursor-pointer shrink-0"
                    >
                      {t('btn_fill_details')}
                    </button>
                  </div>
                )}

                {/* Clean Readable Complaint Letter */}
                <div className="flex-1 bg-[#0a0b0e] p-5 sm:p-6 rounded-xl border border-white/10 overflow-y-auto max-h-[560px] custom-scrollbar">
                  {loadingDetail ? (
                    <div className="py-16 text-center text-sm text-zinc-400">Loading complaint...</div>
                  ) : displayMarkdown ? (
                    <div className="prose prose-sm prose-invert max-w-none leading-relaxed prose-h1:text-base prose-h1:font-bold prose-h1:border-b prose-h1:border-white/10 prose-h1:pb-2 prose-h1:mb-4 prose-h2:text-xs prose-h2:uppercase prose-h2:tracking-wider prose-h2:text-emerald-400 prose-h2:mt-5 prose-h2:mb-2 prose-p:text-zinc-200 prose-li:text-zinc-200 prose-strong:text-white">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {displayMarkdown}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-zinc-400">
                      <AlertTriangle className="h-7 w-7 mx-auto mb-2 text-amber-400/80" />
                      <p className="text-sm font-semibold text-white">Complaint preview unavailable.</p>
                      <p className="text-xs text-zinc-500 mt-1">Click "Edit Details" or "Draft New Complaint" to generate a clean copy.</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center py-12">
                <FileText className="h-10 w-10 text-zinc-600" />
                <div>
                  <p className="text-lg font-bold text-white">No Complaint Selected</p>
                  <p className="text-xs text-zinc-400 mt-1 max-w-xs mx-auto">
                    Select a saved complaint on the left or click "Draft New Complaint" to answer a few questions and create a ready-to-submit PDF.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
        </TabsContent>
      </Tabs>

      {/* Hidden PDF Template (Authentic 1-Page A4 Formal Police Complaint — Zero Branding) */}
      {selectedReport && (
        <div className="absolute top-[-9999px] left-[-9999px] pointer-events-none">
          <div
            ref={pdfTemplateRef}
            className="w-[794px] h-[1122px] max-h-[1122px] bg-white text-black flex flex-col justify-between overflow-hidden"
            style={{
              width: '794px',
              height: '1122px',
              maxHeight: '1122px',
              boxSizing: 'border-box',
              padding: '44px 52px',
              fontFamily: "Georgia, 'Times New Roman', Times, serif",
            }}
          >
            <div className="space-y-4">
              {/* Top Date Line */}
              <div className="flex justify-between items-baseline text-[12px] border-b border-black pb-2">
                <span className="font-bold uppercase tracking-wide text-[13px]">
                  Cyber Crime Complaint Application (NCCRP / 1930)
                </span>
                <span><strong>Date:</strong> {incidentDate}</span>
              </div>

              {/* Formal Addressing */}
              <div className="text-[12px] leading-snug">
                <p><strong>To,</strong></p>
                <p>The Station House Officer (SHO),</p>
                <p>Cyber Crime Police Station / Local Police Station,</p>
                <p>{complaintPlace || '[City / District, State]'}</p>
                <p className="text-[11px] text-gray-800 mt-0.5">
                  (Copy for filing on National Cyber Crime Reporting Portal – Helpline 1930 / cybercrime.gov.in)
                </p>
              </div>

              {/* Subject & Salutation */}
              <div className="text-[12px] leading-snug">
                <p className="font-bold underline underline-offset-2">
                  Subject: Formal Complaint regarding Cyber Crime / Online Fraud ({incidentCategory})
                </p>
                <p className="mt-2">Respected Sir / Madam,</p>
              </div>

              {/* 1. Complainant Particulars */}
              <div>
                <h3 className="text-[11.5px] font-bold uppercase tracking-wide mb-1.5">
                  1. Particulars of the Complainant
                </h3>
                <table className="w-full border-collapse border border-black text-[11.5px]">
                  <tbody>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 font-bold w-1/4 bg-gray-50">Full Name</td>
                      <td className="border border-black px-2.5 py-1.5 w-1/4">{complainantName}</td>
                      <td className="border border-black px-2.5 py-1.5 font-bold w-1/4 bg-gray-50">Mobile Number</td>
                      <td className="border border-black px-2.5 py-1.5 w-1/4">{complainantMobile || '\u00A0'}</td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 font-bold bg-gray-50">Email ID</td>
                      <td className="border border-black px-2.5 py-1.5 break-all">{complainantEmail || '\u00A0'}</td>
                      <td className="border border-black px-2.5 py-1.5 font-bold bg-gray-50">Address</td>
                      <td className="border border-black px-2.5 py-1.5">{complainantAddress || complaintPlace || '\u00A0'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 2. Statement of Facts */}
              <div>
                <h3 className="text-[11.5px] font-bold uppercase tracking-wide mb-1.5">
                  2. Statement of Facts / Incident Details
                </h3>
                <div className="text-[11.5px] leading-relaxed border border-black p-3 space-y-1.5">
                  <div className="flex justify-between text-[11px] border-b border-gray-300 pb-1">
                    <span><strong>Date of Incident:</strong> {incidentDate}</span>
                    <span><strong>Nature of Offence:</strong> <span className="capitalize">{incidentCategory}</span></span>
                  </div>
                  <p className="text-justify pt-0.5">{incidentSummary}</p>
                </div>
              </div>

              {/* 3. Financial Loss & Transaction Details */}
              <div>
                <h3 className="text-[11.5px] font-bold uppercase tracking-wide mb-1.5">
                  3. Details of Financial Loss &amp; Fraudulent Transaction
                </h3>
                {financial ? (
                  <table className="w-full border-collapse border border-black text-[11.5px]">
                    <tbody>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold w-1/3 bg-gray-50">Amount Defrauded (INR)</td>
                        <td className="border border-black px-2.5 py-1.5 font-bold">{financial.amount || 'Not specified'}</td>
                      </tr>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold bg-gray-50">Suspect UPI ID / VPA</td>
                        <td className="border border-black px-2.5 py-1.5 font-mono text-[11px]">{financial.upi || 'N/A'}</td>
                      </tr>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold bg-gray-50">Beneficiary Bank Account No.</td>
                        <td className="border border-black px-2.5 py-1.5 font-mono text-[11px]">{financial.account || 'N/A'}</td>
                      </tr>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold bg-gray-50">Transaction Reference / UTR No.</td>
                        <td className="border border-black px-2.5 py-1.5 font-mono text-[11px]">{financial.utr || 'N/A'}</td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <p className="text-[11.5px] border border-black px-3 py-2">
                    Not applicable. No direct monetary loss or fraudulent bank transfer is reported in this incident.
                  </p>
                )}
              </div>

              {/* 4. Digital & Documentary Evidence */}
              <div>
                <h3 className="text-[11.5px] font-bold uppercase tracking-wide mb-1.5">
                  4. Digital &amp; Documentary Evidence Enclosed
                </h3>
                <div className="text-[11.5px] border border-black p-3 space-y-1 leading-snug">
                  {suspectUrls.length > 0 && (
                    <p><strong>Suspect URL(s):</strong> <span className="font-mono text-[10.5px] break-all">{suspectUrls.slice(0, 3).join(', ')}</span></p>
                  )}
                  {flaggedFiles.length > 0 && (
                    <p><strong>Suspect File(s):</strong> <span className="font-mono text-[10.5px]">{flaggedFiles.slice(0, 3).join(', ')}</span></p>
                  )}
                  {threat?.malicious_hashes && threat.malicious_hashes.filter(h => h.length === 64).length > 0 && (
                    <p><strong>File SHA-256 Hash:</strong> <span className="font-mono text-[9.5px] break-all">{threat.malicious_hashes.filter(h => h.length === 64).slice(0, 2).join(', ')}</span></p>
                  )}
                  <p>
                    Supporting copies of SMS/WhatsApp messages, call logs, bank statements, and transaction receipts are enclosed herewith and preserved in original form for inspection by the Investigating Officer.
                  </p>
                </div>
              </div>

              {/* 5. Prayer */}
              <div>
                <h3 className="text-[11.5px] font-bold uppercase tracking-wide mb-1.5">
                  5. Prayer
                </h3>
                <ol className="list-decimal list-inside text-[11.5px] leading-relaxed text-justify space-y-1 pl-1">
                  <li>
                    Register an FIR / formal complaint under <strong>Section 318 of the Bharatiya Nyaya Sanhita (BNS), 2023</strong> and <strong>Section 66D of the Information Technology Act, 2000</strong> (and any other applicable provisions) against the unknown accused.
                  </li>
                  <li>
                    Issue preservation notices under <strong>Section 94 of the Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023</strong> to the concerned banks, payment aggregators, telecom operators, and domain registrars to preserve KYC, IPDR, and CDR records.
                  </li>
                  {financial && (
                    <li>
                      Issue urgent directions under <strong>Section 106 of BNSS, 2023</strong> to place a lien / freeze on the beneficiary account(s) and UPI handle listed above to prevent further withdrawal of the defrauded amount.
                    </li>
                  )}
                </ol>
              </div>
            </div>

            {/* Declaration & Complainant Sign-off */}
            <div className="pt-4 mt-auto">
              <p className="text-[11px] italic mb-6">
                <strong>Declaration:</strong> I hereby declare that the information furnished above is true and correct to the best of my knowledge and belief.
              </p>
              <div className="flex justify-end">
                <div className="text-left text-[11.5px] w-64">
                  <p className="mb-10">Yours faithfully,</p>
                  <div className="border-b border-black mb-1.5"></div>
                  <p className="font-bold">Signature of Complainant</p>
                  <p><strong>Name:</strong> {complainantName}</p>
                  <p><strong>Date:</strong> {incidentDate}</p>
                  <p><strong>Place:</strong> {complaintPlace || '______________________'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
