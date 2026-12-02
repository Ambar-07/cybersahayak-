import React, { useState, useEffect } from 'react';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle2, ChevronRight, Trophy, AlertTriangle, ShieldCheck, Loader2, Heart, Camera, Flame, Medal, Star, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useLanguage } from '@/context/LanguageContext';

const BADGE_MAP = {
  rookie_scout: { name: "Rookie Scout", icon: Star, color: "text-blue-500", bg: "bg-blue-500/10" },
  phish_buster: { name: "Phish Buster", icon: ShieldCheck, color: "text-emerald-500", bg: "bg-emerald-500/10" },
  scam_sniper: { name: "Scam Sniper", icon: Trophy, color: "text-purple-500", bg: "bg-purple-500/10" },
  streak_master: { name: "Streak Master", icon: Flame, color: "text-orange-500", bg: "bg-orange-500/10" },
};

const FlagSpot = ({ id, foundFlags, onFlagClick, children, className }) => {
  const isFound = foundFlags.includes(id);
  return (
    <span 
      onClick={(e) => {
        e.stopPropagation();
        onFlagClick(id);
      }}
      className={cn(
        "relative cursor-pointer transition-all duration-300 rounded-sm inline-block px-1 -mx-1",
        isFound ? "border-2 border-red-500 bg-red-500/20" : "hover:bg-red-500/10 hover:border hover:border-red-500/30",
        className
      )}
    >
      {children}
      {isFound && <CheckCircle2 className="h-5 w-5 text-red-500 absolute -top-2 -right-2 bg-background rounded-full z-10 shadow-sm" />}
    </span>
  );
};

// Helper function to replace flag substrings case-insensitively without breaking on special regex chars
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderWithFlags(text, flags, foundFlags, onFlagClick, defaultClassName = "") {
  if (!text) return null;
  const sortedFlags = [...flags].sort((a, b) => b.text.length - a.text.length);
  
  let chunks = [text];
  sortedFlags.forEach(flag => {
    if (!flag.text) return;
    const regex = new RegExp(`(${escapeRegExp(flag.text)})`, 'gi');
    const newChunks = [];
    chunks.forEach(chunk => {
      if (typeof chunk === 'string') {
        const parts = chunk.split(regex);
        parts.forEach((part, i) => {
          if (!part) return;
          if (i % 2 === 1) {
            newChunks.push(
              <FlagSpot key={`${flag.id}-${i}`} id={flag.id} foundFlags={foundFlags} onFlagClick={onFlagClick} className={defaultClassName}>
                {part}
              </FlagSpot>
            );
          } else {
            newChunks.push(part);
          }
        });
      } else {
        newChunks.push(chunk);
      }
    });
    chunks = newChunks;
  });
  
  return chunks.map((chunk, i) => {
    if (typeof chunk === 'string') {
      const lines = chunk.split('\n');
      return lines.map((line, j) => (
        <React.Fragment key={`${i}-${j}`}>
          {line}
          {j < lines.length - 1 && <br />}
        </React.Fragment>
      ));
    }
    return chunk;
  });
}

const BLITZ_CARDS = [
  { sender: "+91 98201 44719", channel: "SMS", body: "Your electricity will be cut tonight at 9:30 PM. Call officer 9820144719 immediately.", isScam: true, reason: "Utilities never threaten same-night disconnection from a personal 10-digit mobile number." },
  { sender: "VM-HDFCBK", channel: "SMS", body: "Rs 450.00 debited from a/c **4821 on 24-11-26 via UPI. Avl Bal: Rs 12,340.50. Not you? Call 18002586161.", isScam: false, reason: "Genuine bank transaction alert: official 6-character sender ID, masked account, no clickable phishing link." },
  { sender: "SBI-KYC-Support", channel: "WhatsApp", body: "Dear customer, enter your UPI PIN on http://sbi-kyc-fast.xyz to receive Rs 5,000 cashback.", isScam: true, reason: "You NEVER enter a UPI PIN to receive money, and .xyz is not an official SBI domain." },
  { sender: "AD-IRCTCi", channel: "SMS", body: "PNR: 4521890312, Train 12002 NDLS-BPL, 26-Nov, Coach C4 Seat 32 Confirmed. Have a safe journey.", isScam: false, reason: "Standard informational IRCTC PNR confirmation with no payment request or external link." },
  { sender: "CBI Cyber Cell", channel: "WhatsApp", body: "You are under Digital Arrest for an illegal parcel. Stay on video call and transfer Rs 50,000 for verification.", isScam: true, reason: "There is no 'Digital Arrest' under Indian law, and police never ask for verification money." },
  { sender: "VK-UIDAI", channel: "SMS", body: "Your Aadhaar was authenticated at Bank KYC on 24-11-2026 at 11:04 IST. If not done by you, lock biometrics on mAadhaar app.", isScam: false, reason: "Legitimate UIDAI notification pointing you to the official mAadhaar app with no suspicious link." },
  { sender: "+44 7700 900077", channel: "SMS", body: "India Post: Parcel stuck at customs. Pay Rs 25 redelivery fee at http://indiapost-fee.click", isScam: true, reason: "Foreign +44 number impersonating India Post with a fake .click payment link." },
  { sender: "HR Priya (Telegram)", channel: "WhatsApp", body: "Earn Rs 8,000/day liking YouTube videos! Deposit Rs 1,000 refundable fee to unlock VIP tasks.", isScam: true, reason: "Prepaid task scam: real employers never charge a deposit to unlock earnings." }
];

