import React, { useState } from 'react';
import { ActivityMatrix, QuestionKey } from '../types';
import { 
  ClipboardCheck, 
  Plus, 
  Trash2, 
  Save, 
  Sparkles, 
  FileText, 
  FolderOpen,
  ArrowRight,
  Info,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface MatrixSetupProps {
  savedMatrices: ActivityMatrix[];
  activeMatrix: ActivityMatrix | null;
  onSaveMatrix: (matrix: Omit<ActivityMatrix, 'id' | 'createdAt'>) => Promise<void>;
  onSelectMatrix: (matrix: ActivityMatrix) => void;
  onDeleteMatrix: (id: string) => Promise<void>;
}

export default function MatrixSetup({
  savedMatrices,
  activeMatrix,
  onSaveMatrix,
  onSelectMatrix,
  onDeleteMatrix,
}: MatrixSetupProps) {
  // Local state for the form
  const [name, setName] = useState('');
  const [turmasInput, setTurmasInput] = useState('');
  const [questions, setQuestions] = useState<QuestionKey[]>([
    { number: 1, type: 'objetiva', correctAnswer: 'A', weight: 1 },
    { number: 2, type: 'objetiva', correctAnswer: 'B', weight: 1 },
    { number: 3, type: 'dissertativa', criteria: 'Citar as principais causas da Revolução Francesa.', weight: 2 },
  ]);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // PDF/DOCX Import States
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseSuccess, setParseSuccess] = useState(false);

  const getMimeTypeFromExtension = (filename: string): string => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'doc') return 'application/msword';
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    return 'application/octet-stream';
  };

  const processMatrixFile = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    setParseSuccess(false);

    try {
      const reader = new FileReader();
      
      const fileBase64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (error) => reject(error);
      });
      
      reader.readAsDataURL(file);
      const base64WithHeader = await fileBase64Promise;
      
      const mimeType = file.type || getMimeTypeFromExtension(file.name);

      const res = await fetch('/api/matrix/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          file: base64WithHeader,
          mimeType: mimeType,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro ao processar o arquivo.');
      }

      const data = await res.json();
      
      if (data.name) setName(data.name);
      if (data.turmas && data.turmas.length > 0) {
        setTurmasInput(data.turmas.join(', '));
      }
      if (data.questions && data.questions.length > 0) {
        // Ensure questions are sorted by number
        const sortedQuestions = [...data.questions].sort((a, b) => a.number - b.number);
        setQuestions(sortedQuestions);
      }
      
      setParseSuccess(true);
    } catch (err: any) {
      console.error(err);
      setParseError(err.message || 'Erro ao importar matriz.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processMatrixFile(file);
  };

  // Quick generator helper
  const handleQuickGenerate = (count: number, type: 'objetiva' | 'dissertativa', weight: number) => {
    const newQuestions: QuestionKey[] = Array.from({ length: count }, (_, i) => {
      const num = i + 1;
      return type === 'objetiva'
        ? { number: num, type: 'objetiva', correctAnswer: 'A', weight }
        : { number: num, type: 'dissertativa', criteria: `Critérios de avaliação para a Questão ${num}`, weight };
    });
    setQuestions(newQuestions);
  };

  const handleAddQuestion = () => {
    const nextNum = questions.length > 0 ? Math.max(...questions.map(q => q.number)) + 1 : 1;
    setQuestions([
      ...questions,
      { number: nextNum, type: 'objetiva', correctAnswer: 'A', weight: 1 }
    ]);
  };

  const handleRemoveQuestion = (index: number) => {
    setQuestions(questions.filter((_, i) => i !== index));
  };

  const handleQuestionChange = (index: number, field: keyof QuestionKey, value: any) => {
    const updated = [...questions];
    updated[index] = { ...updated[index], [field]: value };
    // Clear unneeded fields when toggling type
    if (field === 'type') {
      if (value === 'objetiva') {
        updated[index].correctAnswer = 'A';
        delete updated[index].criteria;
      } else {
        updated[index].criteria = 'Resposta completa baseada nos critérios de correção.';
        delete updated[index].correctAnswer;
      }
    }
    setQuestions(updated);
  };

  // Sum total points
  const totalPoints = questions.reduce((sum, q) => sum + Number(q.weight || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('Insira o nome da atividade');
    if (!turmasInput.trim()) return alert('Especifique ao menos uma turma');
    if (questions.length === 0) return alert('Adicione pelo menos uma questão na matriz');

    setIsSaving(true);
    try {
      const turmas = turmasInput
        .split(',')
        .map(t => t.trim())
        .filter(t => t.length > 0);

      await onSaveMatrix({
        name,
        turmas,
        totalPoints,
        questions,
      });

      // Clear/Reset partial form state
      alert('Matriz registrada com sucesso!');
    } catch (err: any) {
      alert('Erro ao registrar matriz: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Populate form with existing matrix
  const handleLoadMatrixIntoForm = (matrix: ActivityMatrix) => {
    setName(matrix.name);
    setTurmasInput(matrix.turmas.join(', '));
    setQuestions(matrix.questions);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="matrix-setup-container">
      {/* Left Column: Form to create/edit matrices */}
      <div className="lg:col-span-2 sleek-card p-6">
        <div className="flex items-center justify-between border-b border-brand-border pb-4 mb-6">
          <div className="flex items-center space-x-2">
            <ClipboardCheck className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-gray-900">Cadastro de Matriz (Gabarito)</h2>
          </div>
          <span className="bg-blue-50 text-blue-700 text-xs font-semibold px-2.5 py-1 rounded-full font-mono">
            Total: {totalPoints} {totalPoints === 1 ? 'Ponto' : 'Pontos'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Nome/Código da Atividade</label>
              <input
                type="text"
                placeholder="Ex: Prova 1 – Bimestre 1"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full text-xs border border-brand-border rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Turmas (separadas por vírgula)</label>
              <input
                type="text"
                placeholder="Ex: Turma A, 301, 8º Ano B"
                value={turmasInput}
                onChange={e => setTurmasInput(e.target.value)}
                className="w-full text-xs border border-brand-border rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-brand-sidebar"
                required
              />
            </div>
          </div>

          {/* Import de Gabarito por Arquivo */}
          <div className="bg-blue-50/20 rounded-lg p-4 border border-blue-100 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Upload className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-bold text-gray-800">Importar Gabarito</h3>
              </div>
              <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono font-bold uppercase">PDF / DOCX / Imagem</span>
            </div>
            
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Evite o preenchimento manual! Faça o upload de um arquivo de gabarito (documento Word, PDF ou foto) e a nossa IA preencherá automaticamente as questões, pesos e respostas.
            </p>

            <div className="relative border border-dashed border-blue-300 hover:border-blue-500 rounded-lg p-4 transition bg-white/50 text-center flex flex-col items-center justify-center cursor-pointer">
              <input
                type="file"
                accept=".pdf,.docx,.doc,.png,.jpg,.jpeg"
                onChange={handleFileUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                disabled={isParsing}
              />
              {isParsing ? (
                <div className="flex flex-col items-center gap-2 py-1">
                  <Loader2 className="h-5 w-5 text-blue-600 animate-spin" />
                  <span className="text-xs font-semibold text-gray-700">Analisando gabarito com Inteligência Artificial...</span>
                  <span className="text-[10px] text-gray-400">Isso pode levar alguns segundos dependendo do tamanho do arquivo.</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 py-1">
                  <Upload className="h-5 w-5 text-blue-500" />
                  <span className="text-xs font-semibold text-blue-700 hover:underline">Selecione ou arraste o arquivo</span>
                  <span className="text-[10px] text-gray-400">PDF, Word (.docx) ou imagens do gabarito</span>
                </div>
              )}
            </div>

            {parseSuccess && (
              <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-150 p-2.5 rounded-lg">
                <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                <span><strong>Gabarito importado com sucesso!</strong> Cabeçalho e {questions.length} questões preenchidos automaticamente.</span>
              </div>
            )}

            {parseError && (
              <div className="flex items-start gap-2.5 text-xs text-red-700 bg-red-50 border border-red-200 p-4 rounded-xl shadow-sm">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-red-900 font-sans">Falha na Importação do Gabarito</p>
                  <p className="mt-1 leading-relaxed font-sans whitespace-pre-wrap text-xs">{parseError}</p>
                  {(parseError.toLowerCase().includes("cota") || 
                    parseError.toLowerCase().includes("quota") || 
                    parseError.toLowerCase().includes("limit") || 
                    parseError.toLowerCase().includes("exhausted") || 
                    parseError.toLowerCase().includes("429")) && (
                    <div className="mt-3 p-3 bg-red-100/50 rounded-lg border border-red-200/50 text-[11px] text-red-800 leading-relaxed font-sans animate-fade-in">
                      💡 <b>Dica para Professores:</b> Você pode adicionar sua própria chave de API gratuita ou premium nas Configurações do workspace (ícone de engrenagem / Secrets no menu superior do AI Studio) para ter limite ilimitado de importações e correções de gabarito.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Preset Generation */}
          <div className="bg-brand-sidebar rounded-lg p-4 border border-brand-border">
            <div className="flex items-center space-x-1.5 mb-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h3 className="text-xs font-semibold text-gray-800">Gerador Rápido de Questões</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleQuickGenerate(5, 'objetiva', 1)}
                className="bg-white hover:bg-gray-50 text-[10px] text-gray-700 border border-brand-border font-medium px-2.5 py-1.5 rounded transition"
              >
                +5 Objetivas (Peso 1.0)
              </button>
              <button
                type="button"
                onClick={() => handleQuickGenerate(10, 'objetiva', 1)}
                className="bg-white hover:bg-gray-50 text-[10px] text-gray-700 border border-brand-border font-medium px-2.5 py-1.5 rounded transition"
              >
                +10 Objetivas (Peso 1.0)
              </button>
              <button
                type="button"
                onClick={() => handleQuickGenerate(3, 'dissertativa', 2)}
                className="bg-white hover:bg-gray-50 text-[10px] text-gray-700 border border-brand-border font-medium px-2.5 py-1.5 rounded transition"
              >
                +3 Dissertativas (Peso 2.0)
              </button>
            </div>
          </div>

          {/* List of Questions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-800">Questões e Gabarito</h3>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 text-xs font-semibold px-2.5 py-1 rounded flex items-center gap-1 transition"
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar Questão
              </button>
            </div>

            <div className="max-h-[300px] overflow-y-auto pr-1 space-y-2.5 border-t border-brand-border pt-3">
              {questions.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-4">Nenhuma questão adicionada. Use os botões acima.</p>
              ) : (
                questions.map((q, index) => (
                  <div key={index} className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white p-3 border border-brand-border rounded-lg">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-500 min-w-[20px] text-center">#{q.number}</span>
                      <select
                        value={q.type}
                        onChange={e => handleQuestionChange(index, 'type', e.target.value)}
                        className="text-xs border border-brand-border bg-brand-sidebar rounded p-1"
                      >
                        <option value="objetiva">Objetiva</option>
                        <option value="dissertativa">Dissertativa</option>
                      </select>
                    </div>

                    <div className="flex-1 w-full">
                      {q.type === 'objetiva' ? (
                        <div className="flex items-center gap-2">
                          <label className="text-[10px] font-semibold text-gray-500 whitespace-nowrap">Resp. Correta:</label>
                          <input
                            type="text"
                            placeholder="A, B, C, V/F, etc."
                            value={q.correctAnswer || ''}
                            onChange={e => handleQuestionChange(index, 'correctAnswer', e.target.value.toUpperCase())}
                            className="text-xs border border-brand-border bg-brand-sidebar rounded p-1 w-full max-w-[120px]"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 w-full">
                          <label className="text-[10px] font-semibold text-gray-500 whitespace-nowrap">Critérios:</label>
                          <input
                            type="text"
                            placeholder="Rubrica/Critérios de pontuação"
                            value={q.criteria || ''}
                            onChange={e => handleQuestionChange(index, 'criteria', e.target.value)}
                            className="text-xs border border-brand-border bg-brand-sidebar rounded p-1 w-full"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                      <div className="flex items-center gap-1.5">
                        <label className="text-[10px] font-semibold text-gray-500">Peso:</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={q.weight}
                          onChange={e => handleQuestionChange(index, 'weight', Number(e.target.value))}
                          className="text-xs border border-brand-border bg-brand-sidebar rounded p-1 w-12 text-center"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(index)}
                        className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition ml-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition shadow-md disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : 'Salvar e Registrar Atividade'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Right Column: List of saved matrices in DB */}
      <div className="sleek-card p-6">
        <div className="flex items-center space-x-2 border-b border-brand-border pb-4 mb-6">
          <FolderOpen className="h-5 w-5 text-gray-500" />
          <h2 className="text-base font-bold text-gray-900">Atividades Registradas</h2>
        </div>

        {activeMatrix && (
          <div className="bg-blue-50/60 border border-blue-100 rounded-lg p-4 mb-6 border-l-4 border-l-blue-600">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold text-blue-700 tracking-widest">Atividade Ativa</span>
              <span className="text-[9px] font-mono text-blue-600 bg-white border border-blue-100 px-1.5 py-0.5 rounded font-semibold uppercase">Ativa</span>
            </div>
            <h3 className="text-sm font-bold text-gray-900 mt-2">{activeMatrix.name}</h3>
            <p className="text-[11px] text-gray-500 mt-1">
              Turmas: {activeMatrix.turmas.join(', ')} • {activeMatrix.questions.length} questões
            </p>
          </div>
        )}

        <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
          {savedMatrices.length === 0 ? (
            <div className="text-center py-8 bg-brand-sidebar rounded-lg border border-dashed border-brand-border">
              <ClipboardCheck className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-xs font-medium text-gray-500">Nenhum gabarito salvo</p>
              <p className="text-[10px] text-gray-400 mt-1">Os gabaritos criados serão salvos aqui.</p>
            </div>
          ) : (
            savedMatrices.map(m => (
              <div
                key={m.id}
                className={`p-3.5 border rounded-lg transition cursor-pointer flex flex-col justify-between hover:border-blue-300 hover:bg-blue-50/20 ${
                  activeMatrix?.id === m.id ? 'border-blue-500 bg-blue-50/10' : 'border-brand-border'
                }`}
                onClick={() => onSelectMatrix(m)}
              >
                <div>
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-bold text-gray-900 line-clamp-1 flex-1 pr-1">{m.name}</span>
                    <span className="text-[10px] font-bold text-gray-500 font-mono bg-brand-sidebar border border-brand-border px-1.5 py-0.5 rounded leading-none shrink-0">
                      {m.totalPoints} pts
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-normal">
                    <span className="font-semibold">Turmas:</span> {m.turmas.join(', ')}
                  </p>
                  <p className="text-[10px] text-gray-400 font-mono mt-1">
                    {m.questions.length} Questões ({m.questions.filter(q => q.type === 'objetiva').length} obj / {m.questions.filter(q => q.type === 'dissertativa').length} diss)
                  </p>
                </div>
                
                <div className="flex items-center justify-end gap-2 mt-3.5 pt-2 border-t border-brand-border" onClick={(e) => e.stopPropagation()}>
                  {deletingId === m.id ? (
                    <div className="flex items-center gap-1.5 bg-red-50 px-2 py-1 rounded border border-red-200">
                      <span className="text-[9px] font-bold text-red-600 uppercase">Excluir?</span>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          setIsDeleting(true);
                          try {
                            await onDeleteMatrix(m.id);
                          } finally {
                            setIsDeleting(false);
                            setDeletingId(null);
                          }
                        }}
                        disabled={isDeleting}
                        className="text-[9px] font-bold text-white bg-red-600 hover:bg-red-700 px-2 py-1 rounded transition cursor-pointer"
                      >
                        Sim
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingId(null);
                        }}
                        className="text-[9px] font-bold text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition cursor-pointer"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoadMatrixIntoForm(m);
                        }}
                        className="text-[10px] font-semibold text-gray-600 hover:text-blue-700 bg-brand-sidebar hover:bg-blue-50 p-1.5 px-2.5 rounded border border-brand-border transition cursor-pointer"
                      >
                        Editar Gabarito
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingId(m.id);
                        }}
                        className="text-[10px] font-semibold text-gray-400 hover:text-red-600 bg-brand-sidebar hover:bg-red-50 p-1.5 rounded border border-brand-border transition cursor-pointer"
                        title="Excluir Gabarito"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
