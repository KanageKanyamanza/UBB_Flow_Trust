import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck, FileCheck, AlertCircle, RefreshCw, CheckCircle2, XCircle, Clock, User, FileText, Camera, MapPin, UploadCloud, ArrowRight, ShieldAlert, TrendingUp, TrendingDown, Download } from 'lucide-react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/presentation/components/ui/card'
import { Button } from '@/presentation/components/ui/button'
import { useGetTrustScoreQuery, useRefreshTrustScoreMutation } from '@/infrastructure/api/trustApi'
import { useGetDocumentsQuery, useUploadDocumentMutation } from '@/infrastructure/api/documentApi'
import { useGetComplianceQuery, useStartComplianceMutation, useGetGapQuery } from '@/infrastructure/api/complianceApi'
import { cn } from '@/shared/utils/utils'
import { useAuth } from '@/application/context/AuthContext'
import { BASE_URL } from '@/infrastructure/api/apiSlice'
import { Seo } from '@/presentation/components/seo/Seo'

export default function CompliancePage() {
  const { t } = useTranslation()

  const STEPS = [
    { id: "personal", title: t('compliance.journey.steps.personal.title'), icon: User, description: t('compliance.journey.steps.personal.desc') },
    { id: "document", title: t('compliance.journey.steps.document.title'), icon: FileText, description: t('compliance.journey.steps.document.desc') },
    { id: "selfie", title: t('compliance.journey.steps.selfie.title'), icon: Camera, description: t('compliance.journey.steps.selfie.desc') },
    { id: "address", title: t('compliance.journey.steps.address.title'), icon: MapPin, description: t('compliance.journey.steps.address.desc') },
  ]
  const { user } = useAuth()
  const isNotOwner = user?.role !== 'OWNER'
  const { data: trustData, isLoading: trustLoading } = useGetTrustScoreQuery(undefined, { skip: isNotOwner })
  const { isLoading: docsLoading } = useGetDocumentsQuery(undefined, { skip: isNotOwner })
  const { data: complianceData, isLoading: complianceLoading } = useGetComplianceQuery(undefined, { skip: isNotOwner })
  const { data: gapData } = useGetGapQuery({ market: complianceData?.market ?? 'LOCAL' }, { skip: isNotOwner })
  const [refreshScore, { isLoading: isRefreshing }] = useRefreshTrustScoreMutation()
  const [uploadDocument, { isLoading: isUploading }] = useUploadDocumentMutation()
  const [startCompliance, { isLoading: isStarting }] = useStartComplianceMutation()
  const [refreshQueued, setRefreshQueued] = React.useState(false)

  const [isDownloading, setIsDownloading] = React.useState(false)
  const [isJourneyActive, setIsJourneyActive] = useState(false)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [journeyCompleted, setJourneyCompleted] = useState(false)

  // Form states for the journey
  const [personalInfo, setPersonalInfo] = useState({ profession: "", sourceOfFunds: "" })
  const [documentFile, setDocumentFile] = useState<File | null>(null)
  const [selfieFile, setSelfieFile] = useState<File | null>(null)
  const [addressFile, setAddressFile] = useState<File | null>(null)

  const handleDownloadBankPack = async () => {
    setIsDownloading(true)
    try {
      let token = localStorage.getItem('accessToken') || localStorage.getItem('partnerToken')
      if (token && token.startsWith('"') && token.endsWith('"')) {
        token = token.slice(1, -1)
      }
      
      const response = await fetch(`${BASE_URL}/export/bank-pack`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error || t('compliance.errors.downloadFailed'))
      }
      
      const blob = await response.blob()
      const contentDisposition = response.headers.get('Content-Disposition')
      let filename = 'Dossier_Bancaire.zip'
      if (contentDisposition) {
        const matches = /filename="?([^"]+)"?/g.exec(contentDisposition)
        if (matches && matches[1]) {
          filename = decodeURIComponent(matches[1])
        }
      }
      
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', filename)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err: any) {
      alert(err.message || t('compliance.errors.generationFailed'))
    } finally {
      setIsDownloading(false)
    }
  }

  const handleRefreshScore = async () => {
    try {
      await refreshScore().unwrap()
      setRefreshQueued(true)
      setTimeout(() => setRefreshQueued(false), 4000)
    } catch {
      // handled by RTK Query
    }
  }


  // Only owners can access this page
  if (user?.role !== 'OWNER') {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] md:h-screen text-center px-4 space-y-6 animate-fade-in">
        <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-full">
          <ShieldAlert className="w-16 h-16 text-yellow-500" />
        </div>
        <div className="space-y-2">
          <h2 className="text-3xl font-black uppercase tracking-tight text-white">{t('compliance.accessRestricted')}</h2>
          <p className="text-muted-foreground max-w-md mx-auto">{t('compliance.accessRestrictedDesc')}</p>
        </div>
      </div>
    )
  }

  if (trustLoading || docsLoading || complianceLoading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] md:h-screen w-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-trust"></div>
      </div>
    )
  }

  const score = trustData?.score || 0
  const reasons = trustData?.reasonCodes || []

  // SVG parameters for animated circular Trust Score badge
  const radius = 60
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (score / 100) * circumference

  const getScoreStrokeColor = (s: number) => {
    if (s >= 80) return 'stroke-trust'
    if (s >= 50) return 'stroke-yellow-500'
    return 'stroke-destructive'
  }

  // Dynamic calculations for score factors of impact (Hausse / Baisse)
  const positiveFactors = []
  const negativeFactors = []

  if (!reasons.includes('PROFIL_MANQUANT') && !reasons.includes('PROFIL_INCOMPLET')) {
    positiveFactors.push({ text: t('compliance.factors.profileComplete'), pts: '+20 pts' })
  } else {
    negativeFactors.push({ text: t('compliance.factors.profileIncomplete'), pts: '-20 pts' })
  }

  if (!reasons.includes('OFFICIERS_MANQUANTS')) {
    positiveFactors.push({ text: t('compliance.factors.officersOk'), pts: '+20' })
  } else {
    negativeFactors.push({ text: t('compliance.factors.officersMissing'), pts: '-20' })
  }

  if (!reasons.includes('DOCUMENTS_MANQUANTS')) {
    positiveFactors.push({ text: t('compliance.factors.docsOk'), pts: '+40' })
  } else {
    negativeFactors.push({ text: t('compliance.factors.docsMissing'), pts: '-40' })
  }

  if (!reasons.includes('ACTIVITE_FAIBLE') && !reasons.includes('AUCUNE_ACTIVITE')) {
    positiveFactors.push({ text: t('compliance.factors.activityOk'), pts: '+20' })
  } else {
    if (reasons.includes('ACTIVITE_FAIBLE')) {
      negativeFactors.push({ text: t('compliance.factors.activityLow'), pts: '-10' })
    } else {
      negativeFactors.push({ text: t('compliance.factors.activityNone'), pts: '-20' })
    }
  }

  const getScoreColor = (s: number) => {
    if (s >= 80) return 'text-trust'
    if (s >= 50) return 'text-yellow-500'
    return 'text-destructive'
  }

  const STATUS_LABELS: Record<string, string> = {
    MISSING: t('compliance.status.MISSING'),
    IN_REVIEW: t('compliance.status.IN_REVIEW'),
    PASS: t('compliance.status.PASS'),
    FAIL: t('compliance.status.FAIL'),
    NOT_APPLICABLE: t('compliance.status.NOT_APPLICABLE')
  }

  const requirementToTypeMap: { [key: string]: string } = {
    "Statuts de l'entreprise": "STATUTS",
    "Registre du Commerce (RCCM)": "RCCM",
    "Numéro d'Identifiant Unique (NUI)": "NUI",
    "Attestation de non-redevance fiscale": "ATTESTATION_FISCALE",
    "États financiers (Dernier exercice)": "ETATS_FINANCIERS",
    "Extrait K-bis (ou équivalent)": "KBIS",
    "Numéro de TVA intracommunautaire": "TVA",
    "Document d'évaluation des risques (DUERP)": "DUERP",
    "Politique de protection des données (RGPD)": "RGPD",
    "États financiers certifiés": "ETATS_FINANCIERS_CERTIFIES"
  }

  const handleUpload = async (type: string, file: File | undefined) => {
    if (!file) return
    
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', type)
    formData.append('name', type)

    try {
      await uploadDocument(formData).unwrap()
      alert(t('compliance.errors.uploadSuccess'))
    } catch (err: any) {
      alert(`Erreur: ${err.data?.error || t('compliance.errors.uploadFailed')}`)
    }
  }

  const submitJourney = async () => {
    try {
      // In a real app, upload the files here
      if (documentFile) await handleUpload("ID_DOCUMENT", documentFile)
      if (addressFile) await handleUpload("ADDRESS_PROOF", addressFile)
      // Selfie upload etc.
      
      await startCompliance({ market: complianceData?.market ?? 'LOCAL' }).unwrap()
      setJourneyCompleted(true)
    } catch (err) {
      alert(t('compliance.errors.submitFailed'))
    }
  }

  const handleNextStep = () => {
    if (currentStepIndex < STEPS.length - 1) {
      setCurrentStepIndex(prev => prev + 1)
    } else {
      submitJourney()
    }
  }

  const isStepValid = () => {
    const step = STEPS[currentStepIndex];
    if (step.id === "personal") return personalInfo.profession && personalInfo.sourceOfFunds;
    if (step.id === "document") return documentFile !== null;
    if (step.id === "selfie") return selfieFile !== null;
    if (step.id === "address") return addressFile !== null;
    return false;
  }

  const renderJourneyStep = () => {
    const step = STEPS[currentStepIndex]
    switch (step.id) {
      case "personal":
        return (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-lg font-bold">{t('compliance.journey.personal.title')}</h3>
            <div>
              <label className="block text-sm font-semibold mb-1">{t('compliance.journey.personal.profession')}</label>
              <input
                type="text"
                value={personalInfo.profession}
                onChange={(e) => setPersonalInfo({...personalInfo, profession: e.target.value})}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-trust outline-none"
                placeholder={t('compliance.journey.personal.professionPlaceholder')}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">{t('compliance.journey.personal.sourceOfFunds')}</label>
              <select
                value={personalInfo.sourceOfFunds}
                onChange={(e) => setPersonalInfo({...personalInfo, sourceOfFunds: e.target.value})}
                className="w-full bg-background border border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-trust outline-none"
              >
                <option value="">{t('compliance.journey.personal.sourceOfFundsPlaceholder')}</option>
                <option value="salary">{t('compliance.journey.personal.salary')}</option>
                <option value="business">{t('compliance.journey.personal.business')}</option>
                <option value="savings">{t('compliance.journey.personal.savings')}</option>
                <option value="other">{t('compliance.journey.personal.other')}</option>
              </select>
            </div>
          </div>
        )
      case "document":
        return (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-lg font-bold">{t('compliance.journey.document.title')}</h3>
            <div className="border-2 border-dashed border-trust/30 rounded-2xl p-6 text-center hover:bg-trust/5 transition-colors relative">
              <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => setDocumentFile(e.target.files?.[0] || null)}
                accept="image/*,.pdf"
              />
              <UploadCloud className="w-8 h-8 text-trust mx-auto mb-2" />
              <p className="font-semibold">{documentFile ? documentFile.name : t('compliance.journey.document.upload')}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('compliance.journey.document.hint')}</p>
            </div>
          </div>
        )
      case "selfie":
        return (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-lg font-bold">{t('compliance.journey.selfie.title')}</h3>
            <div className="border-2 border-dashed border-trust/30 rounded-2xl p-6 text-center hover:bg-trust/5 transition-colors relative">
              <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                accept="image/*"
                capture="user"
              />
              <Camera className="w-8 h-8 text-trust mx-auto mb-2" />
              <p className="font-semibold">{selfieFile ? selfieFile.name : t('compliance.journey.selfie.upload')}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('compliance.journey.selfie.hint')}</p>
            </div>
          </div>
        )
      case "address":
        return (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-lg font-bold">{t('compliance.journey.address.title')}</h3>
            <div className="border-2 border-dashed border-trust/30 rounded-2xl p-6 text-center hover:bg-trust/5 transition-colors relative">
              <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => setAddressFile(e.target.files?.[0] || null)}
                accept="image/*,.pdf"
              />
              <UploadCloud className="w-8 h-8 text-trust mx-auto mb-2" />
              <p className="font-semibold">{addressFile ? addressFile.name : t('compliance.journey.address.upload')}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('compliance.journey.address.hint')}</p>
            </div>
          </div>
        )
      default: return null
    }
  }

  return (
    <div className="p-6 space-y-6 animate-fade-in max-w-6xl mx-auto">
      <Seo title={`${t('pages.compliance')} — ${t('brand.name')}`} noindex />
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('compliance.title')}</h1>
          <p className="text-muted-foreground">{t('compliance.subtitle')}</p>
        </div>
        <div className="flex flex-col items-stretch sm:items-end gap-2 w-full md:w-auto">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <Button
              onClick={handleDownloadBankPack}
              disabled={isDownloading}
              variant="trust"
              className="gap-2 shadow-lg shadow-trust/20 w-full sm:w-auto"
            >
              <Download size={16} className={isDownloading ? 'animate-bounce' : ''} />
              {isDownloading ? t('compliance.generating') : t('compliance.generatePack')}
            </Button>
            <Button 
              onClick={handleRefreshScore} 
              disabled={isRefreshing} 
              variant="outline" 
              className="gap-2 border-trust/50 text-trust hover:bg-trust/10 w-full sm:w-auto"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? t('compliance.refreshing') : t('compliance.refreshScore')}
            </Button>
          </div>
          {refreshQueued && (
            <span className="text-[10px] font-black uppercase tracking-widest text-trust animate-fade-in flex items-center justify-center sm:justify-end gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-trust animate-pulse inline-block" />
              {t('compliance.recalculating')}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1 glass border-white/10 flex flex-col items-center p-6 text-center relative overflow-hidden group">
          <div className="absolute inset-0 bg-trust/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          
          {/* Animated Circular Score Badge */}
          <div className="relative w-40 h-40 mb-4 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="80"
                cy="80"
                r={radius}
                className="stroke-white/5"
                strokeWidth="8"
                fill="transparent"
              />
              <motion.circle
                cx="80"
                cy="80"
                r={radius}
                className={cn("transition-all duration-500", getScoreStrokeColor(score))}
                strokeWidth="8"
                fill="transparent"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 1.5, ease: "easeOut" }}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
              <motion.span 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
                className={cn("text-4xl font-black font-mono", getScoreColor(score))}
              >
                {score}
              </motion.span>
              <span className="text-[9px] uppercase font-black tracking-widest text-muted-foreground mt-0.5">SCORE</span>
            </div>
            <div className="absolute bottom-1 right-1 bg-background rounded-full p-1 shadow-xl">
              <ShieldCheck className="w-8 h-8 text-trust" />
            </div>
          </div>

          <div className="space-y-4 w-full">
            <div>
              <h2 className="text-lg font-bold">Trust Score</h2>
              <p className="text-[10px] text-muted-foreground uppercase font-black tracking-wider mt-0.5">
                {t('compliance.factorsImpact')}
              </p>
            </div>

            {/* Impact factors - Positive & Negative */}
            <div className="space-y-2 text-left w-full border-t border-white/5 pt-4">
              {positiveFactors.map((factor, index) => (
                <div key={index} className="flex justify-between items-center bg-green-500/5 border border-green-500/10 px-3 py-1.5 rounded-xl text-xs">
                  <span className="text-green-400/90 font-medium flex items-center gap-1.5">
                    <TrendingUp size={12} className="text-green-400" />
                    {factor.text}
                  </span>
                  <span className="text-green-400 font-bold font-mono text-[10px]">{factor.pts}</span>
                </div>
              ))}

              {negativeFactors.map((factor, index) => (
                <div key={index} className="flex justify-between items-center bg-destructive/5 border border-destructive/10 px-3 py-1.5 rounded-xl text-xs">
                  <span className="text-destructive/90 font-medium flex items-center gap-1.5">
                    <TrendingDown size={12} className="text-destructive" />
                    {factor.text}
                  </span>
                  <span className="text-destructive font-bold font-mono text-[10px]">{factor.pts}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="md:col-span-2 glass border-white/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
               <CheckCircle2 className="w-5 h-5 text-trust" />
               {t('compliance.analysis')}
            </CardTitle>
            <CardDescription>{t('trust.improvementPoints')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {reasons.map((reason: string) => (
              <div key={reason} className="flex items-start gap-4 p-4 bg-white/5 rounded-2xl border border-white/5 hover:bg-white/10 transition-colors">
                <AlertCircle className="w-6 h-6 text-yellow-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm tracking-tight">{reason.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t('compliance.actionRequired')}</p>
                </div>
              </div>
            ))}
            {gapData?.missing.map((req: string) => (
              <div key={req} className="flex items-start gap-4 p-4 bg-white/5 rounded-2xl border border-white/5 hover:bg-white/10 transition-colors">
                <FileText className="w-6 h-6 text-yellow-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm tracking-tight">{req}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t('compliance.missingDoc')}</p>
                </div>
              </div>
            ))}
            {gapData?.inReview.map((req: string) => (
              <div key={`review-${req}`} className="flex items-start gap-4 p-4 bg-white/5 rounded-2xl border border-white/5">
                <Clock className="w-6 h-6 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm tracking-tight">{req}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t('compliance.inReviewDoc')}</p>
                </div>
              </div>
            ))}
            {reasons.length === 0 && (!gapData || (gapData.missing.length === 0 && gapData.inReview.length === 0)) && (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-4 bg-trust/10 rounded-2xl border border-trust/20 border-dashed">
                <div className="p-4 bg-trust/20 rounded-full text-trust">
                  <CheckCircle2 size={40} />
                </div>
                <div>
                  <p className="font-bold text-xl text-trust tracking-tight">{t('compliance.exemplaryProfile')}</p>
                  <p className="text-sm text-trust/80 max-w-sm">{t('compliance.exemplaryProfileDesc')}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-white/10 overflow-hidden">
        <CardHeader className="border-b border-white/5 bg-white/2">
          <CardTitle className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-trust" />
            {t('compliance.journey.title')}
          </CardTitle>
          <CardDescription>{t('compliance.journey.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {!complianceData && !isJourneyActive ? (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
              <div className="p-4 bg-white/5 rounded-full text-muted-foreground">
                <ShieldCheck size={48} />
              </div>
              <div>
                <p className="font-bold text-xl mb-2">{t('compliance.journey.kycTitle')}</p>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">{t('compliance.journey.kycDesc')}</p>
              </div>
              <Button onClick={() => setIsJourneyActive(true)} className="bg-trust hover:bg-trust/80 text-white px-8 mt-4">
                {t('compliance.journey.start')}
              </Button>
            </div>
          ) : isJourneyActive && !journeyCompleted ? (
            <div className="p-8 max-w-2xl mx-auto animate-slide-up">
              <div className="mb-8">
                <div className="flex items-center justify-between mb-4 relative z-10">
                  {STEPS.map((step, index) => {
                    const StepIcon = step.icon
                    const isActive = index === currentStepIndex
                    const isPast = index < currentStepIndex
                    
                    return (
                      <div key={step.id} className="flex flex-col items-center relative">
                        <div className={cn(
                          "w-10 h-10 rounded-full flex items-center justify-center z-10 transition-all duration-300",
                          isActive ? "bg-trust text-white shadow-lg shadow-trust/30 scale-110" :
                          isPast ? "bg-trust/20 text-trust" : "bg-white/5 text-muted-foreground border border-white/10"
                        )}>
                          {isPast ? <CheckCircle2 className="w-5 h-5" /> : <StepIcon className="w-5 h-5" />}
                        </div>
                        <span className={cn(
                          "text-[10px] mt-2 font-bold absolute -bottom-5 w-24 text-center transition-all duration-300",
                          isActive ? "text-trust scale-105 opacity-100" : "text-muted-foreground hidden sm:block opacity-75"
                        )}>
                          {step.title}
                        </span>
                      </div>
                    )
                  })}
                  <div className="absolute top-1/2 left-6 right-6 h-1 bg-white/5 -z-10 -translate-y-1/2 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-trust transition-all duration-500 ease-out"
                      style={{ width: `${(currentStepIndex / (STEPS.length - 1)) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-12 bg-white/5 border border-white/10 rounded-2xl p-6">
                {renderJourneyStep()}
              </div>

              <div className="mt-8 flex justify-between items-center">
                {currentStepIndex > 0 ? (
                  <Button variant="ghost" onClick={() => setCurrentStepIndex(p => p - 1)}>
                    {t('compliance.journey.back')}
                  </Button>
                ) : <div />}
                <Button 
                  onClick={handleNextStep}
                  disabled={!isStepValid() || isStarting}
                  className="bg-trust hover:bg-trust/90 text-white gap-2"
                >
                  {isStarting ? t('compliance.journey.processing') : currentStepIndex === STEPS.length - 1 ? t('compliance.journey.submit') : t('compliance.journey.continue')}
                  {currentStepIndex !== STEPS.length - 1 && <ArrowRight className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          ) : journeyCompleted ? (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-4 animate-fade-in">
               <div className="p-4 bg-trust/20 rounded-full text-trust">
                 <CheckCircle2 size={48} />
               </div>
               <h2 className="text-2xl font-bold">{t('compliance.journey.successTitle')}</h2>
               <p className="text-muted-foreground max-w-md">{t('compliance.journey.successDesc')}</p>
               <Button onClick={() => window.location.reload()} variant="outline" className="mt-4">
                 {t('compliance.journey.backToDashboard')}
               </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/5">
              {complianceData?.items.map((item: any) => {
                const isPass = item.status === 'PASS'
                const isInReview = item.status === 'IN_REVIEW'
                
                return (
                  <div key={item.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-6 hover:bg-white/5 transition-colors group gap-4">
                    <div className="flex items-center gap-4">
                      <div className={cn("p-3 rounded-xl transition-colors shrink-0", isPass ? 'bg-trust/20 text-trust' : isInReview ? 'bg-yellow-500/20 text-yellow-500' : 'bg-destructive/20 text-destructive')}>
                        <FileCheck className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                          <span className="font-bold text-sm block group-hover:text-trust transition-colors">{item.requirement}</span>
                          <span className="text-[10px] text-muted-foreground uppercase font-black tracking-widest block mt-0.5">{STATUS_LABELS[item.status] || item.status}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto border-t border-white/5 sm:border-none pt-3 sm:pt-0">
                      {!isPass && !isInReview && (
                        <div className="flex items-center gap-2">
                          <input 
                            type="file" 
                            id={`upload-${item.id}`} 
                            className="hidden" 
                            onChange={(e) => {
                              const type = requirementToTypeMap[item.requirement] || item.requirement
                              handleUpload(type, e.target.files?.[0])
                            }}
                            accept=".pdf,.jpg,.jpeg,.png"
                          />
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            disabled={isUploading}
                            onClick={() => document.getElementById(`upload-${item.id}`)?.click()}
                            className="h-8 text-[10px] font-black uppercase tracking-widest border border-white/10 hover:bg-white/10 px-3"
                          >
                            {isUploading ? '...' : t('compliance.journey.upload')}
                          </Button>
                        </div>
                      )}
                      <div className="flex items-center gap-2 ml-auto sm:ml-0">
                        <span className={cn("text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider", isPass ? 'bg-trust/10 text-trust' : isInReview ? 'bg-yellow-500/10 text-yellow-500' : 'bg-destructive/10 text-destructive')}>
                            {STATUS_LABELS[item.status] || item.status}
                        </span>
                        {isPass ? (
                            <CheckCircle2 className="w-6 h-6 text-trust shrink-0" />
                        ) : isInReview ? (
                            <Clock className="w-6 h-6 text-yellow-500 shrink-0" />
                        ) : (
                            <XCircle className="w-6 h-6 text-destructive shrink-0" />
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