export default function ScamGame() {
  const [level, setLevel] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [foundFlags, setFoundFlags] = useState([]);
  const [score, setScore] = useState(0);
  const [showExplanation, setShowExplanation] = useState(null);
  const [roundNumber, setRoundNumber] = useState(1);
  const [error, setError] = useState(null);
  
  // Gamification state
  const [hearts, setHearts] = useState(3);
  const [isShaking, setIsShaking] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const { language, t } = useLanguage();

  const [profile, setProfile] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [newUnlockedBadges, setNewUnlockedBadges] = useState([]);

  // Speed Blitz (Scam or Legit) state
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzHearts, setBlitzHearts] = useState(3);
  const [blitzFeedback, setBlitzFeedback] = useState(null);
  const [blitzDone, setBlitzDone] = useState(false);

  const handleBlitzAnswer = (guessedScam) => {
    if (blitzFeedback || blitzDone) return;
    const card = BLITZ_CARDS[blitzIdx];
    const correct = guessedScam === card.isScam;
    const nextScore = correct ? blitzScore + 100 : blitzScore;
    const nextHearts = correct ? blitzHearts : blitzHearts - 1;
    setBlitzScore(nextScore);
    setBlitzHearts(nextHearts);
    setBlitzFeedback({ correct, reason: card.reason });
    if (nextHearts <= 0) {
      setBlitzDone(true);
      submitScore(nextScore, blitzIdx + 1);
    }
  };

  const nextBlitzCard = () => {
    setBlitzFeedback(null);
    if (blitzIdx + 1 >= BLITZ_CARDS.length) {
      setBlitzDone(true);
      submitScore(blitzScore, BLITZ_CARDS.length);
    } else {
      setBlitzIdx(i => i + 1);
    }
  };

  const resetBlitz = () => {
    setBlitzIdx(0);
    setBlitzScore(0);
    setBlitzHearts(3);
    setBlitzFeedback(null);
    setBlitzDone(false);
  };

  useEffect(() => {
    fetchProfile();
    fetchLeaderboard();
  }, []);

  useEffect(() => {
    if (!gameOver) fetchNextLevel();
  }, [language]);

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/game/profile', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchLeaderboard = async () => {
    try {
      const res = await fetch('/api/game/leaderboard');
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const submitScore = async (finalScore, finalRound) => {
    try {
      const token = localStorage.getItem('token');
      const prevBadges = profile?.badges || [];
      const res = await fetch('/api/game/score', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ score: finalScore, round_number: finalRound })
      });
      if (res.ok) {
        const data = await res.json();
        const updatedBadges = data.badges || [];
        const newBadges = updatedBadges.filter(b => !prevBadges.includes(b));
        if (newBadges.length > 0) {
          setNewUnlockedBadges(newBadges);
        }
        fetchProfile();
        fetchLeaderboard();
      }
    } catch (e) {
      console.error("Failed to submit score", e);
    }
  };

  const fetchNextLevel = async (overrideRound = null) => {
    setIsLoading(true);
    setError(null);
    setFoundFlags([]);
    setShowExplanation(null);
    try {
      const targetRound = typeof overrideRound === 'number' ? overrideRound : roundNumber;
      const difficulty = Math.min(targetRound, 10);
      const response = await fetch(`/api/game/scenario?difficulty=${difficulty}&language=${language}`);
      if (!response.ok) throw new Error("Failed to fetch scenario");
      const data = await response.json();
      setLevel(data);
      setRoundNumber(targetRound + 1);
    } catch (err) {
      console.error(err);
      setError("Failed to load scenario. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFlagClick = (flagId) => {
    if (!foundFlags.includes(flagId)) {
      setFoundFlags([...foundFlags, flagId]);
      setScore(score + 100);
      const flagObj = level.flags.find(f => f.id === flagId);
      setShowExplanation(flagObj);
    }
  };

  const handleMissClick = () => {
    if (foundFlags.length === level?.flags?.length) return; // Ignore if level already cleared
    
    // Trigger shake animation
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 500);

    // Deduct heart
    if (hearts > 1) {
      setHearts(h => h - 1);
      setShowExplanation({ text: "Miss!", reason: "That part looks okay. Look closer for red flags! (-1 Heart)" });
    } else {
      setHearts(0);
      setGameOver(true);
      submitScore(score, roundNumber - 1);
    }
  };

  const resetGame = () => {
    setHearts(3);
    setScore(0);
    setRoundNumber(1);
    setGameOver(false);
    setNewUnlockedBadges([]);
    fetchNextLevel(1);
  };

  const renderMockup = () => {
    if (!level) return null;
    
    if (level.type === 'sms') {
      return (
        <div onClick={handleMissClick} className="bg-black/60 border border-white/10 p-4 rounded-3xl w-full max-w-sm mx-auto shadow-2xl relative overflow-hidden text-left min-h-[400px] cursor-crosshair backdrop-blur-xl">
          <div className="absolute top-0 left-0 right-0 h-14 bg-[#0c0d10] border-b border-white/10 flex flex-col items-center justify-center z-10 pointer-events-none">
            <div className="text-xs text-muted-foreground font-semibold">Message</div>
            <div className="text-sm font-bold mt-0.5 pointer-events-auto">
              {renderWithFlags(level.content.sender, level.flags, foundFlags, handleFlagClick)}
            </div>
          </div>
          <div className="mt-16 bg-blue-500/10 border border-blue-500/20 p-3 rounded-2xl rounded-tl-sm inline-block max-w-[90%]">
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
              {renderWithFlags(level.content.body, level.flags, foundFlags, handleFlagClick)}
            </p>
          </div>
        </div>
      );
    }
    
    if (level.type === 'email') {
      return (
        <div onClick={handleMissClick} className="bg-black/60 border border-white/10 rounded-2xl w-full max-w-lg mx-auto shadow-2xl overflow-hidden text-left min-h-[400px] cursor-crosshair backdrop-blur-xl">
          <div className="border-b border-white/10 p-4 bg-white/[0.02]">
            <p className="text-xs text-muted-foreground">From: {renderWithFlags(level.content.sender, level.flags, foundFlags, handleFlagClick)}</p>
            <p className="text-xs text-muted-foreground mt-1">To: you@email.com</p>
            <p className="font-bold text-sm mt-2">Subject: {renderWithFlags(level.content.subject, level.flags, foundFlags, handleFlagClick)}</p>
          </div>
          <div className="p-6">
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
              {renderWithFlags(level.content.body, level.flags, foundFlags, handleFlagClick)}
            </p>
          </div>
        </div>
      );
    }
    
    if (level.type === 'whatsapp') {
      return (
        <div onClick={handleMissClick} className="bg-emerald-950/20 border border-emerald-900/30 p-4 rounded-3xl w-full max-w-sm mx-auto shadow-2xl relative overflow-hidden min-h-[400px] cursor-crosshair backdrop-blur-xl">
          <div className="mt-12 bg-[#0c0d10] border border-white/10 p-3 rounded-2xl rounded-tl-sm text-left shadow-sm inline-block max-w-[95%]">
            <p className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1 mb-1 italic">
              <ChevronRight className="h-3 w-3 inline" /> Forwarded many times
            </p>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap mt-2">
              {renderWithFlags(level.content.body, level.flags, foundFlags, handleFlagClick)}
            </p>
          </div>
        </div>
      );
    }

    if (level.type === 'instagram') {
      return (
        <div onClick={handleMissClick} className="bg-[#0c0d10] border border-white/10 p-4 rounded-3xl w-full max-w-sm mx-auto shadow-2xl relative overflow-hidden text-left min-h-[400px] cursor-crosshair backdrop-blur-xl">
          <div className="absolute top-0 left-0 right-0 h-14 bg-black/80 border-b border-white/10 flex items-center px-4 z-10 pointer-events-none">
            <Camera className="h-5 w-5 text-white mr-2" />
            <div className="text-sm font-bold text-white pointer-events-auto">
              {renderWithFlags(level.content.sender, level.flags, foundFlags, handleFlagClick)}
            </div>
          </div>
          <div className="mt-16 bg-white/5 border border-white/5 p-3 rounded-2xl rounded-tl-sm inline-block max-w-[90%]">
            <p className="text-sm text-white leading-relaxed whitespace-pre-wrap">
              {renderWithFlags(level.content.body, level.flags, foundFlags, handleFlagClick)}
            </p>
          </div>
        </div>
      );
    }

    if (level.type === 'popup') {
      return (
        <div onClick={handleMissClick} className="bg-[#0c0d10] border border-white/10 rounded-2xl w-full max-w-lg mx-auto shadow-2xl relative overflow-hidden text-left min-h-[300px] cursor-crosshair flex flex-col items-center justify-center p-8 backdrop-blur-xl">
          <div className="absolute top-0 left-0 right-0 bg-red-600 px-4 py-2 flex items-center justify-between">
            <span className="text-white font-bold text-sm tracking-widest uppercase">System Warning</span>
            <div className="flex gap-2">
              <div className="h-3 w-3 rounded-full bg-yellow-400"></div>
              <div className="h-3 w-3 rounded-full bg-green-400"></div>
              <div className="h-3 w-3 rounded-full bg-red-400"></div>
            </div>
          </div>
          <AlertTriangle className="h-16 w-16 text-red-500 mb-4 mt-6 animate-pulse" />
          <h2 className="text-xl font-black text-foreground text-center mb-2">
            {renderWithFlags(level.content.sender, level.flags, foundFlags, handleFlagClick)}
          </h2>
          <p className="text-center text-muted-foreground font-medium mb-6">
            {renderWithFlags(level.content.body, level.flags, foundFlags, handleFlagClick)}
          </p>
          <Button variant="destructive" className="animate-bounce" onClick={(e) => { e.stopPropagation(); handleMissClick(); }}>
            Fix Now
          </Button>
        </div>
      );
    }

    return null;
  };

  return (
    <PageWrapper>
      <PageHeader 
        title={t('game_title')} 
        description={t('game_desc')} 
      />

      <Tabs defaultValue="play" className="w-full">
        <TabsList className="mb-6 bg-black/40 border border-white/5 backdrop-blur-md">
          <TabsTrigger value="play" className="data-[state=active]:bg-emerald-500/20 data-[state=active]:text-emerald-400">{t('tab_spot_flags')}</TabsTrigger>
          <TabsTrigger value="blitz" className="data-[state=active]:bg-emerald-500/20 data-[state=active]:text-emerald-400">{t('tab_speed_blitz')}</TabsTrigger>
          <TabsTrigger value="leaderboard" className="data-[state=active]:bg-emerald-500/20 data-[state=active]:text-emerald-400">{t('tab_leaderboard')}</TabsTrigger>
        </TabsList>
        
        <TabsContent value="play" className="space-y-6">
          {gameOver ? (
            <Card className="max-w-2xl mx-auto mt-10 border-red-500/30 bg-red-500/5 backdrop-blur-xl">
              <CardContent className="pt-10 pb-10 text-center space-y-6">
                <AlertTriangle className="h-20 w-20 text-red-400 mx-auto" />
                <h2 className="text-3xl font-bold text-foreground">{t('you_got_scammed')}</h2>
                <p className="text-muted-foreground text-lg">
                  You survived <span className="font-bold text-red-400">{roundNumber > 1 ? roundNumber - 2 : 0} rounds</span> and scored <span className="font-bold text-red-400">{score} points</span>.
                </p>
                
                {newUnlockedBadges.length > 0 && (
                  <div className="bg-black/40 p-4 rounded-xl border border-white/5 animate-in zoom-in-95">
                    <h3 className="font-bold text-emerald-500 mb-3 flex items-center justify-center gap-2">
                      <Trophy className="h-5 w-5" /> New Badges Unlocked!
                    </h3>
                    <div className="flex flex-wrap justify-center gap-3">
                      {newUnlockedBadges.map(b => {
                        const BadgeIcon = BADGE_MAP[b]?.icon || Star;
                        return (
                          <div key={b} className={cn("px-3 py-1.5 rounded-lg flex items-center gap-2 border", BADGE_MAP[b]?.bg, BADGE_MAP[b]?.color, "border-current/20")}>
                            <BadgeIcon className="h-4 w-4" />
                            <span className="text-sm font-bold">{BADGE_MAP[b]?.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                
                <Button variant="destructive" onClick={resetGame}>
                  {t('restart')}
                </Button>
              </CardContent>
            </Card>
          ) : error ? (
            <Alert variant="destructive" className="max-w-xl mx-auto mb-6">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
              <Button variant="outline" className="mt-4 text-black" onClick={fetchNextLevel}>Try Again</Button>
            </Alert>
          ) : isLoading && !level ? (
            <div className="flex flex-col items-center justify-center mt-20 space-y-4">
              <Loader2 className="h-10 w-10 text-emerald-400 animate-spin" />
              <p className="text-muted-foreground">{t('loading_scenario')}</p>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
              {/* Left Side: Game UI */}
              <div className="flex-1 space-y-6">
                <div className="flex justify-between items-center bg-black/40 p-4 rounded-xl border border-white/5 backdrop-blur-xl">
                  <div>
                    <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                      {t('round')} {roundNumber > 1 ? roundNumber - 1 : 1} <span className="text-xs text-muted-foreground ml-2">(Diff: {Math.min(roundNumber > 1 ? roundNumber - 1 : 1, 10)}/10)</span>
                    </p>
                    <h2 className="text-xl font-bold">{level ? level.title : "Loading..."}</h2>
                  </div>
                  <div className="text-right flex flex-col items-end gap-2">
                    <div className="flex gap-1">
                      {[1, 2, 3].map(i => (
                        <Heart key={i} className={cn("h-6 w-6 transition-all duration-300", i <= hearts ? "fill-red-500 text-red-500" : "fill-none text-muted")} />
                      ))}
                    </div>
                    <div className="flex items-baseline gap-2">
                      <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{t('score')}</p>
                      <p className="text-2xl font-bold text-emerald-400">{score}</p>
                    </div>
                  </div>
                </div>

                <p className="text-lg text-foreground mb-4">{level ? level.description : ""}</p>
                
                <div className={cn("relative text-center transition-all duration-100", isShaking && "-translate-x-2 translate-y-1")}>
                  {isLoading && (
                    <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center rounded-xl border border-white/10 min-h-[400px]">
                      <Loader2 className="h-10 w-10 text-emerald-400 animate-spin mb-4" />
                      <p className="font-bold text-lg">The AI is crafting a harder scam...</p>
                      <p className="text-muted-foreground text-sm mt-1">Increasing subtlety algorithms</p>
                    </div>
                  )}
                  {/* The Mockup */}
                  {renderMockup()}
                </div>
              </div>

              {/* Right Side: Educational Feedback */}
              <div className="w-full lg:w-80 space-y-6">
                {level && (
                  <Card className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl">
                    <CardContent className="pt-6 space-y-4">
                      <h3 className="font-bold flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-emerald-400" /> {t('progress')}
                      </h3>
                      <Progress value={(foundFlags.length / level.flags.length) * 100} className="h-2" />
                      <p className="text-sm text-muted-foreground">Found {foundFlags.length} of {level.flags.length} red flags.</p>
                    </CardContent>
                  </Card>
                )}

                {showExplanation && (
                  <Alert className={cn(
                    "animate-in slide-in-from-right-4 border",
                    showExplanation.text === "Miss!" ? "border-red-500/30 bg-red-500/10" : "border-amber-500/30 bg-amber-500/10"
                  )}>
                    <AlertTriangle className={cn("h-4 w-4", showExplanation.text === "Miss!" ? "text-red-500" : "text-amber-500")} />
                    <AlertTitle className={cn("font-bold", showExplanation.text === "Miss!" ? "text-red-500" : "text-amber-500")}>
                      {showExplanation.text === "Miss!" ? "Careful!" : "Good Catch!"}
                    </AlertTitle>
                    <AlertDescription className="text-sm text-foreground mt-2 leading-relaxed">
                      {showExplanation.text !== "Miss!" && (
                        <span className="font-semibold block mb-1">"{showExplanation.text}"</span>
                      )}
                      {showExplanation.reason}
                    </AlertDescription>
                  </Alert>
                )}

                {level && foundFlags.length === level.flags.length && (
                  <Card className="border-emerald-500/30 bg-emerald-500/10 animate-in zoom-in-95">
                    <CardContent className="pt-6 space-y-4 text-center">
                      <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
                      <h3 className="font-bold text-lg text-emerald-500">{t('scam_busted')}</h3>
                      <Button variant="indigo" className="w-full mt-2" onClick={fetchNextLevel} disabled={isLoading}>
                        {isLoading ? t('generating') : t('next_round')} <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          )}
        </TabsContent>
        
        <TabsContent value="blitz" className="space-y-6">
          <div className="max-w-xl mx-auto space-y-6">
            <div className="flex justify-between items-center bg-black/40 p-4 rounded-xl border border-white/5 backdrop-blur-xl">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Card {Math.min(blitzIdx + 1, BLITZ_CARDS.length)} / {BLITZ_CARDS.length}</p>
                <h2 className="text-lg font-bold">{t('blitz_title')}</h2>
              </div>
              <div className="text-right flex flex-col items-end gap-1">
                <div className="flex gap-1">
                  {[1, 2, 3].map(i => (
                    <Heart key={i} className={cn("h-5 w-5", i <= blitzHearts ? "fill-red-500 text-red-500" : "fill-none text-muted")} />
                  ))}
                </div>
                <p className="text-xl font-bold text-emerald-400">{blitzScore} pts</p>
              </div>
            </div>

            {blitzDone ? (
              <Card className="border-emerald-500/30 bg-emerald-500/5 text-center">
                <CardContent className="pt-8 pb-8 space-y-4">
                  <Trophy className="h-14 w-14 text-emerald-400 mx-auto" />
                  <h3 className="text-2xl font-bold">{blitzHearts > 0 ? "Blitz Complete!" : "Out of Hearts!"}</h3>
                  <p className="text-muted-foreground">Final Score: <span className="font-bold text-emerald-400">{blitzScore} points</span></p>
                  <Button variant="indigo" onClick={resetBlitz}>{t('play_blitz_again')}</Button>
                </CardContent>
              </Card>
            ) : (
              <Card className="border border-white/10 bg-black/60 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardHeader className="border-b border-white/10 bg-white/[0.02] pb-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">{BLITZ_CARDS[blitzIdx].channel}</span>
                    <span className="text-xs font-mono text-muted-foreground">{BLITZ_CARDS[blitzIdx].sender}</span>
                  </div>
                </CardHeader>
                <CardContent className="pt-6 space-y-6">
                  <p className="text-base text-foreground leading-relaxed">{BLITZ_CARDS[blitzIdx].body}</p>

                  {!blitzFeedback ? (
                    <div className="grid grid-cols-2 gap-4">
                      <Button variant="outline" className="h-12 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 font-bold" onClick={() => handleBlitzAnswer(false)}>
                        <ShieldCheck className="h-5 w-5 mr-2" /> {t('btn_legit')}
                      </Button>
                      <Button variant="destructive" className="h-12 font-bold" onClick={() => handleBlitzAnswer(true)}>
                        <AlertTriangle className="h-5 w-5 mr-2" /> {t('btn_scam')}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <Alert className={cn("border", blitzFeedback.correct ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-500/40 bg-red-500/10")}>
                        <AlertTitle className={cn("font-bold", blitzFeedback.correct ? "text-emerald-400" : "text-red-400")}>
                          {blitzFeedback.correct ? "Correct! (+100 pts)" : "Wrong! (-1 Heart)"}
                        </AlertTitle>
                        <AlertDescription className="text-sm text-foreground mt-1">{blitzFeedback.reason}</AlertDescription>
                      </Alert>
                      <Button variant="indigo" className="w-full" onClick={nextBlitzCard}>
                        {t('next_card')} <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="leaderboard">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* My Profile */}
            <div className="lg:col-span-1 space-y-6">
              <Card className="border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl shadow-xl">
                <CardHeader>
                  <CardTitle className="text-emerald-400 flex items-center gap-2">
                    <User className="h-5 w-5" /> {t('my_stats')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-black/30 border border-white/5 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">{t('total_score')}</p>
                      <p className="text-2xl font-black text-foreground">{profile?.total_score || 0}</p>
                    </div>
                    <div className="bg-black/30 border border-white/5 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">{t('max_round')}</p>
                      <p className="text-2xl font-black text-foreground">{profile?.highest_round || 1}</p>
                    </div>
                    <div className="bg-black/30 border border-white/5 p-4 rounded-xl text-center col-span-2 flex items-center justify-between px-6 shadow-sm">
                      <div className="text-left">
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1 flex items-center gap-1"><Flame className="h-3 w-3 text-orange-500"/> {t('current_streak')}</p>
                        <p className="text-xl font-black text-foreground">{profile?.current_streak || 0}</p>
                      </div>
                      <Flame className={cn("h-8 w-8", (profile?.current_streak || 0) > 0 ? "text-orange-500" : "text-muted")} />
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><Medal className="h-4 w-4"/> {t('my_badges')}</h3>
                    {(!profile?.badges || profile.badges.length === 0) ? (
                      <p className="text-sm text-muted-foreground italic">Play games to unlock badges!</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {profile.badges.map(b => {
                          const BadgeIcon = BADGE_MAP[b]?.icon || Star;
                          return (
                            <div key={b} className={cn("px-2.5 py-1.5 rounded-md flex items-center gap-1.5 border text-xs font-bold", BADGE_MAP[b]?.bg, BADGE_MAP[b]?.color, "border-current/20")}>
                              <BadgeIcon className="h-3.5 w-3.5" />
                              {BADGE_MAP[b]?.name}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Global Leaderboard */}
            <div className="lg:col-span-2">
              <Card className="shadow-xl border border-white/5 bg-black/40 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardHeader className="bg-white/[0.02] border-b border-white/5 pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Trophy className="h-5 w-5 text-yellow-500" /> {t('global_leaderboard')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {leaderboard.length === 0 ? (
                    <p className="text-center text-muted-foreground py-10">No scores yet. Be the first to rank up!</p>
                  ) : (
                    <div className="divide-y divide-white/5">
                      <div className="grid grid-cols-12 gap-2 sm:gap-4 px-3 sm:px-6 py-3 text-[10px] font-bold text-muted-foreground uppercase tracking-wider bg-white/[0.01]">
                        <div className="col-span-2 sm:col-span-1">Rank</div>
                        <div className="col-span-5">Player</div>
                        <div className="col-span-2 sm:col-span-3 text-right">High Round</div>
                        <div className="col-span-3 text-right">Score</div>
                      </div>
                      {leaderboard.map((entry, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 sm:gap-4 px-3 sm:px-6 py-3.5 sm:py-4 items-center hover:bg-white/[0.02] transition-colors">
                          <div className="col-span-2 sm:col-span-1 font-black text-muted-foreground flex items-center">
                            {idx === 0 ? <span className="text-yellow-500 text-lg sm:text-xl font-black">#1</span> :
                             idx === 1 ? <span className="text-slate-400 text-base sm:text-lg font-black">#2</span> :
                             idx === 2 ? <span className="text-amber-700 text-base sm:text-lg font-black">#3</span> : 
                             `#${idx + 1}`}
                          </div>
                          <div className="col-span-5 flex items-center gap-2 sm:gap-3 min-w-0">
                            <span className="font-bold text-foreground truncate text-xs sm:text-sm">{entry.username}</span>
                            <div className="hidden sm:flex gap-1.5">
                              {entry.badges.slice(0, 3).map(b => {
                                const Icon = BADGE_MAP[b]?.icon || Star;
                                return <Icon key={b} className={cn("h-4 w-4", BADGE_MAP[b]?.color)} />;
                              })}
                            </div>
                          </div>
                          <div className="col-span-2 sm:col-span-3 text-right font-medium text-muted-foreground text-xs sm:text-sm">{entry.highest_round}</div>
                          <div className="col-span-3 text-right font-black text-emerald-400 text-sm sm:text-lg">{entry.total_score.toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </PageWrapper>
  );
}
