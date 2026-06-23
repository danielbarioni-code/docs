/**
 * Google Sheets and Google Drive API integration helper.
 */

// Helper to convert column index to Excel/Google Sheets letter (0 -> A, 1 -> B, 25 -> Z, 26 -> AA, etc.)
export function getColumnLetter(index: number): string {
  let temp = index;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export async function searchSpreadsheet(accessToken: string): Promise<{ id: string; name: string } | null> {
  const query = encodeURIComponent("name = 'Correção Escolar e Gestão de Notas' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;
  
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Failed to search Drive: ${res.statusText}`);
    }
    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return { id: data.files[0].id, name: data.files[0].name };
    }
    return null;
  } catch (error) {
    console.error('searchSpreadsheet error:', error);
    return null;
  }
}

export async function createSpreadsheet(accessToken: string): Promise<{ id: string; name: string }> {
  const url = 'https://sheets.googleapis.com/v4/spreadsheets';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          title: 'Correção Escolar e Gestão de Notas',
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Failed to create spreadsheet: ${res.statusText}`);
    }
    const data = await res.json();
    return { id: data.spreadsheetId, name: 'Correção Escolar e Gestão de Notas' };
  } catch (error) {
    console.error('createSpreadsheet error:', error);
    throw error;
  }
}

export async function getSpreadsheetDetails(accessToken: string, spreadsheetId: string): Promise<any> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch spreadsheet details: ${res.statusText}`);
  }
  return await res.json();
}

export async function createClassSheet(accessToken: string, spreadsheetId: string, className: string): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
  
  // Create sheet request
  const body = {
    requests: [
      {
        addSheet: {
          properties: {
            title: className,
            gridProperties: {
              rowCount: 100,
              columnCount: 26,
              frozenRowCount: 1, // Freeze header row
            },
          },
        },
      },
    ],
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Failed to create sheet for class ${className}: ${res.statusText}`);
  }

  // Initialize sheet headers: Aluno, Média
  await updateSheetValues(accessToken, spreadsheetId, `${className}!A1:B1`, [['Aluno', 'Média']]);
}

export async function updateSheetValues(
  accessToken: string,
  spreadsheetId: string,
  range: string,
  values: any[][]
): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range,
      majorDimension: 'ROWS',
      values,
    }),
  });

  if (!res.ok) {
    throw new Error(`Failed to update sheet values at ${range}: ${res.statusText}`);
  }
}

