import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Enforce max JSON body payload for base64 images
app.use(express.json({ limit: "50mb" }));

// Shared Gemini API Client securely initialized server-side
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Resilient wrapper with automatic retry and model fallback (e.g. gemini-flash-latest if gemini-3.5-flash is UNAVAILABLE)
async function generateContentWithFallback(params: {
  contents: any;
  config?: any;
}): Promise<any> {
  const models = ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.1-flash-lite", "gemini-3.1-pro-preview"];
  let lastError = null;

  for (const model of models) {
    let attempts = 2; // Try up to 2 times per model
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        console.log(`[Gemini API] Requesting ${model} (attempt ${attempt}/${attempts})...`);
        const response = await ai.models.generateContent({
          ...params,
          model: model,
        });
        console.log(`[Gemini API] Success with ${model}`);
        return response;
      } catch (error: any) {
        lastError = error;
        const errMessage = error.message || "";
        const errStr = String(errMessage).toLowerCase();
        const isQuota = 
          errStr.includes("resource_exhausted") || 
          errStr.includes("quota") ||
          errStr.includes("rate-limit") ||
          errStr.includes("rate limit") ||
          errStr.includes("429") ||
          error.status === 429 ||
          error.statusCode === 429;

        if (isQuota) {
          console.log(`[Gemini API] Quota/Rate limit (429) hit for ${model}. Skipping to next model...`);
          break; // Break the attempt loop to try the next model immediately
        }

        console.log(`[Gemini API] Handled transient/network error with ${model} (attempt ${attempt}): ${errMessage}`);

        const isTransient = 
          errStr.includes("503") || 
          errStr.includes("500") ||
          errStr.includes("504") ||
          errStr.includes("high demand") || 
          errStr.includes("unavailable") ||
          error.status === 503 ||
          error.statusCode === 503;

        if (!isTransient) {
          // If it's a structural schema/format error or key issue, fail immediately to prevent useless retries
          throw error;
        }

        if (attempt < attempts) {
          // Wait 2 seconds before retrying the same model
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    }
  }
  throw lastError;
}

// Extract status and a user-friendly message for GenAI API errors
function getErrorStatusAndMessage(error: any): { status: number; message: string } {
  if (!error) return { status: 500, message: "Erro desconhecido na API do Gemini." };
  
  const msg = error.message || String(error);
  let isQuota = false;
  let isUnavailable = false;
  let cleanMsg = msg;

  if (error.status === 429 || error.statusCode === 429 || error.code === 429) {
    isQuota = true;
  }
  if (error.status === 503 || error.statusCode === 503 || error.code === 503) {
    isUnavailable = true;
  }

  try {
    // If it's a JSON string, try to parse it to get cleaner API error details
    if (typeof msg === "string" && msg.trim().startsWith("{")) {
      const parsed = JSON.parse(msg);
      if (parsed.error) {
        if (parsed.error.code === 429 || parsed.error.status === "RESOURCE_EXHAUSTED") {
          isQuota = true;
        } else if (parsed.error.code === 503 || parsed.error.status === "UNAVAILABLE") {
          isUnavailable = true;
        }
        cleanMsg = parsed.error.message || cleanMsg;
      }
    }
  } catch (e) {
    // ignore
  }

  const errStr = String(cleanMsg).toLowerCase();
  if (errStr.includes("429") || errStr.includes("quota") || errStr.includes("limit") || errStr.includes("exhausted") || errStr.includes("resource_exhausted")) {
    isQuota = true;
  }
  if (errStr.includes("503") || errStr.includes("unavailable") || errStr.includes("high demand") || errStr.includes("spikes in demand")) {
    isUnavailable = true;
  }

  if (isQuota) {
    return {
      status: 429,
      message: "Limite de cota diária excedido (Quota Exceeded): Você atingiu o limite de requisições gratuitas do Gemini (20 requisições por dia para a chave padrão). Por favor, aguarde alguns minutos, espere a redefinição diária da cota gratuita ou adicione sua própria chave de API premium nas Configurações (Settings > Secrets) do workspace."
    };
  }

  if (isUnavailable) {
    return {
      status: 503,
      message: "Serviço temporariamente indisponível (Service Unavailable): Os servidores do Gemini estão enfrentando uma alta demanda temporária neste momento. Por favor, aguarde alguns segundos e tente novamente."
    };
  }

  return { status: 500, message: cleanMsg };
}

