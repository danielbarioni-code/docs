# EduCorrect Pro

Corretor automático de provas manuscritas com IA, integrado ao Google Sheets.

## O que faz

- **Correção por IA** — tire uma foto da prova do aluno e o Gemini interpreta a caligrafia, compara com o gabarito e atribui notas por questão
- **Gabaritos configuráveis** — suporte a questões objetivas (múltipla escolha) e dissertativas (correção por critérios/rubrica)
- **Sincronização automática** — notas salvas diretamente em uma planilha do Google Sheets, organizadas por turma e atividade
- **Persistência em nuvem** — dados armazenados no Firebase/Firestore, acessíveis de qualquer dispositivo
- **Ajuste manual** — professor pode revisar e corrigir cada questão individualmente após a correção da IA
- **Relatório imprimível** — boletim formatado por aluno com assinatura do professor e responsável

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| Estilo | Tailwind CSS |
| IA | Google Gemini (via API) |
| Auth + DB | Firebase Auth + Firestore |
| Armazenamento local | IndexedDB (imagens das provas) |
| Integração | Google Sheets API v4 |
| Servidor | Node.js + Express (server.ts) |

## Como rodar localmente

**Pré-requisitos:** Node.js 18+

```bash
# 1. Instale as dependências
npm install

# 2. Configure as variáveis de ambiente
cp .env.example .env.local
# Edite .env.local e adicione sua GEMINI_API_KEY

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

A aplicação estará disponível em `http://localhost:5173`.

## Variáveis de ambiente

| Variável | Descrição |
|----------|-----------|
| `GEMINI_API_KEY` | Chave da API do Google Gemini (obrigatória) |

As configurações do Firebase ficam em `firebase-applet-config.json`.

## Fluxo de uso

1. **Gabarito** — crie uma atividade com as questões e o gabarito oficial
2. **Corrigir** — faça upload ou tire foto da prova de cada aluno
3. **Revisar** — ajuste manualmente qualquer questão se necessário
4. **Sincronizar** — envie a nota para o Google Sheets com um clique
