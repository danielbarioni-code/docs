import React, { useState } from 'react';
import { StudentCorrection, ActivityMatrix } from '../types';
import { 
  Terminal, 
  ArrowRight, 
  Sparkles, 
  TrendingUp, 
  Users, 
  Award, 
  AlertTriangle,
  ChevronRight,
  Database,
  CheckCircle,
  XCircle,
  Clock,
  HelpCircle,
  Trash2
} from 'lucide-react';

interface QuickConsoleProps {
  corrections: StudentCorrection[];
  activeMatrix: ActivityMatrix | null;
  onShortcutTrigger: (action: string) => void;
  onClearAllHistory: () => void;
  onDeleteCorrection?: (id: string) => void;
  onSelectCorrection?: (correction: StudentCorrection) => void;
}

export default function QuickConsole({
  corrections,
  activeMatrix,
  onShortcutTrigger,
  onClearAllHistory,
  onDeleteCorrection,
  onSelectCorrection,
}: QuickConsoleProps) {
  const [command, setCommand] = useState('');
  const [consoleResult, setConsoleResult] = useState<React.ReactNode | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [confirmingClearAll, setConfirmingClearAll] = useState(false);

  // Core statistical math engine
  const runCommandMath = (cmd: string) => {
    const cleanCmd = cmd.trim().toLowerCase();
    
    if (cleanCmd === 'lista de alunos' || cleanCmd === 'lista') {
      if (corrections.length === 0) {
        setConsoleResult(
          <p className="text-xs text-amber-600 bg-amber-50 border border-amber-100 p-2.5 rounded-lg font-medium">
            Nenhum aluno foi corrigido nesta sessão ainda.
          </p>
        );
        return;
      }
      setConsoleResult(
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs text-left">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider">
                <th className="py-2">Aluno</th>
                <th className="py-2">Turma</th>
                <th className="py-2">Nota Final</th>
                <th className="py-2">Status Planilha</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {corrections.map((c, i) => (
                <tr key={i} className="border-b border-gray-100 font-medium text-gray-700">
                  <td className="py-2 font-bold">{c.studentName}</td>
                  <td className="py-2">{c.turma}</td>
                  <td className="py-2 text-emerald-600 font-bold">{c.finalScore.toLocaleString('pt-BR')} pts</td>
                  <td className="py-2">
                    {c.sheetStatus === 'synced' ? (
                      <span className="bg-emerald-50 text-emerald-700 p-1 px-2 rounded-full font-bold text-[10px]">Sincronizado</span>
                    ) : (
                      <span className="bg-gray-100 text-gray-500 p-1 px-2 rounded-full font-bold text-[10px]">Pendente</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {onDeleteCorrection && (
                      <button
                        onClick={async () => {
                          await onDeleteCorrection(c.id);
                          setConsoleResult(<p className="text-xs text-emerald-600 font-bold">✓ Prova de "{c.studentName}" excluída com sucesso.</p>);
                        }}
                        className="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-gray-800 transition cursor-pointer"
                        title="Excluir Prova"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      return;
    }

    if (cleanCmd === 'média geral' || cleanCmd === 'media') {
      if (corrections.length === 0) {
        setConsoleResult(<p className="text-xs text-gray-500 font-medium">Nenhuma nota para calcular média.</p>);
        return;
      }
      const sum = corrections.reduce((acc, c) => acc + c.finalScore, 0);
      const avg = sum / corrections.length;
      setConsoleResult(
        <div className="bg-emerald-50 border border-emerald-150 p-4 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[10px] text-emerald-800 uppercase font-bold">Média Geral da Sessão</div>
            <div className="text-lg font-black text-emerald-950 mt-1">{avg.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} pontos</div>
            <div className="text-[10px] text-emerald-600 mt-1">Calculado a partir de {corrections.length} alunos corrigidos.</div>
          </div>
          <TrendingUp className="h-10 w-10 text-emerald-500 opacity-30" />
        </div>
      );
      return;
    }

    if (cleanCmd.startsWith('resumo da turma') || cleanCmd.startsWith('resumo')) {
      // Find class name from command, e.g. "resumo da turma 301" -> "301" or "resumo turma A" -> "turma A"
      let className = cleanCmd
        .replace('resumo da turma', '')
        .replace('resumo turma', '')
        .replace('resumo', '')
        .trim()
        .toLowerCase();

      // If no class name was provided, default to the active matrix's first class
      if (!className && activeMatrix && activeMatrix.turmas.length > 0) {
        className = activeMatrix.turmas[0].toLowerCase();
      }

      if (!className) {
        setConsoleResult(
          <p className="text-xs text-red-600 bg-red-50 border border-red-100 p-2.5 rounded-lg font-medium">
            Por favor, especifique qual turma deseja resumir (Ex: "resumo da turma A").
          </p>
        );
        return;
      }

      const classCorrections = corrections.filter(c => c.turma.toLowerCase() === className);
      if (classCorrections.length === 0) {
        setConsoleResult(
          <p className="text-xs text-amber-600 bg-amber-50 border border-amber-100 p-2.5 rounded-lg font-medium">
            Nenhum aluno da turma "{className.toUpperCase()}" foi corrigido ainda.
          </p>
        );
        return;
      }

      const count = classCorrections.length;
      const grades = classCorrections.map(c => c.finalScore);
      const maxGrade = Math.max(...grades);
      const minGrade = Math.min(...grades);
      const sum = grades.reduce((acc, g) => acc + g, 0);
      const average = sum / count;

      // Find highest/lowest grade student names
      const bestStudentObj = classCorrections.find(c => c.finalScore === maxGrade);
      const worstStudentObj = classCorrections.find(c => c.finalScore === minGrade);

      // Define default pass score (e.g., 60% of total points)
      const totalPoints = activeMatrix?.totalPoints || 10;
      const passScore = totalPoints * 0.6;
      const belowAverageCount = classCorrections.filter(c => c.finalScore < passScore).length;

      setConsoleResult(
        <div className="bg-white border border-gray-150 rounded-xl p-4 shadow-sm space-y-4">
          <div className="border-b border-gray-100 pb-2 flex items-center justify-between">
            <h4 className="text-xs font-bold text-gray-900 uppercase">📊 Resumo — Turma {className.toUpperCase()}</h4>
            <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-bold">
              {count} {count === 1 ? 'aluno corrigido' : 'alunos corrigidos'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-emerald-50/50 p-3 rounded-lg border border-emerald-100">
              <span className="text-[10px] text-emerald-800 uppercase font-semibold">Média da Turma</span>
              <div className="text-base font-black text-emerald-950 mt-1">{average.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} / {totalPoints}</div>
            </div>
            <div className="bg-red-50/50 p-3 rounded-lg border border-red-100">
              <span className="text-[10px] text-red-800 uppercase font-semibold">Abaixo da Média (&lt; {passScore.toFixed(1)})</span>
              <div className="text-base font-black text-red-950 mt-1">{belowAverageCount} {belowAverageCount === 1 ? 'aluno' : 'alunos'}</div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs text-gray-600 font-medium">
            <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
              <span>Maior Nota:</span>
              <span className="font-bold text-emerald-700">{maxGrade.toLocaleString('pt-BR')} pts <span className="text-gray-400 font-normal">({bestStudentObj?.studentName})</span></span>
            </div>
            <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
              <span>Menor Nota:</span>
              <span className="font-bold text-red-700">{minGrade.toLocaleString('pt-BR')} pts <span className="text-gray-400 font-normal">({worstStudentObj?.studentName})</span></span>
            </div>
          </div>
        </div>
      );
      return;
    }

    // Direct instructions triggered
    if (cleanCmd === 'próximo' || cleanCmd === 'next') {
      onShortcutTrigger('next');
      setConsoleResult(<p className="text-xs text-emerald-600 font-bold">✓ Formulário de aluno limpo. Insira a próxima prova manuscrita!</p>);
      return;
    }

    if (cleanCmd === 'trocar turma') {
      onShortcutTrigger('change_class');
      setConsoleResult(<p className="text-xs text-emerald-600 font-bold">✓ Turma ativada para troca. Selecione no menu de classe.</p>);
      return;
    }

    if (cleanCmd === 'nova atividade') {
      onShortcutTrigger('new_activity');
      setConsoleResult(<p className="text-xs text-emerald-600 font-bold">✓ Redirecionando para Cadastro de Matriz...</p>);
      return;
    }

    // Default help / not recognized response
    setConsoleResult(
      <div className="text-xs text-gray-500 space-y-1">
        <p className="font-semibold text-red-600">Comando não reconhecido ou sem dados suficientes.</p>
        <p className="text-[10px]">Tente digitar um destes comandos válidos:</p>
        <ul className="list-disc pl-4 text-[10px] space-y-0.5">
          <li><b>próximo</b> - Limpa o formulário para a próxima foto mantendo a turma.</li>
          <li><b>trocar turma</b> - Vai para a seleção de turmas.</li>
          <li><b>nova atividade</b> - Vai para criação de nova matriz.</li>
          <li><b>resumo da turma [Nome]</b> - Exibe médias e notas de uma turma.</li>
          <li><b>média geral</b> - Exibe média acumulada da sessão.</li>
          <li><b>lista de alunos</b> - Mostra a lista de alunos corrigidos.</li>
        </ul>
      </div>
    );
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    runCommandMath(command);
    setCommand('');
  };

  const triggerShortcutBtn = (cmd: string) => {
    // Process local visual math or parent states
    runCommandMath(cmd);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="quick-console-layout">
      
      {/* LEFT COLUMN: Shortcuts and Commands terminal */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center space-x-2 border-b border-gray-100 pb-4 mb-6">
            <Terminal className="h-5 w-5 text-gray-700" />
            <h2 className="text-base font-bold text-gray-900">Console de Comandos Rápidos</h2>
          </div>

          {/* Graphical Quick Shortcut Buttons */}
          <div className="mb-6">
            <div className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-2">Comandos Práticos</div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  triggerShortcutBtn('próximo');
                }}
                className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-emerald-150 transition"
              >
                Próximo Aluno
              </button>
              <button
                onClick={() => {
                  triggerShortcutBtn('trocar turma');
                }}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-gray-200 transition"
              >
                Trocar Turma
              </button>
              <button
                onClick={() => {
                  triggerShortcutBtn('nova atividade');
                }}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-gray-200 transition"
              >
                Nova Atividade
              </button>
              <button
                onClick={() => {
                  triggerShortcutBtn('média geral');
                }}
                className="bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-amber-150 transition"
              >
                Média Geral
              </button>
              <button
                onClick={() => {
                  triggerShortcutBtn('lista de alunos');
                }}
                className="bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-blue-150 transition"
              >
                Ver Alunos Corrigidos
              </button>
              <button
                onClick={() => {
                  triggerShortcutBtn('resumo');
                }}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold py-2 px-3.5 rounded-lg border border-gray-200 transition"
              >
                Ver Estatísticas da Turma
              </button>
            </div>
          </div>

          {/* Interactive Input Form */}
          <form onSubmit={handleCommandSubmit} className="relative mb-6">
            <input
              type="text"
              placeholder="Digite um comando rápido (ex: 'média geral' ou 'resumo da turma A')..."
              value={command}
              onChange={e => setCommand(e.target.value)}
              className="w-full text-xs font-mono border border-gray-200 rounded-xl p-3 pr-10 focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-gray-50 text-gray-800"
            />
            <button
              type="submit"
              className="absolute right-2 top-2 p-1.5 bg-gray-800 hover:bg-gray-950 text-white rounded-lg transition"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* RESULT BOX */}
          {consoleResult && (
            <div className="bg-gray-900 rounded-xl p-4 font-mono text-xs text-gray-200 min-h-[140px] border border-gray-800 shadow-inner">
              <div className="text-[10px] text-gray-500 border-b border-gray-800 pb-1.5 mb-3 flex items-center justify-between">
                <span>Resultado do Console</span>
                <Clock className="h-3 w-3 text-gray-600" />
              </div>
              {consoleResult}
            </div>
          )}
        </div>

        {/* Clear History Panel */}
        {corrections.length > 0 && (
          <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end">
            {confirmingClearAll ? (
              <div className="flex items-center gap-2 bg-red-50 border border-red-250 p-2.5 rounded-xl">
                <span className="text-xs font-bold text-red-600 uppercase">Limpar tudo?</span>
                <button
                  onClick={() => {
                    onClearAllHistory();
                    setConfirmingClearAll(false);
                    setConsoleResult(<p className="text-xs text-emerald-600 font-bold">✓ Todo o histórico da sessão local foi limpo.</p>);
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  Sim, Limpar Tudo
                </button>
                <button
                  onClick={() => setConfirmingClearAll(false)}
                  className="bg-gray-150 hover:bg-gray-200 text-gray-700 text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  Não
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmingClearAll(true)}
                className="text-xs text-red-600 hover:text-white bg-red-50 hover:bg-red-600 px-3.5 py-1.5 rounded-lg border border-red-100 hover:border-red-600 transition font-bold cursor-pointer"
              >
                Limpar Histórico da Sessão
              </button>
            )}
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Quick session numbers (Graded count, active matrix indicator) */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
        <div className="flex items-center space-x-2 border-b border-gray-100 pb-4 mb-6">
          <Sparkles className="h-5 w-5 text-amber-500 animate-spin" />
          <h2 className="text-base font-bold text-gray-900">Histórico de Sessão</h2>
        </div>

        {/* Grid Stats */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-center">
            <Users className="h-5 w-5 text-gray-400 mx-auto mb-1" />
            <div className="text-[9px] uppercase font-bold text-gray-400">Total Alunos</div>
            <div className="text-lg font-black text-gray-800 mt-1">{corrections.length}</div>
          </div>
          <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-center">
            <Award className="h-5 w-5 text-gray-400 mx-auto mb-1" />
            <div className="text-[9px] uppercase font-bold text-gray-400">Gabarito Ativo</div>
            <div className="text-xs font-bold text-gray-800 mt-1 truncate max-w-full">
              {activeMatrix ? activeMatrix.name : 'Nenhum'}
            </div>
          </div>
        </div>

        {/* Activity listing */}
        <h3 className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-2">Últimos Lançados</h3>
        <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
          {corrections.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-6 bg-gray-50 rounded-xl border border-dashed">
              Nenhuma correção efetuada nesta sessão.
            </p>
          ) : (
            corrections.slice().reverse().map((c) => (
              <div 
                key={c.id} 
                onClick={() => onSelectCorrection && onSelectCorrection(c)}
                className="flex items-center justify-between p-2.5 bg-gray-50 hover:bg-blue-50/40 border border-gray-100 hover:border-blue-100 rounded-lg text-xs cursor-pointer transition"
                title="Clique para visualizar o relatório completo e a imagem da prova"
              >
                <div className="truncate max-w-[140px]">
                  <p className="font-bold text-gray-800 truncate">{c.studentName}</p>
                  <p className="text-[10px] text-gray-400">{c.turma} • {c.date}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-emerald-600 bg-white border border-emerald-100 p-1 px-2 rounded-lg">
                    {c.finalScore.toLocaleString('pt-BR')}
                  </span>
                  {c.sheetStatus === 'synced' ? (
                    <CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" title="Planilha atualizada" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" title="Pendente sincronização na planilha" />
                  )}
                  {onDeleteCorrection && (
                    confirmingDeleteId === c.id ? (
                      <div 
                        className="flex items-center gap-1.5 bg-red-50 px-2 py-1 rounded border border-red-200"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[9px] font-bold text-red-600">Excluir?</span>
                        <button
                          onClick={() => {
                            onDeleteCorrection(c.id);
                            setConfirmingDeleteId(null);
                          }}
                          className="bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded hover:bg-red-700 transition cursor-pointer"
                        >
                          Sim
                        </button>
                        <button
                          onClick={() => setConfirmingDeleteId(null)}
                          className="bg-gray-100 text-gray-700 text-[9px] font-bold px-1.5 py-0.5 rounded hover:bg-gray-200 transition cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmingDeleteId(c.id);
                        }}
                        className="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-gray-200 transition cursor-pointer"
                        title="Excluir Prova"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )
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