export async function getSheetValues(
  accessToken: string,
  spreadsheetId: string,
  range: string
): Promise<any[][] | null> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch sheet values at ${range}: ${res.statusText}`);
  }
  const data = await res.json();
  return data.values || null;
}

export async function updateStudentGrade(
  accessToken: string,
  spreadsheetId: string,
  className: string,
  studentName: string,
  activityName: string,
  grade: number
): Promise<{ sheetName: string; rowNumber: number; columnLetter: string }> {
  // 1. Ensure tab exists
  const ssDetails = await getSpreadsheetDetails(accessToken, spreadsheetId);
  const sheetExists = ssDetails.sheets.some((s: any) => s.properties.title === className);
  if (!sheetExists) {
    await createClassSheet(accessToken, spreadsheetId, className);
  }

  // 2. Fetch current values
  // Fetch a generous range to locate headers and student rows
  const range = `${className}!A1:Z100`;
  let currentRows = await getSheetValues(accessToken, spreadsheetId, range);
  
  if (!currentRows || currentRows.length === 0) {
    // If empty, initialize it
    currentRows = [['Aluno', 'Média']];
    await updateSheetValues(accessToken, spreadsheetId, `${className}!A1:B1`, currentRows);
  }

  const headerRow = currentRows[0];
  let alunoColIndex = headerRow.indexOf('Aluno');
  let mediaColIndex = headerRow.indexOf('Média');

  if (alunoColIndex === -1) alunoColIndex = 0;
  if (mediaColIndex === -1) mediaColIndex = 1;

  // 3. Locate or create activity column
  let activityColIndex = headerRow.indexOf(activityName);
  if (activityColIndex === -1) {
    // Activity column does not exist yet. Add it to the header.
    activityColIndex = headerRow.length;
    // We add the column to the first row (headers)
    const newHeaderLetter = getColumnLetter(activityColIndex);
    const headerRange = `${className}!${newHeaderLetter}1`;
    await updateSheetValues(accessToken, spreadsheetId, headerRange, [[activityName]]);
    headerRow.push(activityName);
  }

  const activityLetter = getColumnLetter(activityColIndex);

  // 4. Locate or create student row
  let studentRowIndex = -1;
  for (let i = 1; i < currentRows.length; i++) {
    const row = currentRows[i];
    if (row && row[alunoColIndex] && row[alunoColIndex].toString().trim().toLowerCase() === studentName.trim().toLowerCase()) {
      studentRowIndex = i;
      break;
    }
  }

  if (studentRowIndex !== -1) {
    // Student exists! Update the grade cell.
    const cellRange = `${className}!${activityLetter}${studentRowIndex + 1}`;
    await updateSheetValues(accessToken, spreadsheetId, cellRange, [[grade]]);
    return { sheetName: className, rowNumber: studentRowIndex + 1, columnLetter: activityLetter };
  } else {
    // Student does not exist. Append a new student row.
    const newRowNumber = currentRows.length + 1; // 1-based index in Sheet
    
    // Values to write
    // Column A (Aluno): studentName
    // Column B (Média): formula calculating average of the activities.
    // Excel-style average formula. The columns for activities start at Column C (index 2) to whatever.
    // Since we know the activities start at index 2 (Column C) and we might expand up to getColumnLetter(headerRow.length - 1):
    // Standard formula: =SEERRO(MÉDIA(C{row}:Z{row}); 0)
    const startLetter = getColumnLetter(2); // C
    const endLetter = getColumnLetter(Math.max(2, headerRow.length - 1));
    const formula = `=SEERRO(MÉDIA(${startLetter}${newRowNumber}:${endLetter}${newRowNumber}); 0)`;

    // Construct the row array
    const newRowValues = new Array(headerRow.length).fill('');
    newRowValues[alunoColIndex] = studentName;
    newRowValues[mediaColIndex] = formula;
    newRowValues[activityColIndex] = grade;

    // Write the new student row
    const studentRange = `${className}!A${newRowNumber}:${getColumnLetter(headerRow.length - 1)}${newRowNumber}`;
    await updateSheetValues(accessToken, spreadsheetId, studentRange, [newRowValues]);
    return { sheetName: className, rowNumber: newRowNumber, columnLetter: activityLetter };
  }
}

/**
 * Extracts the spreadsheet ID from a full Google Sheets URL or returns the ID if already clean.
 */
export function extractSpreadsheetId(input: string): string {
  if (!input) return '';
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : input.trim();
}

/**
 * Automatically creates a tab for each class of a matrix and initializes it with matrix metadata and student headers.
 */
export async function initializeMatrixSheets(
  accessToken: string,
  spreadsheetId: string,
  matrix: { name: string; turmas: string[]; totalPoints: number }
): Promise<void> {
  const ssDetails = await getSpreadsheetDetails(accessToken, spreadsheetId);
  const existingSheetTitles = ssDetails.sheets.map((s: any) => s.properties.title);

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;

  for (const turma of matrix.turmas) {
    const tabName = `${matrix.name} - ${turma}`.substring(0, 100);
    
    if (!existingSheetTitles.includes(tabName)) {
      const body = {
        requests: [
          {
            addSheet: {
              properties: {
                title: tabName,
                gridProperties: {
                  rowCount: 1000,
                  columnCount: 10,
                  frozenRowCount: 5,
                },
              },
            },
          },
        ],
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        throw new Error(`Failed to create sheet for ${tabName}: ${res.statusText}`);
      }

      // Populate metadata and header rows
      const metadata = [
        ['Atividade:', matrix.name],
        ['Turma:', turma],
        ['Pontos Máximos:', matrix.totalPoints],
        [],
        ['Nome do Aluno', 'Nota na Atividade', 'Data de Correção']
      ];

      await updateSheetValues(accessToken, spreadsheetId, `${tabName}!A1:B3`, [
        ['Atividade:', matrix.name],
        ['Turma:', turma],
        ['Pontos Máximos:', matrix.totalPoints]
      ]);

      await updateSheetValues(accessToken, spreadsheetId, `${tabName}!A5:C5`, [
        ['Nome do Aluno', 'Nota na Atividade', 'Data de Correção']
      ]);
    }
  }
}

/**
 * Appends or updates a student's grade and date inside the matrix tab of the spreadsheet.
 */
export async function appendOrUpdateStudentGradeInMatrixTab(
  accessToken: string,
  spreadsheetId: string,
  matrixName: string,
  turma: string,
  studentName: string,
  grade: number
): Promise<{ sheetName: string; rowNumber: number }> {
  const tabName = `${matrixName} - ${turma}`.substring(0, 100);
  
  try {
    const ssDetails = await getSpreadsheetDetails(accessToken, spreadsheetId);
    const sheetExists = ssDetails.sheets.some((s: any) => s.properties.title === tabName);
    if (!sheetExists) {
      await initializeMatrixSheets(accessToken, spreadsheetId, { name: matrixName, turmas: [turma], totalPoints: 10 });
    }
  } catch (err) {
    console.warn('Error checking/initializing tab, attempting to proceed:', err);
  }

  const range = `${tabName}!A5:C1000`;
  let currentRows = await getSheetValues(accessToken, spreadsheetId, range);

  if (!currentRows || currentRows.length === 0) {
    currentRows = [['Nome do Aluno', 'Nota na Atividade', 'Data de Correção']];
    await updateSheetValues(accessToken, spreadsheetId, `${tabName}!A5:C5`, currentRows);
  }

  const currentDate = new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  let studentRowIndex = -1;
  for (let i = 1; i < currentRows.length; i++) {
    const row = currentRows[i];
    if (row && row[0] && row[0].toString().trim().toLowerCase() === studentName.trim().toLowerCase()) {
      studentRowIndex = i;
      break;
    }
  }

  if (studentRowIndex !== -1) {
    // Row in Sheet will be 5 + studentRowIndex (since A5 is row index 0)
    const rowNumInSheet = 5 + studentRowIndex;
    const cellRange = `${tabName}!B${rowNumInSheet}:C${rowNumInSheet}`;
    await updateSheetValues(accessToken, spreadsheetId, cellRange, [[grade, currentDate]]);
    return { sheetName: tabName, rowNumber: rowNumInSheet };
  } else {
    const rowNumInSheet = 5 + currentRows.length;
    const cellRange = `${tabName}!A${rowNumInSheet}:C${rowNumInSheet}`;
    await updateSheetValues(accessToken, spreadsheetId, cellRange, [[studentName, grade, currentDate]]);
    return { sheetName: tabName, rowNumber: rowNumInSheet };
  }
}