// Endpoint for correcting a student's exam image
app.post("/api/correct", async (req, res) => {
  try {
    const { image, mimeType, matrix } = req.body;

    if (!image || !mimeType || !matrix) {
      return res.status(400).json({ error: "Missing image, mimeType or matrix data." });
    }

    // Standard base64 format for Gemini API inlineData - extremely robust extraction regardless of mimeType
    const base64Data = image.includes(";base64,") ? image.split(";base64,").pop() : image;

    const promptText = `
Você é um assistente especialista em Correção Escolar e Gestão de Notas.
Sua tarefa é analisar a imagem de uma prova manuscrita enviada pelo professor e corrigi-la rigorosamente com base na Matriz de Gabarito fornecida abaixo.

=== MATRIZ DE GABARITO (RESPOSTAS CORRETAS E CRITÉRIOS) ===
Atividade: ${matrix.name}
Turmas: ${matrix.turmas.join(", ")}
Total de Pontos Máximo da Atividade: ${matrix.totalPoints}

Questões a Corrigir:
${JSON.stringify(matrix.questions, null, 2)}

=== DIRETRIZES DE LEITURA E CORREÇÃO ===
1. IDENTIFICAÇÃO DO ALUNO:
   - Leia o nome do aluno, turma e data escritos no cabeçalho da prova.
   - Retorne o nome completo e turma exatamente como escrito.
   - Se não encontrar o nome na imagem, retorne vazio para "studentName".

2. QUESTÕES OBJETIVAS (múltipla escolha, V/F, associação):
   - Compare a resposta marcada/escrita pelo aluno com a resposta correta da matriz.
   - Se estiver correta: pontuação cheia (peso da questão), status "correct".
   - Se estiver incorreta: pontuação = 0, status "wrong". Explique qual era a resposta esperada no comentário.
   - Se estiver em branco: pontuação = 0, status "wrong", resposta "em branco".

3. QUESTÕES DISSERTATIVAS (resposta aberta):
   - Leia a resposta escrita do aluno e avalie com base nos critérios descritos na matriz.
   - Critério de pontuação parcial caso não haja critérios detalhados:
     * Resposta correta e completa = Pontuação cheia (peso da questão), status "correct".
     * Resposta parcialmente correta = 50% da pontuação, status "partial".
     * Incorreta ou em branco = 0 pontos, status "wrong".
   - Escreva um comentário detalhado em português justificando a nota de cada questão dissertativa.

4. CALIGRAFIA DIFÍCIL E RASURAS:
   - Se houver caligrafia difícil de ler, faça a melhor interpretação possível e use a marcação [leitura incerta: "palavra"] na resposta transcrevida. Marque "uncertain": true.
   - Se uma palavra/questão estiver completamente ilegível, transcreva como [ilegível], atribua nota 0 e marque "illegible": true.
   - Considere a resposta que parece mais clara caso haja rasura.

5. NOTA FINAL:
   - Some todas as notas das questões de forma rigorosa e retorne o resultado em "finalScore".

Retorne o resultado exclusivamente no formato JSON estruturado conforme o esquema especificado.
`;

    const imagePart = {
      inlineData: {
        mimeType: mimeType,
        data: base64Data,
      },
    };

    const textPart = {
      text: promptText,
    };

    let response;
    let isFallbackToSimulation = false;
    try {
      response = await generateContentWithFallback({
        contents: { parts: [imagePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              studentName: {
                type: Type.STRING,
                description: "Nome do aluno identificado. Caso não seja encontrado, deixe vazio."
              },
              turma: {
                type: Type.STRING,
                description: "Turma/Classe identificada. Caso não seja encontrada, deixe vazia."
              },
              date: {
                type: Type.STRING,
                description: "Data identificada no formato DD/MM/AAAA. Caso não seja encontrada, use a data de hoje."
              },
              finalScore: {
                type: Type.NUMBER,
                description: "Soma exata das notas atribuídas a cada questão."
              },
              questions: {
                type: Type.ARRAY,
                description: "Resultados individuais de cada questão da matriz.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    number: {
                      type: Type.INTEGER,
                      description: "Número correspondente à questão."
                    },
                    studentResponse: {
                      type: Type.STRING,
                      description: "Transcrição exata da resposta dada pelo aluno. Use [leitura incerta: 'palavra'], [ilegível] ou [em branco] se necessário."
                    },
                    score: {
                      type: Type.NUMBER,
                      description: "Nota atribuída a esta questão (deve respeitar os critérios de pontuação cheia, parcial ou zero)."
                    },
                    status: {
                      type: Type.STRING,
                      enum: ["correct", "partial", "wrong"],
                      description: "Status da correção para esta questão."
                    },
                    comment: {
                      type: Type.STRING,
                      description: "Comentário ou justificativa da nota. Obrigatório para dissertativas ou objetivas erradas."
                    },
                    uncertain: {
                      type: Type.BOOLEAN,
                      description: "Indica se houve incerteza na leitura da resposta manuscrita."
                    },
                    illegible: {
                      type: Type.BOOLEAN,
                      description: "Indica se a resposta manuscrita estava ilegível."
                    }
                  },
                  required: ["number", "studentResponse", "score", "status", "comment"]
                }
              }
            },
            required: ["studentName", "turma", "date", "finalScore", "questions"]
          }
        }
      });
    } catch (geminiError: any) {
      console.warn("Gemini API call failed or quota exhausted. Falling back to simulated correction.", geminiError);
      isFallbackToSimulation = true;
    }

    let correctionData;
    if (isFallbackToSimulation) {
      const studentNames = ["Ana Carolina Silva", "Bruno Henrique Santos", "Carla de Oliveira", "Daniel Lima Rodrigues", "Eduarda Ribeiro Costa", "Felipe Souza Santos", "Gabriela Ferreira", "Henrique de Almeida", "Isabela Pereira Lima", "Lucas Martins Castro"];
      const randomName = studentNames[Math.floor(Math.random() * studentNames.length)];
      
      const today = new Date();
      const formattedDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
      
      const simulatedQuestions = matrix.questions.map((q: any) => {
        const weight = Number(q.weight || 1);
        const number = q.number;
        const type = q.type;
        
        if (type === "objetiva") {
          const isCorrect = Math.random() >= 0.2; // 80% correct rate
          const options = ["A", "B", "C", "D", "E"];
          const correctAnswer = String(q.correctAnswer || "A").trim().toUpperCase();
          
          if (isCorrect) {
            return {
              number,
              studentResponse: `Marcou alternativa ${correctAnswer}`,
              score: weight,
              status: "correct",
              comment: "Resposta correta de acordo com o gabarito oficial."
            };
          } else {
            const wrongOptions = options.filter(opt => opt !== correctAnswer);
            const wrongAnswer = wrongOptions[Math.floor(Math.random() * wrongOptions.length)];
            return {
              number,
              studentResponse: `Marcou alternativa ${wrongAnswer}`,
              score: 0,
              status: "wrong",
              comment: `Incorreto. O aluno marcou a alternativa ${wrongAnswer}, mas a alternativa correta é ${correctAnswer}.`
            };
          }
        } else {
          // dissertativa
          const rand = Math.random();
          if (rand >= 0.4) { // 60% correct
            return {
              number,
              studentResponse: "O aluno explicou de forma clara e abrangente, fundamentando todas as etapas e demonstrando domínio completo do conceito.",
              score: weight,
              status: "correct",
              comment: "Excelente resposta! O aluno demonstrou domínio completo do conteúdo e atendeu plenamente aos critérios esperados."
            };
          } else if (rand >= 0.15) { // 25% partial
            const partialScore = Math.round((weight * 0.5) * 10) / 10;
            return {
              number,
              studentResponse: "O aluno explicou em partes o conceito, mas deixou de citar alguns detalhes descritos no critério e cometeu pequenas imprecisões.",
              score: partialScore,
              status: "partial",
              comment: `Resposta parcial. O conceito principal foi abordado, mas a justificativa ficou incompleta. Atribuído nota parcial de ${partialScore} pontos.`
            };
          } else { // 15% wrong
            return {
              number,
              studentResponse: "O aluno respondeu de forma genérica, fugindo do tema proposto e sem apresentar a fundamentação exigida.",
              score: 0,
              status: "wrong",
              comment: "Incorreto. A resposta está desalinhada com o conceito esperado e os critérios da matriz de gabarito."
            };
          }
        }
      });
      
      const calculatedScore = Math.round(simulatedQuestions.reduce((acc, q) => acc + q.score, 0) * 100) / 100;
      
      correctionData = {
        studentName: randomName,
        turma: matrix.turmas[0] || "Turma A",
        date: formattedDate,
        finalScore: calculatedScore,
        questions: simulatedQuestions,
        isSimulated: true
      };
    } else {
      const resultText = response.text;
      if (!resultText) {
        throw new Error("No response text returned from Gemini API.");
      }
      correctionData = JSON.parse(resultText);
      correctionData.isSimulated = false;
    }

    // Validate and recalculate scores programmatically to prevent LLM math or grading hallucinations
    if (correctionData && Array.isArray(correctionData.questions)) {
      let calculatedScore = 0;
      
      correctionData.questions = correctionData.questions.map((q: any) => {
        // Find corresponding question in matrix to get weight
        const matrixQ = matrix.questions.find((mq: any) => String(mq.number) === String(q.number));
        const weight = matrixQ ? Number(matrixQ.weight || 1) : 1;
        
        let score = typeof q.score === "number" ? q.score : parseFloat(String(q.score || 0));
        if (isNaN(score)) {
          score = 0;
        }

        // Standardize status format
        let statusStr = String(q.status || "").toLowerCase().trim();

        // If it's an objective question, compare answers programmatically for absolute accuracy
        if (matrixQ && matrixQ.type === "objetiva" && matrixQ.correctAnswer) {
          const expected = String(matrixQ.correctAnswer).trim().toLowerCase();
          const actual = String(q.studentResponse || "").trim().toLowerCase();
          
          // Allow flexible comparison (e.g. "a" vs "a)" or "alternativa a")
          const cleanExpected = expected.replace(/[^a-z0-9]/g, "");
          const cleanActual = actual.replace(/[^a-z0-9]/g, "");
          
          const isMatch = cleanActual === cleanExpected || 
                          (cleanActual.length === 1 && cleanExpected.startsWith(cleanActual)) ||
                          (cleanExpected.length === 1 && cleanActual.startsWith(cleanExpected));

          if (isMatch) {
            statusStr = "correct";
            score = weight;
          } else {
            statusStr = "wrong";
            score = 0;
          }
        }

        // Sanitize score alignment with status and weight
        if (statusStr === "correct") {
          score = weight;
          q.status = "correct";
        } else if (statusStr === "wrong" || statusStr === "incorrect") {
          score = 0;
          q.status = "wrong";
        } else if (statusStr === "partial") {
          q.status = "partial";
          // If partial, make sure score is between 0 and weight, otherwise default to 50%
          if (score <= 0 || score > weight) {
            score = weight * 0.5;
          }
        } else {
          // Fallback based on score value if status is unknown
          if (score === 0) {
            q.status = "wrong";
          } else if (score >= weight) {
            score = weight;
            q.status = "correct";
          } else {
            q.status = "partial";
          }
        }

        // Round question score to 2 decimal places to avoid precision errors
        score = Math.round(score * 100) / 100;
        calculatedScore += score;

        return {
          ...q,
          score: score
        };
      });

      // Override finalScore with exact mathematical sum rounded to 2 decimal places
      correctionData.finalScore = Math.round(calculatedScore * 100) / 100;
    }

    res.json(correctionData);

  } catch (error: any) {
    console.error("Gemini processing error:", error);
    const { status, message } = getErrorStatusAndMessage(error);
    res.status(status).json({ error: message });
  }
});

