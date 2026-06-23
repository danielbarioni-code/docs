import React, { useState, useRef } from 'react';
import { ActivityMatrix, StudentCorrection } from '../types';
import { 
  FileCheck2, 
  Upload, 
  User, 
  Calendar, 
  Sparkles, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Printer, 
  Share2, 
  FileSpreadsheet, 
  RotateCcw,
  Camera,
  Loader2,
  Trash2
} from 'lucide-react';

interface GradingDeskProps {
  activeMatrix: ActivityMatrix | null;
  currentCorrection: StudentCorrection | null;
  onGradingComplete: (correction: StudentCorrection) => void;
  onSyncWithSheets: (correction: StudentCorrection) => Promise<void>;
  isSyncingSheets: boolean;
  onUpdateCorrection?: (correction: StudentCorrection) => void;
  onDeleteCorrection?: (id: string) => void;
}

export default function GradingDesk({
  activeMatrix,
  currentCorrection,
  onGradingComplete,
  onSyncWithSheets,
  isSyncingSheets,
  onUpdateCorrection,
  onDeleteCorrection,
}: GradingDeskProps) {
  // Input form states
  const [studentName, setStudentName] = useState('');
  const [selectedTurma, setSelectedTurma] = useState('');
  const [activityDate, setActivityDate] = useState(new Date().toISOString().split('T')[0]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // Correction loading state
  const [isGrading, setIsGrading] = useState(false);
  const [gradingMessage, setGradingMessage] = useState('');
  const [gradingError, setGradingError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Sync form inputs and imagePreview when activeMatrix or currentCorrection changes
  React.useEffect(() => {
    if (currentCorrection && currentCorrection.id && currentCorrection.status === 'corrected') {
      // If we are viewing a completed correction, populate its specific values
      setStudentName(currentCorrection.studentName || '');
      setSelectedTurma(currentCorrection.turma || '');
      setActivityDate(currentCorrection.date || new Date().toISOString().split('T')[0]);
      setImagePreview(currentCorrection.imageUrl || null);
      setGradingError(null);
    } else {
      // If we are preparing to grade a new exam, initialize defaults for the active matrix
      if (activeMatrix && activeMatrix.turmas.length > 0) {
        setSelectedTurma(activeMatrix.turmas[0]);
      } else {
        setSelectedTurma('');
      }
      setStudentName('');
      setImageFile(null);
      setImagePreview(null);
      setGradingError(null);
    }
  }, [activeMatrix, currentCorrection]);

  if (!activeMatrix) {
    return (
      <div className="sleek-card p-12 text-center" id="grading-desk-no-matrix">
        <FileCheck2 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
        <h3 className="text-base font-bold text-gray-800">Selecione uma Atividade</h3>
        <p className="text-xs text-gray-500 max-w-md mx-auto mt-2">
          Para começar a corrigir as provas dos alunos, você precisa primeiro criar ou selecionar uma Atividade (Gabarito) na aba anterior.
        </p>
      </div>
    );
  }

  // Helper to change metadata fields on-the-fly for an existing correction
  const handleMetaChange = (field: string, value: any) => {
    if (!currentCorrection || !onUpdateCorrection) return;
    onUpdateCorrection({
      ...currentCorrection,
      [field]: value
    });
  };

  // Handle image selections
  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Por favor, envie um arquivo de imagem (JPEG, PNG).');
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Str = reader.result as string;
      setImagePreview(base64Str);

      // If we are currently editing an existing correction, save the new image to it!
      if (currentCorrection && currentCorrection.id && currentCorrection.status === 'corrected') {
        handleMetaChange('imageUrl', base64Str);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const triggerUpload = () => fileInputRef.current?.click();
  const triggerCamera = () => cameraInputRef.current?.click();

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  // Grading execution via API
  const handleCorrectExam = async () => {
    if (!imagePreview) return alert('Por favor, tire uma foto ou faça o upload da prova.');
    
    setIsGrading(true);
    setGradingError(null);

    const messages = [
      'Digitalizando prova manuscrita...',
      'Analisando caligrafia do aluno...',
      'Comparando respostas com o gabarito...',
      'Avaliando questões dissertativas...',
      'Somando pontuações e gerando feedback...',
    ];

    let msgIndex = 0;
    setGradingMessage(messages[0]);
    const msgInterval = setInterval(() => {
      msgIndex = (msgIndex + 1) % messages.length;
      setGradingMessage(messages[msgIndex]);
    }, 2500);

    try {
      const res = await fetch('/api/correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: imagePreview,
          mimeType: imageFile?.type || 'image/jpeg',
          matrix: activeMatrix,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Erro na correção automática da IA.');
      }

      const gradingResult = await res.json();
      
      // Override student metadata if typed explicitly by the user
      const finalName = studentName.trim() || gradingResult.studentName || 'Aluno Desconhecido';
      const finalTurma = selectedTurma || gradingResult.turma || activeMatrix.turmas[0];
      const finalDate = activityDate || gradingResult.date || new Date().toLocaleDateString('pt-BR');

      // Create rich StudentCorrection object
      const correction: StudentCorrection = {
        id: Math.random().toString(36).substring(7),
        studentName: finalName,
        turma: finalTurma,
        date: finalDate,
        finalScore: gradingResult.finalScore,
        totalWeight: activeMatrix.totalPoints,
        questions: gradingResult.questions.map((q: any) => {
          const matrixQ = activeMatrix.questions.find(mq => String(mq.number) === String(q.number));
          return {
            ...q,
            type: matrixQ?.type || 'objetiva',
            gabarito: matrixQ?.type === 'objetiva' ? (matrixQ?.correctAnswer || '') : (matrixQ?.criteria || ''),
            weight: matrixQ?.weight || 1,
          };
        }),
        status: 'corrected',
        imageUrl: imagePreview,
        isSimulated: gradingResult.isSimulated || false,
        sheetStatus: 'not_synced'
      };

      onGradingComplete(correction);
      
      // Trigger auto-sync to Sheets in the background
      await onSyncWithSheets(correction);

    } catch (err: any) {
      console.error(err);
      setGradingError(err.message || 'Falha na conexão com o servidor.');
    } finally {
      clearInterval(msgInterval);
      setIsGrading(false);
    }
  };

  const handleUpdateQuestion = (qNumber: number, fields: Partial<any>) => {
    if (!currentCorrection || !onUpdateCorrection) return;

    const updatedQuestions = currentCorrection.questions.map((q) => {
      if (q.number === qNumber) {
        const merged = { ...q, ...fields };
        // Clean and validate score limits
        if (merged.score < 0) merged.score = 0;
        if (merged.score > merged.weight) merged.score = merged.weight;
        // Float rounded to 2 decimals
        merged.score = Math.round(merged.score * 100) / 100;
        return merged;
      }
      return q;
    });

    // Recalculate final score
    const newFinalScore = Math.round(updatedQuestions.reduce((acc, q) => acc + q.score, 0) * 100) / 100;

    onUpdateCorrection({
      ...currentCorrection,
      questions: updatedQuestions,
      finalScore: newFinalScore,
    });
  };

  const handleReset = () => {
    setStudentName('');
    setImageFile(null);
    setImagePreview(null);
    setGradingError(null);
    onGradingComplete({} as StudentCorrection); // clear current correction view
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="grading-desk-container">
      
      {/* LEFT COLUMN: Input Form & Image Upload (Lg spans 5) */}
      <div className="lg:col-span-5 sleek-card p-6">
        {currentCorrection && currentCorrection.id && currentCorrection.status === 'corrected' ? (
          <>
            <h2 className="text-base font-bold text-gray-900 border-b border-brand-border pb-4 mb-6 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-emerald-600" />
                Editar Dados da Prova
              </span>
              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-150 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                Modo Edição
              </span>
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1 flex justify-between">
                  <span>Nome do Aluno</span>
                  <span className="text-emerald-600 font-bold lowercase font-mono">salvo automático</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Nome do Aluno"
                    value={studentName}
                    onChange={e => {
                      setStudentName(e.target.value);
                      handleMetaChange('studentName', e.target.value);
                    }}
                    className="w-full text-xs border border-brand-border rounded-lg p-2.5 pl-9 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar font-medium text-gray-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Turma/Classe</label>
                  <select
                    value={selectedTurma}
                    onChange={e => {
                      setSelectedTurma(e.target.value);
                      handleMetaChange('turma', e.target.value);
                    }}
                    className="w-full text-xs border border-brand-border rounded-lg p-2.5 bg-brand-sidebar focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium text-gray-800"
                  >
                    {activeMatrix.turmas.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Data da Atividade</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <input
                      type="date"
                      value={activityDate}
                      onChange={e => {
                        setActivityDate(e.target.value);
                        handleMetaChange('date', e.target.value);
                      }}
                      className="w-full text-xs border border-brand-border rounded-lg p-2.5 pl-9 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar font-medium text-gray-800"
                    />
                  </div>
                </div>
              </div>

              {/* IMAGE SECTION */}
              <div className="pt-2">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Imagem Associada à Prova</label>
                {imagePreview ? (
                  <div className="relative border border-brand-border rounded-xl p-3 bg-brand-sidebar/30 flex flex-col items-center">
                    <img
                      src={imagePreview}
                      alt="Prova"
                      className="max-h-[220px] mx-auto rounded-lg shadow-xs border border-brand-border object-contain bg-white"
                    />
                    <div className="mt-3 flex gap-2 w-full justify-center">
                      <button
                        onClick={triggerUpload}
                        className="bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold py-1.5 px-3 rounded border border-blue-200 transition"
                      >
                        Substituir Imagem
                      </button>
                      <button
                        onClick={triggerCamera}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold py-1.5 px-3 rounded border border-brand-border transition flex items-center gap-1"
                      >
                        <Camera className="h-3 w-3" /> Usar Câmera
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border border-dashed border-amber-300 rounded-xl p-6 text-center bg-amber-50/25 flex flex-col items-center justify-center min-h-[180px]">
                    <AlertTriangle className="h-8 w-8 text-amber-500 mb-2" />
                    <p className="text-xs font-bold text-amber-800">Imagem de Prova Ausente</p>
                    <p className="text-[10px] text-amber-600 mt-1 max-w-xs leading-normal">
                      Esta prova foi corrigida anteriormente, mas a imagem original completa não está salva neste dispositivo (ou foi limpa do cache local). Vincule a foto original abaixo:
                    </p>
                    <div className="flex gap-2 mt-4">
                      <button
                        onClick={triggerUpload}
                        className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold py-1.5 px-3 rounded shadow transition"
                      >
                        Anexar Imagem
                      </button>
                      <button
                        onClick={triggerCamera}
                        className="bg-white hover:bg-gray-50 text-gray-700 text-[10px] font-bold py-1.5 px-3 rounded border border-brand-border transition flex items-center gap-1"
                      >
                        <Camera className="h-3 w-3" /> Usar Câmera
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* ACTION BACK TO NEW EXAM */}
              <button
                onClick={handleReset}
                className="w-full bg-gray-150 hover:bg-gray-250 text-gray-700 text-xs font-bold py-3.5 rounded-lg flex items-center justify-center gap-2 transition border border-brand-border mt-4 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Voltar para Corrigir Nova Prova</span>
              </button>
            </div>

            {/* Hidden Inputs */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
            />
            <input
              type="file"
              ref={cameraInputRef}
              onChange={handleFileChange}
              accept="image/*"
              capture="environment"
              className="hidden"
            />
          </>
        ) : (
          <>
            <h2 className="text-base font-bold text-gray-900 border-b border-brand-border pb-4 mb-6 flex items-center gap-2">
              <Camera className="h-4 w-4 text-blue-600" />
              Enviar Prova do Aluno
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Nome do Aluno (Opcional)</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="IA lerá o nome na prova se em branco"
                    value={studentName}
                    onChange={e => setStudentName(e.target.value)}
                    className="w-full text-xs border border-brand-border rounded-lg p-2.5 pl-9 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Turma/Classe</label>
                  <select
                    value={selectedTurma}
                    onChange={e => setSelectedTurma(e.target.value)}
                    className="w-full text-xs border border-brand-border rounded-lg p-2.5 bg-brand-sidebar focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
                  >
                    {activeMatrix.turmas.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Data da Atividade</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <input
                      type="date"
                      value={activityDate}
                      onChange={e => setActivityDate(e.target.value)}
                      className="w-full text-xs border border-brand-border rounded-lg p-2.5 pl-9 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* DRAG AND DROP ZONE */}
              <div
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-6 text-center transition cursor-pointer flex flex-col items-center justify-center min-h-[220px] ${
                  imagePreview ? 'border-blue-500 bg-blue-50/10' : 'border-brand-border bg-brand-sidebar hover:bg-gray-100/50'
                }`}
              >
                {imagePreview ? (
                  <div className="relative w-full h-full">
                    <img
                      src={imagePreview}
                      alt="Prova digitalizada"
                      className="max-h-[280px] mx-auto rounded-lg shadow-sm border border-brand-border object-contain"
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setImageFile(null);
                        setImagePreview(null);
                      }}
                      className="absolute top-2 right-2 bg-red-600 hover:bg-red-700 text-white p-1.5 rounded-full shadow transition"
                      title="Remover Imagem"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center" onClick={triggerUpload}>
                    <Upload className="h-10 w-10 text-gray-400 mb-3" />
                    <p className="text-xs font-bold text-gray-700">Arraste e solte a imagem da prova</p>
                    <p className="text-[10px] text-gray-400 mt-1">ou clique para procurar arquivo</p>
                    
                    <div className="flex gap-2 mt-4" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={triggerUpload}
                        className="bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold py-1.5 px-3 rounded border border-blue-200 transition"
                      >
                        Procurar Imagem
                      </button>
                      <button
                        onClick={triggerCamera}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold py-1.5 px-3 rounded border border-brand-border transition flex items-center gap-1"
                      >
                        <Camera className="h-3 w-3" /> Usar Câmera
                      </button>
                    </div>
                  </div>
                )}

                {/* Hidden Inputs */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden"
                />
                <input
                  type="file"
                  ref={cameraInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                />
              </div>

              {/* ACTION BUTTON */}
              <button
                onClick={handleCorrectExam}
                disabled={isGrading || !imagePreview}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold py-3.5 rounded-lg flex items-center justify-center gap-2 transition shadow-md mt-2 cursor-pointer"
              >
                {isGrading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Corrigindo Prova...</span>
                  </>
                ) : (
                  <>
                    <FileCheck2 className="h-4 w-4" />
                    <span>Analisar e Corrigir Automático</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* LOADING ANIMATED STATE */}
        {isGrading && (
          <div className="mt-6 p-4 bg-brand-sidebar border border-brand-border rounded-lg text-center space-y-2">
            <Loader2 className="h-6 w-6 text-blue-600 animate-spin mx-auto" />
            <p className="text-xs font-semibold text-gray-700">{gradingMessage}</p>
            <p className="text-[10px] text-gray-400 font-mono">A IA do Gemini está efetuando o escaneamento e comparação estruturada.</p>
          </div>
        )}

        {/* ERROR DISPLAY */}
        {gradingError && (
          <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-xl text-left flex gap-3 shadow-sm">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-red-900 font-sans">Falha ao Corrigir Prova</p>
              <p className="text-xs text-red-700 mt-1 leading-relaxed whitespace-pre-wrap font-sans">{gradingError}</p>
              {(gradingError.toLowerCase().includes("cota") || 
                gradingError.toLowerCase().includes("quota") || 
                gradingError.toLowerCase().includes("limit") || 
                gradingError.toLowerCase().includes("exhausted") || 
                gradingError.toLowerCase().includes("429")) && (
                <div className="mt-3 p-3 bg-red-100/50 rounded-lg border border-red-200/50 text-[11px] text-red-800 leading-relaxed font-sans animate-fade-in">
                  💡 <b>Dica para Professores:</b> Você pode adicionar sua própria chave de API gratuita ou premium nas Configurações do workspace (ícone de engrenagem / Secrets no menu superior do AI Studio) para ter limite ilimitado de correções.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Rich Correction Report (Lg spans 7) */}
      <div className="lg:col-span-7" id="correction-report-panel">
        {currentCorrection && currentCorrection.status === 'corrected' ? (
          <div className="sleek-card overflow-hidden">
            
            {/* Report Header */}
            <div className="bg-brand-sidebar border-b border-brand-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="bg-blue-50 text-blue-800 border border-blue-150 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  📋 Correção Concluída
                </span>
                <h3 className="text-base font-extrabold text-gray-900 mt-2">{activeMatrix.name}</h3>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-gray-500 font-medium">
                  <span className="flex items-center gap-1"><User className="h-3 w-3" /> Aluno: <b className="text-gray-800">{currentCorrection.studentName}</b></span>
                  <span>•</span>
                  <span>Turma: <b className="text-gray-800">{currentCorrection.turma}</b></span>
                  <span>•</span>
                  <span>Data: <b>{currentCorrection.date}</b></span>
                </div>
              </div>

              {/* Final Score Circle Badge */}
              <div className="bg-white border border-brand-border rounded-lg p-3 px-5 text-center shadow-sm shrink-0">
                <div className="text-[9px] uppercase font-bold text-gray-400 tracking-wider">Nota Final</div>
                <div className="text-2xl font-black text-blue-600 leading-none mt-1">
                  {currentCorrection.finalScore.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </div>
                <div className="text-[9px] text-gray-400 font-semibold border-t border-brand-border mt-1.5 pt-1.5 leading-none">
                  de {currentCorrection.totalWeight} pts
                </div>
              </div>
            </div>
 
            {/* Warning banner for simulated fallback corrections */}
            {currentCorrection.isSimulated && (
              <div className="bg-amber-50/70 border-b border-amber-200 px-6 py-3 flex items-start gap-2.5 animate-fade-in">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                <div className="text-[11px] leading-relaxed text-amber-800 font-sans">
                  <b>Modo de Demonstração Simulado:</b> A cota gratuita da API do Gemini neste workspace foi atingida. Para que você possa testar todo o fluxo e ver os recursos (como geração de gráficos, análise detalhada e integração com o Google Sheets) de ponta a ponta, simulamos uma correção realista de alta fidelidade com base no seu gabarito. Se desejar, adicione sua chave de API nas Configurações (Secrets) para usar o modelo real.
                </div>
              </div>
            )}

            {/* Exam Image Collapsible Preview */}
            {currentCorrection.imageUrl && (
              <div className="px-6 py-4 bg-brand-sidebar/30 border-b border-brand-border" id="collapsible-exam-image">
                <details className="group" open>
                  <summary className="flex items-center justify-between text-xs font-bold text-gray-500 uppercase tracking-widest cursor-pointer hover:text-blue-600 transition list-none">
                    <span className="flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 text-blue-500" />
                      Visualizar Imagem da Prova
                    </span>
                    <span className="text-[10px] text-blue-600 font-semibold group-open:hidden bg-blue-50 px-2.5 py-0.5 rounded-full">Mostrar</span>
                    <span className="text-[10px] text-blue-600 font-semibold hidden group-open:inline bg-blue-50 px-2.5 py-0.5 rounded-full">Ocultar</span>
                  </summary>
                  <div className="mt-3 bg-white p-3 rounded-xl border border-brand-border flex justify-center shadow-inner">
                    <img
                      src={currentCorrection.imageUrl}
                      alt={`Prova de ${currentCorrection.studentName}`}
                      referrerPolicy="no-referrer"
                      className="max-h-[350px] w-auto rounded-lg shadow-sm border border-brand-border object-contain"
                    />
                  </div>
                </details>
              </div>
            )}

            {/* Questions Detailed Breakdown */}
            <div className="p-6">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Detalhamento por Questão</h4>
              <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1">
                {currentCorrection.questions.map((q) => (
                  <div key={q.number} className="border border-brand-border rounded-lg p-3.5 bg-brand-sidebar/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="bg-gray-200 text-gray-700 text-xs font-bold px-2 py-0.5 rounded">
                          Questão {q.number}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-gray-400 font-mono">
                          {q.type}
                        </span>
                      </div>

                      {/* Score Attribution */}
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-bold ${
                          q.status === 'correct' ? 'text-green-600' : q.status === 'partial' ? 'text-amber-500' : 'text-red-500'
                        }`}>
                          {q.score.toLocaleString('pt-BR')} / {q.weight.toLocaleString('pt-BR')} pts
                        </span>
                        {q.status === 'correct' ? (
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        ) : q.status === 'partial' ? (
                          <AlertCircle className="h-4 w-4 text-amber-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-500" />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-xs leading-relaxed border-t border-brand-border/60 pt-3">
                      <div>
                        <div className="text-[10px] uppercase font-bold text-gray-400 font-semibold">Resposta do Aluno:</div>
                        <p className="text-gray-800 font-semibold mt-0.5">
                          {q.studentResponse || <i className="text-gray-400">Sem resposta</i>}
                          {q.uncertain && <span className="ml-1 text-[10px] bg-amber-50 border border-amber-100 text-amber-700 px-1 py-0.2 rounded font-medium">Leitura incerta</span>}
                          {q.illegible && <span className="ml-1 text-[10px] bg-red-50 border border-red-100 text-red-700 px-1 py-0.2 rounded font-medium">Ilegível</span>}
                        </p>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase font-bold text-gray-400 font-semibold">Gabarito / Critérios:</div>
                        <p className="text-gray-600 mt-0.5 font-medium">{q.gabarito}</p>
                      </div>
                    </div>

                    {/* Interactive Score/Status Editing Panel */}
                    <div className="mt-3.5 pt-3.5 border-t border-brand-border/60 flex flex-wrap items-center justify-between gap-3 bg-white/40 p-2 text-xs rounded-lg border border-brand-border/40">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Ajustar Correção:</span>
                        <div className="inline-flex rounded-md shadow-xs bg-gray-200/60 p-0.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateQuestion(q.number, { status: 'correct', score: q.weight })}
                            className={`px-2 py-0.5 text-[9px] font-bold rounded transition cursor-pointer ${
                              q.status === 'correct'
                                ? 'bg-green-600 text-white shadow-xs'
                                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200'
                            }`}
                          >
                            Certo
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuestion(q.number, { status: 'partial', score: q.weight * 0.5 })}
                            className={`px-2 py-0.5 text-[9px] font-bold rounded transition cursor-pointer ${
                              q.status === 'partial'
                                ? 'bg-amber-500 text-white shadow-xs'
                                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200'
                            }`}
                          >
                            Parcial
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuestion(q.number, { status: 'wrong', score: 0 })}
                            className={`px-2 py-0.5 text-[9px] font-bold rounded transition cursor-pointer ${
                              q.status === 'wrong'
                                ? 'bg-red-600 text-white shadow-xs'
                                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200'
                            }`}
                          >
                            Errado
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="font-bold text-gray-400 uppercase tracking-wider">Nota:</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max={q.weight}
                          value={q.score}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!isNaN(val)) {
                              let newStatus = q.status;
                              if (val === 0) newStatus = 'wrong';
                              else if (val === q.weight) newStatus = 'correct';
                              else newStatus = 'partial';
                              handleUpdateQuestion(q.number, { score: Math.min(q.weight, Math.max(0, val)), status: newStatus });
                            }
                          }}
                          className="w-12 border border-brand-border rounded p-0.5 text-center font-bold text-[11px] focus:ring-1 focus:ring-blue-500 outline-none bg-white"
                        />
                        <span className="text-gray-400 font-semibold">/ {q.weight} pts</span>
                      </div>
                    </div>

                    {q.comment && (
                      <div className="mt-3 bg-white border border-brand-border rounded p-2.5 text-xs text-gray-600 italic">
                        <span className="font-semibold text-gray-700 not-italic">Justificativa:</span> {q.comment}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Sync and print actions */}
              <div className="flex flex-col sm:flex-row items-center gap-3 border-t border-brand-border pt-6 mt-6">
                <button
                  onClick={() => onSyncWithSheets(currentCorrection)}
                  disabled={isSyncingSheets}
                  className={`w-full sm:flex-1 text-xs font-bold py-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    currentCorrection.sheetStatus === 'synced'
                      ? 'bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200'
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md disabled:opacity-50'
                  }`}
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  {isSyncingSheets ? (
                    'Sincronizando no Google Sheets...'
                  ) : currentCorrection.sheetStatus === 'synced' ? (
                    'Nota Sincronizada! Re-Sincronizar'
                  ) : (
                    'Sincronizar Nota no Google Sheets'
                  )}
                </button>

                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={handlePrint}
                    className="flex-1 sm:flex-initial bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold py-3 px-4 rounded flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Imprimir</span>
                  </button>

                  <button
                    onClick={handleReset}
                    className="flex-1 sm:flex-initial bg-white border border-brand-border hover:bg-gray-50 text-gray-500 text-xs font-bold py-3 px-4 rounded flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Nova Prova</span>
                  </button>

                  {currentCorrection.id && onDeleteCorrection && (
                    isConfirmingDelete ? (
                      <div className="flex-1 sm:flex-initial flex items-center gap-2 bg-red-50 border border-red-200 p-2 rounded-lg">
                        <span className="text-[10px] font-bold text-red-700 uppercase shrink-0">Confirmar exclusão?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCorrection(currentCorrection.id);
                            setIsConfirmingDelete(false);
                          }}
                          className="bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold py-1 px-2.5 rounded transition cursor-pointer"
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingDelete(false)}
                          className="bg-gray-200 hover:bg-gray-300 text-gray-700 text-[10px] font-bold py-1 px-2.5 rounded transition cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsConfirmingDelete(true)}
                        className="flex-1 sm:flex-initial bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-150 hover:border-red-600 text-xs font-bold py-3 px-4 rounded flex items-center justify-center gap-1.5 transition cursor-pointer"
                        title="Excluir Prova"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Excluir Prova</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* BEAUTIFUL PRINT-ONLY CARD LAYOUT */}
            <div className="print-report-layout hidden">
              <div style={{ padding: '40px', fontFamily: '"Inter", sans-serif', color: '#111827' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '3px solid #2563eb', paddingBottom: '20px', marginBottom: '25px' }}>
                  <div>
                    <h1 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0' }}>RELATÓRIO DE CORREÇÃO ESCOLAR</h1>
                    <p style={{ fontSize: '12px', color: '#6b7280', margin: '4px 0 0' }}>EduCorrect Pro - Gabaritos e Correções Digitais Inteligentes</p>
                  </div>
                  <div style={{ textAlign: 'right', border: '1px solid #e5e7eb', padding: '10px 20px', borderRadius: '8px', background: '#f9fafb' }}>
                    <div style={{ fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', color: '#9ca3af' }}>Nota Obtida</div>
                    <div style={{ fontSize: '24px', fontWeight: '900', color: '#2563eb' }}>{currentCorrection.finalScore.toLocaleString('pt-BR')} / {currentCorrection.totalWeight}</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '15px', marginBottom: '30px', fontSize: '13px' }}>
                  <div>
                    <strong>Atividade:</strong> {activeMatrix.name}<br />
                    <strong>Turma / Classe:</strong> {currentCorrection.turma}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong>Aluno:</strong> {currentCorrection.studentName}<br />
                    <strong>Data da Correção:</strong> {new Date().toLocaleDateString('pt-BR')}
                  </div>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '40px' }}>
                  <thead>
                    <tr style={{ background: '#f3f4f6', borderBottom: '2px solid #e5e7eb' }}>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Questão</th>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Tipo</th>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Resposta Aluno</th>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Gabarito / Critérios</th>
                      <th style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>Pontos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentCorrection.questions.map(q => (
                      <tr key={q.number} style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <td style={{ padding: '12px 10px', fontWeight: 'bold' }}>Questão {q.number}</td>
                        <td style={{ padding: '12px 10px', textTransform: 'capitalize' }}>{q.type}</td>
                        <td style={{ padding: '12px 10px' }}>
                          {q.studentResponse || '-'}
                          {q.uncertain ? ' (Leitura incerta)' : ''}
                          {q.illegible ? ' (Ilegível)' : ''}
                        </td>
                        <td style={{ padding: '12px 10px', color: '#4b5563' }}>{q.gabarito}</td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 'bold' }}>
                          {q.score.toLocaleString('pt-BR')} / {q.weight.toLocaleString('pt-BR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Print comments specifically block */}
                <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', padding: '20px', borderRadius: '8px', marginBottom: '50px' }}>
                  <h3 style={{ fontSize: '13px', fontWeight: 'bold', margin: '0 0 10px' }}>Justificativas e Feedbacks:</h3>
                  {currentCorrection.questions.map(q => q.comment && (
                    <div key={q.number} style={{ fontSize: '11px', marginBottom: '8px', lineHeight: '1.4' }}>
                      <strong>Q{q.number}:</strong> {q.comment}
                    </div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '40px', marginTop: '60px', borderTop: '1px solid #e5e7eb', paddingTop: '30px' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ height: '50px' }}></div>
                    <div style={{ borderTop: '1px solid #9ca3af', width: '200px', margin: '0 auto' }}></div>
                    <span style={{ fontSize: '11px', color: '#6b7280' }}>Assinatura do Professor</span>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ height: '50px' }}></div>
                    <div style={{ borderTop: '1px solid #9ca3af', width: '200px', margin: '0 auto' }}></div>
                    <span style={{ fontSize: '11px', color: '#6b7280' }}>Assinatura do Responsável</span>
                  </div>
                </div>

                <div style={{ marginTop: '50px', textAlign: 'center', fontSize: '10px', color: '#9ca3af' }}>
                  EduCorrect Pro • {new Date().getFullYear()}
                </div>
              </div>
            </div>

          </div>
        ) : (
          <div className="sleek-card p-12 text-center">
            <Sparkles className="h-10 w-10 text-blue-100 mx-auto mb-4" />
            <h3 className="text-base font-bold text-gray-800">Pronto para a Correção</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mt-2 leading-relaxed">
              Carregue ou capture a foto de uma prova manuscrita do aluno. A IA irá interpretar as respostas e corrigi-las.
            </p>
          </div>
        )}
      </div>

    </div>
  );
}
