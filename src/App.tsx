import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  getDocs, 
  addDoc, 
  doc, 
  setDoc, 
  getDoc, 
  deleteDoc 
} from 'firebase/firestore';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  db, 
  getCachedToken,
  OperationType, 
  handleFirestoreError 
} from './lib/firebase';
import { 
  searchSpreadsheet, 
  createSpreadsheet, 
  updateStudentGrade,
  extractSpreadsheetId,
  initializeMatrixSheets,
  appendOrUpdateStudentGradeInMatrixTab
} from './lib/sheets';
import { ActivityMatrix, StudentCorrection, SheetConfig } from './types';
import Navbar from './components/Navbar';
import { saveImage, loadImage, deleteImage, clearAllImages } from './lib/imageDb';
import { compressImageBase64 } from './lib/imageCompress';
import MatrixSetup from './components/MatrixSetup';
import GradingDesk from './components/GradingDesk';
import QuickConsole from './components/QuickConsole';

// Icons for App Layout Tabs
import { ClipboardCheck, FileCheck2, Terminal, HelpCircle, FileSpreadsheet } from 'lucide-react';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // App Data State
  const [savedMatrices, setSavedMatrices] = useState<ActivityMatrix[]>([]);
  const [activeMatrix, setActiveMatrix] = useState<ActivityMatrix | null>(null);
  const [corrections, setCorrections] = useState<StudentCorrection[]>([]);
  const [currentCorrection, setCurrentCorrection] = useState<StudentCorrection | null>(null);

  // Sheets Config State
  const [sheetConfig, setSheetConfig] = useState<SheetConfig>({
    spreadsheetId: null,
    spreadsheetName: 'Nenhuma Conectada',
  });
  const [isSheetsLoading, setIsSheetsLoading] = useState(false);

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<'matriz' | 'correcao' | 'console'>('matriz');

  // Initialize Auth listener on mount
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setIsAuthChecking(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setIsAuthChecking(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Sync / Load data from Firestore when User gets authenticated
  useEffect(() => {
    if (user) {
      loadUserData();
    } else {
      // Clear data states when logged out
      setSavedMatrices([]);
      setActiveMatrix(null);
      setCorrections([]);
      setCurrentCorrection(null);
      setSheetConfig({ spreadsheetId: null, spreadsheetName: 'Nenhuma Conectada' });
    }
  }, [user]);

  // Load matrices, corrections, and spreadsheet ID from Firestore DB (Durable Cloud Persistence)
  const loadUserData = async () => {
    if (!user) return;

    try {
      // 1. Load Matrices (Gabaritos)
      const matricesPath = 'matrices';
      const mQuery = query(
        collection(db, matricesPath),
        where('userId', '==', user.uid)
      );
      const mSnapshot = await getDocs(mQuery);
      const loadedMatrices: ActivityMatrix[] = mSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ActivityMatrix[];
      
      // Sort in-memory to avoid composite index requirements
      loadedMatrices.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      setSavedMatrices(loadedMatrices);
      if (loadedMatrices.length > 0) {
        setActiveMatrix(loadedMatrices[0]); // Default to the newest matrix
      }

      // 2. Load Corrections history
      const correctionsPath = 'corrections';
      const cQuery = query(
        collection(db, correctionsPath),
        where('userId', '==', user.uid)
      );
      const cSnapshot = await getDocs(cQuery);
      const loadedCorrections: StudentCorrection[] = await Promise.all(
        cSnapshot.docs.map(async (doc) => {
          const data = doc.data();
          const localImage = await loadImage(doc.id);
          return {
            id: doc.id,
            ...data,
            imageUrl: localImage || data.imageUrl
          } as StudentCorrection;
        })
      );

      // Sort in-memory
      loadedCorrections.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      setCorrections(loadedCorrections);

      // 3. Load user config (Google Sheets IDs)
      const configDocRef = doc(db, 'userConfigs', user.uid);
      const configDoc = await getDoc(configDocRef);
      if (configDoc.exists()) {
        const data = configDoc.data();
        if (data.spreadsheetId) {
          setSheetConfig({
            spreadsheetId: data.spreadsheetId,
            spreadsheetName: data.spreadsheetName || 'Correção Escolar e Gestão de Notas',
          });
        }
      }
    } catch (err) {
      console.error('Error loading cloud persistent user data:', err);
    }
  };

  // Automatically find or query for an existing spreadsheet in Drive on first run
  const autoFindSpreadsheet = async () => {
    const currentToken = getCachedToken();
    if (!currentToken) return;

    setIsSheetsLoading(true);
    try {
      const existingSheet = await searchSpreadsheet(currentToken);
      if (existingSheet && user) {
        setSheetConfig({
          spreadsheetId: existingSheet.id,
          spreadsheetName: existingSheet.name,
        });
        // Persist to Cloud Firestore
        await setDoc(doc(db, 'userConfigs', user.uid), {
          spreadsheetId: existingSheet.id,
          spreadsheetName: existingSheet.name,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('Failed to auto-find spreadsheet:', err);
    } finally {
      setIsSheetsLoading(false);
    }
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
      }
    } catch (err) {
      console.error('Login failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setToken(null);
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  // Create a new Spreadsheet in user's Drive
  const handleCreateNewSpreadsheet = async () => {
    const currentToken = getCachedToken() || token;
    if (!currentToken) {
      alert('Sua sessão expirou. Faça login novamente.');
      return;
    }

    setIsSheetsLoading(true);
    try {
      const newSheet = await createSpreadsheet(currentToken);
      setSheetConfig({
        spreadsheetId: newSheet.id,
        spreadsheetName: newSheet.name,
      });

      if (user) {
        // Persist Config to Cloud Firestore
        await setDoc(doc(db, 'userConfigs', user.uid), {
          spreadsheetId: newSheet.id,
          spreadsheetName: newSheet.name,
          updatedAt: new Date().toISOString(),
        });
      }
      alert('Planilha "Correção Escolar e Gestão de Notas" criada com sucesso no seu Google Drive!');
    } catch (err: any) {
      alert('Erro ao criar planilha: ' + err.message);
    } finally {
      setIsSheetsLoading(false);
    }
  };

  // Connect spreadsheet using a manual ID
  const handleConnectSpreadsheetById = async () => {
    const currentToken = getCachedToken() || token;
    if (!currentToken) {
      alert('Sua sessão no Google expirou. Por favor, faça login novamente para vincular a planilha.');
      return;
    }

    const userInput = prompt('Insira o ID de 44 caracteres ou o LINK/URL completo da planilha do Google Sheets:');
    if (!userInput) return;

    const id = extractSpreadsheetId(userInput);
    if (!id || id.length < 20) {
      alert('ID ou Link de planilha inválido. Por favor, insira um ID de 44 caracteres ou um LINK válido do Google Sheets.');
      return;
    }
    if (user) {
      setIsSheetsLoading(true);
      try {
        setSheetConfig({
          spreadsheetId: id,
          spreadsheetName: 'Planilha Ativa de Notas',
        });
        await setDoc(doc(db, 'userConfigs', user.uid), {
          spreadsheetId: id,
          spreadsheetName: 'Planilha Ativa de Notas',
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        if (activeMatrix) {
          await initializeMatrixSheets(currentToken, id, {
            name: activeMatrix.name,
            turmas: activeMatrix.turmas,
            totalPoints: activeMatrix.totalPoints,
          });
          alert(`Planilha vinculada com sucesso!\nConfiguramos as abas correspondentes para as turmas da atividade "${activeMatrix.name}":\n${activeMatrix.turmas.join(', ')}`);
        } else {
          alert('Planilha vinculada com sucesso!');
        }
      } catch (err: any) {
        alert('Erro ao vincular planilha: ' + err.message);
      } finally {
        setIsSheetsLoading(false);
      }
    }
  };

  const loadMatrixSheetSetup = async (matrix: ActivityMatrix) => {
    const currentToken = getCachedToken() || token;
    if (!currentToken) {
      alert('Sua sessão no Google expirou. Por favor, faça login novamente para vincular a planilha.');
      return false;
    }

    const promptMessage = `Selecione a planilha para a atividade "${matrix.name}".\n\nInsira o ID de 44 caracteres ou o LINK/URL completo da planilha do Google Sheets:`;
    const defaultVal = sheetConfig.spreadsheetId || '';
    const userInput = prompt(promptMessage, defaultVal);

    if (userInput === null) {
      alert('Operação cancelada. A planilha não foi vinculada para esta atividade.');
      return false;
    }

    const cleanedId = extractSpreadsheetId(userInput);
    if (!cleanedId || cleanedId.length < 20) {
      alert('ID ou Link de planilha inválido. Por favor, vincule uma planilha válida.');
      return false;
    }

    setIsSheetsLoading(true);
    try {
      if (user) {
        await setDoc(doc(db, 'userConfigs', user.uid), {
          spreadsheetId: cleanedId,
          spreadsheetName: 'Planilha Ativa de Notas',
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }

      setSheetConfig({
        spreadsheetId: cleanedId,
        spreadsheetName: 'Planilha Ativa de Notas',
      });

      // Automatically create/verify the tab for each class of this matrix
      await initializeMatrixSheets(currentToken, cleanedId, {
        name: matrix.name,
        turmas: matrix.turmas,
        totalPoints: matrix.totalPoints,
      });

      alert(`Planilha vinculada com sucesso!\nVerificamos e configuramos as abas correspondentes para as turmas:\n${matrix.turmas.join(', ')}`);
      return true;
    } catch (err: any) {
      console.error('Failed to initialize sheets for matrix:', err);
      alert(`Erro ao carregar a planilha: ${err.message || err}. Certifique-se de que o link/ID está correto e que sua conta Google possui permissão de edição.`);
      return false;
    } finally {
      setIsSheetsLoading(false);
    }
  };

  const handleSelectMatrix = async (matrix: ActivityMatrix) => {
    setActiveMatrix(matrix);
    await loadMatrixSheetSetup(matrix);
  };

  // Create & save a new matrix (gabarito) to Firestore DB
  const handleSaveMatrix = async (matrixInput: Omit<ActivityMatrix, 'id' | 'createdAt'>) => {
    if (!user) return;

    const path = 'matrices';
    try {
      const newMatrixDoc = {
        ...matrixInput,
        userId: user.uid,
        createdAt: new Date().toISOString(),
      };

      const docRef = await addDoc(collection(db, path), newMatrixDoc);
      const finalMatrix: ActivityMatrix = {
        id: docRef.id,
        ...newMatrixDoc
      };

      setSavedMatrices(prev => [finalMatrix, ...prev]);
      setActiveMatrix(finalMatrix);
      // Auto switch tabs to grading desk so they can start scanning exams!
      setActiveTab('correcao');

      // Trigger the Google Sheets pairing right after creation
      await loadMatrixSheetSetup(finalMatrix);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  // Delete a matrix
  const handleDeleteMatrix = async (matrixId: string) => {
    if (!user) return;
    const path = `matrices/${matrixId}`;
    try {
      await deleteDoc(doc(db, 'matrices', matrixId));
      setSavedMatrices(prev => prev.filter(m => m.id !== matrixId));
      if (activeMatrix?.id === matrixId) {
        setActiveMatrix(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Delete an individual correction (prova)
  const handleDeleteCorrection = async (correctionId: string) => {
    if (!user) return;
    const path = `corrections/${correctionId}`;
    try {
      await deleteDoc(doc(db, 'corrections', correctionId));
      await deleteImage(correctionId);
      setCorrections(prev => prev.filter(c => c.id !== correctionId));
      if (currentCorrection?.id === correctionId) {
        setCurrentCorrection(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Execute on exam grading complete
  const handleGradingComplete = async (correction: StudentCorrection) => {
    if (!user) return;

    if (!correction.id) {
      setCurrentCorrection(null);
      return;
    }

    const path = 'corrections';
    try {
      // Save full base64 image to local IndexedDB to avoid Firestore size limit
      if (correction.imageUrl && correction.imageUrl.startsWith('data:')) {
        await saveImage(correction.id, correction.imageUrl);
      }

      // Save correction to local states
      setCurrentCorrection(correction);
      setCorrections(prev => [correction, ...prev]);

      // Compress image for safe Firestore cloud persistence (max width 750px, quality 0.4 keeps it around ~30-50KB)
      let cloudImageUrl = correction.imageUrl;
      if (correction.imageUrl && correction.imageUrl.startsWith('data:')) {
        try {
          cloudImageUrl = await compressImageBase64(correction.imageUrl, 750, 0.4);
        } catch (compressErr) {
          console.warn('Could not compress image for cloud backup, falling back to empty cloud url:', compressErr);
          cloudImageUrl = undefined; // safety fallback
        }
      }

      // Save to cloud Firestore DB for persistent access
      const cloudCorrection = {
        ...correction,
        imageUrl: cloudImageUrl,
        matrixId: activeMatrix?.id || '',
        userId: user.uid,
        createdAt: new Date().toISOString(),
      };
      
      await setDoc(doc(db, path, correction.id), cloudCorrection);

    } catch (err) {
      console.error('Error saving correction to Firestore:', err);
    }
  };

  // Update an existing correction with manual user overrides
  const handleUpdateCorrection = async (updatedCorrection: StudentCorrection) => {
    if (!user) return;
    try {
      if (updatedCorrection.imageUrl && updatedCorrection.imageUrl.startsWith('data:')) {
        await saveImage(updatedCorrection.id, updatedCorrection.imageUrl);
      }

      setCurrentCorrection(updatedCorrection);
      setCorrections(prev => prev.map(c => c.id === updatedCorrection.id ? updatedCorrection : c));

      // Compress image for safe Firestore cloud persistence
      let cloudImageUrl = updatedCorrection.imageUrl;
      if (updatedCorrection.imageUrl && updatedCorrection.imageUrl.startsWith('data:')) {
        try {
          cloudImageUrl = await compressImageBase64(updatedCorrection.imageUrl, 750, 0.4);
        } catch (compressErr) {
          console.warn('Could not compress image for cloud update:', compressErr);
          cloudImageUrl = undefined;
        }
      }

      // Save to cloud Firestore DB for persistence
      const cloudCorrection = {
        ...updatedCorrection,
        imageUrl: cloudImageUrl,
        matrixId: activeMatrix?.id || '',
        userId: user.uid,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'corrections', updatedCorrection.id), cloudCorrection, { merge: true });
    } catch (err) {
      console.error('Error updating correction in Firestore:', err);
    }
  };

  // Synchronize grade to Google Sheets spreadsheet
  const handleSyncGradeWithSheets = async (correction: StudentCorrection) => {
    const currentToken = getCachedToken() || token;
    if (!currentToken) {
      alert('Sua sessão expirou. Faça login no Google para sincronizar as notas.');
      return;
    }

    if (!sheetConfig.spreadsheetId) {
      alert('Nenhuma planilha de notas conectada. Por favor, conecte uma planilha existente já formatada clicando em "Vincular Planilha" no cabeçalho antes de sincronizar.');
      return;
    }

    setIsSheetsLoading(true);
    try {
      // Call custom function to append or update in the corresponding matrix tab
      const syncResult = await appendOrUpdateStudentGradeInMatrixTab(
        currentToken,
        sheetConfig.spreadsheetId,
        activeMatrix?.name || 'Atividade Sem Nome',
        correction.turma,
        correction.studentName,
        correction.finalScore
      );

      // Update local states
      const updatedCorrection: StudentCorrection = {
        ...correction,
        sheetStatus: 'synced'
      };

      if (currentCorrection?.id === correction.id) {
        setCurrentCorrection(updatedCorrection);
      }

      setCorrections(prev => prev.map(c => c.id === correction.id ? updatedCorrection : c));

      // Sync updated sheetStatus to Cloud Firestore
      if (user) {
        await setDoc(doc(db, 'corrections', correction.id), {
          userId: user.uid,
          sheetStatus: 'synced',
          sheetSyncDetail: syncResult
        }, { merge: true });
      }

      console.log(`Successfully synced score of ${correction.studentName} into Sheet Tab! Row: ${syncResult.rowNumber}`);

    } catch (err: any) {
      console.error('Failed to sync grade with Sheets:', err);
      alert('Sincronização da Planilha Falhou: ' + err.message);

      const errorCorrection: StudentCorrection = {
        ...correction,
        sheetStatus: 'error',
        sheetError: err.message
      };
      if (currentCorrection?.id === correction.id) {
        setCurrentCorrection(errorCorrection);
      }
      setCorrections(prev => prev.map(c => c.id === correction.id ? errorCorrection : c));
    } finally {
      setIsSheetsLoading(false);
    }
  };

  // Clear local history of session
  const handleClearAllHistory = async () => {
    if (!user) return;
    try {
      // Clear local states
      setCorrections([]);
      setCurrentCorrection(null);

      // Delete corrections documents from Cloud DB for this user
      const correctionsPath = 'corrections';
      const cQuery = query(
        collection(db, correctionsPath),
        where('userId', '==', user.uid)
      );
      const cSnapshot = await getDocs(cQuery);
      for (const d of cSnapshot.docs) {
        await deleteDoc(doc(db, correctionsPath, d.id));
      }
      await clearAllImages();
    } catch (err) {
      console.error('Error clearing corrections history:', err);
    }
  };

  // Handle callback triggers from Quick Console console shortcuts
  const handleShortcutCallback = (action: string) => {
    if (action === 'next') {
      // Clears the student input details & image preview for fast batch scanning
      setCurrentCorrection(null);
    } else if (action === 'change_class') {
      setActiveTab('correcao');
    } else if (action === 'new_activity') {
      setActiveTab('matriz');
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col font-sans" id="app-root">
      
      {/* 1. App Header/Navbar */}
      <Navbar
        user={user}
        onLogin={handleLogin}
        onLogout={handleLogout}
        isLoggingIn={isLoggingIn}
        spreadsheetId={sheetConfig.spreadsheetId}
        spreadsheetName={sheetConfig.spreadsheetName}
        onConnectSpreadsheet={handleConnectSpreadsheetById}
        isSheetsLoading={isSheetsLoading}
      />

      {/* 2. Authentication Block Out Cover */}
      {isAuthChecking ? (
        <main className="flex-1 flex flex-col justify-center items-center">
          <div className="animate-spin text-blue-600 h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
        </main>
      ) : !user ? (
        <main className="flex-1 max-w-lg mx-auto flex flex-col justify-center items-center px-4 py-16 text-center">
          <div className="bg-blue-600 text-white p-4 rounded-xl mb-6 shadow-md flex items-center justify-center">
            <ClipboardCheck className="h-10 w-10 animate-pulse" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">EduCorrect <span className="text-blue-600 italic font-bold">Pro</span></h2>
          <p className="text-xs text-gray-500 mt-2 max-w-sm leading-relaxed">
            Cadastre seus gabaritos, efetue a correção instantânea de provas manuscritas de alunos usando inteligência artificial e sincronize todas as notas automaticamente no seu Google Sheets.
          </p>

          <div className="sleek-card p-6 w-full mt-8">
            <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Conecte sua conta de Professor</h3>
            <p className="text-[10px] text-gray-400 mt-1">Requer permissão de acesso ao Google Drive e Google Sheets para sincronizar as planilhas de notas.</p>
            
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button font-sans w-full mt-6"
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    <path fill="none" d="M0 0h48v48H0z"></path>
                  </svg>
                </div>
                <span className="gsi-material-button-contents font-sans text-xs font-semibold">Fazer Login com o Google</span>
              </div>
            </button>
          </div>
        </main>
      ) : (
        /* 3. Main Dashboard Layout */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          
          {/* Tab Navigation Menu */}
          <div className="flex border-b border-brand-border mb-8" id="tab-navigation">
            <button
              onClick={() => setActiveTab('matriz')}
              className={`flex items-center gap-2 py-3.5 px-5 text-xs font-semibold border-b-2 transition ${
                activeTab === 'matriz'
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              1. Gabarito da Atividade
            </button>
            <button
              onClick={() => setActiveTab('correcao')}
              className={`flex items-center gap-2 py-3.5 px-5 text-xs font-semibold border-b-2 transition ${
                activeTab === 'correcao'
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <FileCheck2 className="h-4 w-4" />
              2. Corrigir por Aluno
            </button>
            <button
              onClick={() => setActiveTab('console')}
              className={`flex items-center gap-2 py-3.5 px-5 text-xs font-semibold border-b-2 transition ${
                activeTab === 'console'
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Terminal className="h-4 w-4" />
              3. Comandos & Relatórios
            </button>
          </div>

          {/* Connected Sheets Missing Callout Alert */}
          {!sheetConfig.spreadsheetId && (
            <div className="mb-6 bg-amber-50 border border-amber-200 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-amber-900">Google Sheets não conectado</h4>
                  <p className="text-[10px] text-amber-700 mt-0.5">Vincule uma planilha existente já formatada para registrar automaticamente as notas de seus alunos.</p>
                </div>
              </div>
              <div className="flex gap-2 self-end sm:self-auto">
                <button
                  onClick={handleConnectSpreadsheetById}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold px-3.5 py-2 rounded-lg transition shrink-0"
                >
                  Vincular Planilha Existente
                </button>
              </div>
            </div>
          )}

          {/* Active Tab Contents routing */}
          {activeTab === 'matriz' && (
            <MatrixSetup
              savedMatrices={savedMatrices}
              activeMatrix={activeMatrix}
              onSaveMatrix={handleSaveMatrix}
              onSelectMatrix={handleSelectMatrix}
              onDeleteMatrix={handleDeleteMatrix}
            />
          )}

          {activeTab === 'correcao' && (
            <GradingDesk
              activeMatrix={activeMatrix}
              currentCorrection={currentCorrection}
              onGradingComplete={handleGradingComplete}
              onSyncWithSheets={handleSyncGradeWithSheets}
              isSyncingSheets={isSheetsLoading}
              onUpdateCorrection={handleUpdateCorrection}
              onDeleteCorrection={handleDeleteCorrection}
            />
          )}

          {activeTab === 'console' && (
            <QuickConsole
              corrections={corrections}
              activeMatrix={activeMatrix}
              onShortcutTrigger={handleShortcutCallback}
              onClearAllHistory={handleClearAllHistory}
              onDeleteCorrection={handleDeleteCorrection}
              onSelectCorrection={(c) => {
                setCurrentCorrection(c);
                setActiveTab('correcao');
              }}
            />
          )}

        </main>
      )}

      {/* 4. Footer */}
      <footer className="bg-white border-t border-brand-border py-6 text-center mt-auto">
        <p className="text-[10px] text-gray-400 font-mono">
          EduCorrect Pro • Desenvolvido com Gemini & Firebase
        </p>
      </footer>

    </div>
  );
}