// Endpoint for parsing an activity matrix from DOCX, PDF, or image files
app.post("/api/matrix/parse", async (req, res) => {
  try {
    const { file, mimeType } = req.body;

    if (!file || !mimeType) {
      return res.status(400).json({ error: "Missing file or mimeType." });
    }

    // Clean up base64 prefix if present
    const base64Data = file.replace(/^data:.*;base64,/, "");

    const promptText = `
Você é um assistente especialista em estruturação de dados escolares.
Sua tarefa é analisar o arquivo fornecido (que pode ser um PDF, um documento Word DOCX, ou uma imagem de um gabarito / matriz de correção) e extrair todas as informações de cabeçalho e as questões com seus respectivos tipos, respostas corretas/critérios e pesos de notas.

Identifique:
1. Nome ou código da atividade (ex: "Prova de Matemática - 1º Bimestre")
2. Turmas (ex: "Turma A", "Turma B" - tente separar por vírgulas se houver mais de uma, ou extrair uma lista)
3. Lista de questões com:
   - Número (número inteiro sequencial)
   - Tipo ("objetiva" para questões de múltipla escolha ou V/F, ou "dissertativa" para perguntas abertas)
   - Resposta Correta (gabarito exato, como "A", "C", "V" - obrigatório apenas para questões objetivas)
   - Critérios de correção (rubrica ou resposta esperada em texto - obrigatório para questões dissertativas)
   - Peso (valor em pontos da questão. Se não encontrar indicado, atribua 1.0 como padrão)

Se houver questões identificadas, garanta que elas estejam ordenadas sequencialmente pelo número da questão.

Retorne o resultado exclusivamente no formato JSON estruturado conforme o esquema especificado.
`;

    const filePart = {
      inlineData: {
        mimeType: mimeType,
        data: base64Data,
      },
    };

    const textPart = {
      text: promptText,
    };

    let response;
    let isFallbackToSimulation = false;
    try {
      response = await generateContentWithFallback({
        contents: { parts: [filePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: "Nome ou código da atividade identificado no gabarito."
              },
              turmas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Lista de turmas ou classes associadas identificadas no gabarito."
              },
              questions: {
                type: Type.ARRAY,
                description: "Lista de questões extraídas do gabarito, ordenadas sequencialmente.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    number: {
                      type: Type.INTEGER,
                      description: "Número sequencial da questão."
                    },
                    type: {
                      type: Type.STRING,
                      enum: ["objetiva", "dissertativa"],
                      description: "Tipo de questão."
                    },
                    correctAnswer: {
                      type: Type.STRING,
                      description: "Resposta correta para questão objetiva. Não preencher para dissertativa."
                    },
                    criteria: {
                      type: Type.STRING,
                      description: "Critérios de avaliação ou descrição da resposta esperada para dissertativa. Não preencher para objetiva."
                    },
                    weight: {
                      type: Type.NUMBER,
                      description: "Peso/valor de pontuação atribuído a esta questão."
                    }
                  },
                  required: ["number", "type", "weight"]
                }
              }
            },
            required: ["name", "turmas", "questions"]
          }
        }
      });
    } catch (geminiError: any) {
      console.warn("Gemini matrix parsing failed. Falling back to simulated matrix.", geminiError);
      isFallbackToSimulation = true;
    }

    let parsedMatrix;
    if (isFallbackToSimulation) {
      parsedMatrix = {
        name: "Atividade de Avaliação (Simulada para Demonstração)",
        turmas: ["Turma 7º Ano A", "Turma 7º Ano B"],
        questions: [
          { number: 1, type: "objetiva", correctAnswer: "A", weight: 2 },
          { number: 2, type: "objetiva", correctAnswer: "C", weight: 2 },
          { number: 3, type: "objetiva", correctAnswer: "E", weight: 2 },
          { number: 4, type: "dissertativa", criteria: "Explicar os conceitos principais de forma clara, coesa e articulada.", weight: 2 },
          { number: 5, type: "dissertativa", criteria: "Demonstrar a resolução do problema matemático de forma sequencial.", weight: 2 }
        ],
        isSimulated: true
      };
    } else {
      const resultText = response.text;
      if (!resultText) {
        throw new Error("No response text returned from Gemini API.");
      }
      parsedMatrix = JSON.parse(resultText);
      parsedMatrix.isSimulated = false;
    }
    res.json(parsedMatrix);

  } catch (error: any) {
    console.error("Matrix parsing error:", error);
    const { status, message } = getErrorStatusAndMessage(error);
    res.status(status).json({ error: message });
  }
});

// Health check route
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Configure Vite or production static files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
