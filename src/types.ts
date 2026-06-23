export interface QuestionKey {
  number: number;
  type: 'objetiva' | 'dissertativa';
  correctAnswer?: string; // used for objetiva
  criteria?: string;      // used for dissertativa (rubric)
  weight: number;
}

export interface ActivityMatrix {
  id: string;
  name: string;
  turmas: string[];
  totalPoints: number;
  questions: QuestionKey[];
  createdAt: string;
}

export interface QuestionCorrection {
  number: number;
  type: 'objetiva' | 'dissertativa';
  studentResponse: string;
  gabarito: string; // expected answer or criteria
  weight: number;
  score: number;
  status: 'correct' | 'partial' | 'wrong';
  comment: string;
  uncertain?: boolean;
  illegible?: boolean;
}

export interface StudentCorrection {
  id: string;
  studentName: string;
  turma: string;
  date: string;
  finalScore: number;
  totalWeight: number;
  questions: QuestionCorrection[];
  status: 'pending' | 'corrected' | 'error';
  imageUrl?: string;
  isSimulated?: boolean;
  sheetStatus?: 'not_synced' | 'synced' | 'error';
  sheetError?: string;
  createdAt?: string;
}

export interface SheetConfig {
  spreadsheetId: string | null;
  spreadsheetName: string;
}
