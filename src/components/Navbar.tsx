import React from 'react';
import { User } from 'firebase/auth';
import { 
  GraduationCap, 
  LogOut, 
  Database, 
  FileSpreadsheet, 
  Link2, 
  CheckCircle2, 
  Loader2 
} from 'lucide-react';

interface NavbarProps {
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
  isLoggingIn: boolean;
  spreadsheetId: string | null;
  spreadsheetName: string;
  onConnectSpreadsheet: () => void;
  isSheetsLoading: boolean;
}

export default function Navbar({
  user,
  onLogin,
  onLogout,
  isLoggingIn,
  spreadsheetId,
  spreadsheetName,
  onConnectSpreadsheet,
  isSheetsLoading,
}: NavbarProps) {
  return (
    <header className="bg-white border-b border-brand-border sticky top-0 z-40" id="app-header">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo and App Title */}
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 p-2 rounded flex items-center justify-center">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-900 tracking-tight">
                EduCorrect <span className="text-blue-600 italic">Pro</span>
              </h1>
              <p className="text-[10px] text-gray-400 font-mono tracking-wider uppercase leading-none mt-0.5">Gestão de Notas & Gabaritos</p>
            </div>
          </div>

          {/* Sheets and User Actions */}
          <div className="flex items-center space-x-4">
            {user ? (
              <>
                {/* Spreadsheet Status Widget */}
                <div className="hidden md:flex items-center space-x-2 bg-brand-sidebar border border-brand-border rounded-full py-1 px-3.5">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                  <div className="text-left">
                    <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider leading-none mr-1">Planilha:</span>
                    <span className="text-xs text-gray-700 font-semibold max-w-[150px] truncate inline-block align-middle leading-tight">
                      {spreadsheetId ? spreadsheetName : 'Nenhuma Conectada'}
                    </span>
                  </div>

                  {isSheetsLoading ? (
                    <Loader2 className="h-3 w-3 text-gray-400 animate-spin ml-2" />
                  ) : spreadsheetId ? (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 bg-blue-50 text-blue-700 hover:bg-blue-100 px-2 py-0.5 rounded-full transition flex items-center gap-0.5"
                      title="Abrir Planilha"
                    >
                      <Link2 className="h-2.5 w-2.5" />
                      <span className="text-[9px] font-bold uppercase tracking-wider">Abrir</span>
                    </a>
                  ) : (
                    <button
                      onClick={onConnectSpreadsheet}
                      className="ml-2 bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded transition flex items-center gap-1"
                      title="Vincular planilha existente"
                    >
                      <Link2 className="h-2.5 w-2.5" />
                      Vincular Planilha
                    </button>
                  )}
                </div>

                {/* User Profile */}
                <div className="flex items-center space-x-3 border-l border-brand-border pl-4">
                  {user.photoURL ? (
                    <img 
                      src={user.photoURL} 
                      alt={user.displayName || 'User'} 
                      className="h-8 w-8 rounded-full border border-brand-border"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-sm">
                      {user.displayName ? user.displayName[0] : 'P'}
                    </div>
                  )}
                  <div className="hidden sm:block text-left">
                    <p className="text-xs font-semibold text-gray-800 max-w-[120px] truncate">
                      {user.displayName || 'Professor'}
                    </p>
                    <p className="text-[10px] text-gray-400 max-w-[120px] truncate font-mono">
                      {user.email}
                    </p>
                  </div>
                  <button
                    onClick={onLogout}
                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                    title="Sair da Conta"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={onLogin}
                disabled={isLoggingIn}
                className="gsi-material-button font-sans"
                style={{ scale: '0.9' }}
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
                  <span className="gsi-material-button-contents font-sans text-xs font-semibold">Entrar com o Google</span>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
