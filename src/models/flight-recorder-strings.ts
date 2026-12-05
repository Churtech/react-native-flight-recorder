export interface FlightRecorderStrings {
  title: string;
  searchHint: string;
  filterAll: string;
  filterDebug: string;
  filterInfo: string;
  filterWarning: string;
  filterError: string;
  clearLogs: string;
  confirmClearTitle: string;
  confirmClearMessage: string;
  cancel: string;
  confirm: string;
  logsCleared: string;
  copyLogs: string;
  logsCopied: string;
  exportLogs: string;
  shareSubject: string;
  noLogsFound: string;
  close: string;
}

export const DEFAULT_FLIGHT_RECORDER_STRINGS: Readonly<FlightRecorderStrings> = {
  title: 'Diagnostic Logs (Blackbox)',
  searchHint: 'Search logs, errors, tags...',
  filterAll: 'All',
  filterDebug: 'Debug',
  filterInfo: 'Info',
  filterWarning: 'Warn',
  filterError: 'Error',
  clearLogs: 'Clear logs',
  confirmClearTitle: 'Clear all diagnostic logs?',
  confirmClearMessage: 'This action will wipe in-memory and local log storage.',
  cancel: 'Cancel',
  confirm: 'Clear',
  logsCleared: 'Diagnostic logs successfully cleared.',
  copyLogs: 'Copy logs to clipboard',
  logsCopied: 'Logs copied to clipboard.',
  exportLogs: 'Export logs',
  shareSubject: 'App Diagnostic Logs',
  noLogsFound: 'No logs matching current criteria.',
  close: 'Close',
};

export function createSpanishFlightRecorderStrings(
  overrides?: Partial<FlightRecorderStrings>,
): FlightRecorderStrings {
  return {
    title: 'Registros de Diagnóstico (Caja Negra)',
    searchHint: 'Buscar en logs, errores, tags...',
    filterAll: 'Todos',
    filterDebug: 'Debug',
    filterInfo: 'Info',
    filterWarning: 'Alerta',
    filterError: 'Error',
    clearLogs: 'Limpiar logs',
    confirmClearTitle: '¿Eliminar todos los logs de diagnóstico?',
    confirmClearMessage:
      'Esta acción borrará los logs de memoria y del archivo local.',
    cancel: 'Cancelar',
    confirm: 'Eliminar',
    logsCleared: 'Registros de diagnóstico eliminados correctamente.',
    copyLogs: 'Copiar al portapapeles',
    logsCopied: 'Logs copiados al portapapeles.',
    exportLogs: 'Exportar logs',
    shareSubject: 'Reporte de Diagnóstico de la App',
    noLogsFound: 'No se encontraron logs con los filtros actuales.',
    close: 'Cerrar',
    ...overrides,
  };
}

export function resolveFlightRecorderStrings(
  strings?: Partial<FlightRecorderStrings>,
): FlightRecorderStrings {
  return {
    ...DEFAULT_FLIGHT_RECORDER_STRINGS,
    ...strings,
  };
}
