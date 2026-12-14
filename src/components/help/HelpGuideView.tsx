import React from 'react';
import {
  BookOpen,
  Sprout,
  AlertTriangle,
  Thermometer,
  Cpu,
  LineChart,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { UserRole } from '../../types/iot';
import { ModuleHeader } from '../common/ConsolePrimitives';

interface HelpGuideViewProps {
  userRole: UserRole;
  onNavigateTab: (tab: string) => void;
}

const SIMPLE_GLOSSARY = [
  {
    term: 'Rangos ideales',
    explanation:
      'Son los valores mínimo y máximo de temperatura y humedad más adecuados para tu cultivo. Si una lectura sale de ese rango, SIMOA genera un aviso.',
  },
  {
    term: 'Equipos y sensores',
    explanation:
      'Son los aparatos instalados dentro del invernadero que miden la temperatura y la humedad del aire y envían los datos automáticamente a tu pantalla.',
  },
  {
    term: 'Calidad de la señal',
    explanation:
      'Indica qué tan buena es la conexión inalámbrica de cada equipo. Si la señal baja demasiado, las mediciones pueden tardar en llegar.',
  },
  {
    term: 'Cambios fuera de lo normal',
    explanation:
      'Son subidas o bajadas repentinas de temperatura o humedad que se salen del comportamiento habitual de esa zona.',
  },
  {
    term: 'Cuidado de los equipos',
    explanation:
      'Es el registro de revisiones, limpiezas o calibraciones realizadas a los equipos para asegurarte de que siempre midan bien.',
  },
];

export const HelpGuideView: React.FC<HelpGuideViewProps> = ({ userRole, onNavigateTab }) => {
  const isAdmin = userRole === 'admin';

  return (
    <div className="space-y-5 font-sans">
      <ModuleHeader
        eyebrow="Guía rápida"
        title="Cómo usar SIMOA en tu día a día"
        description="Aprende de forma sencilla cómo revisar el clima de tu invernadero, atender avisos y consultar tus informes."
        icon={<BookOpen className="w-5 h-5" />}
      />

      {/* Pasos rápidos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 flex flex-col justify-between gap-4">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#164734] dark:bg-[#A8C58F]" />
          <div className="space-y-2">
            <span className="w-9 h-9 rounded-xl bg-[#EBF2E4] dark:bg-[#1D2B23] text-[#164734] dark:text-[#86EFAC] inline-flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </span>
            <h3 className="text-sm font-bold text-[#26332D] dark:text-[#EDF2E9]">
              1. Revisa el estado general
            </h3>
            <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
              En <strong>Mediciones</strong> verás de un vistazo la temperatura, la humedad actual y si existe algún aviso pendiente en tus zonas de cultivo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#164734] dark:text-[#86EFAC] hover:underline cursor-pointer"
          >
            Ir a Mediciones <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#EBD5C5] dark:border-[#FBBF24]/35 shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 flex flex-col justify-between gap-4">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#CB8054] dark:bg-[#FBBF24]" />
          <div className="space-y-2">
            <span className="w-9 h-9 rounded-lg bg-[#FDF4ED] dark:bg-[#FBBF24]/15 text-[#B56537] dark:text-[#FBBF24] border border-[#EBD5C5] dark:border-[#FBBF24]/30 inline-flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <h3 className="text-sm font-bold text-[#26332D] dark:text-[#EDF2E9]">
              2. Atiende los avisos pendientes
            </h3>
            <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
              Cada aviso indica qué ocurrió, en qué zona y qué conviene revisar. Cuando lo resuelvas en campo, márcalo como atendido para mantener tu historial al día.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('alerts')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#164734] dark:text-[#86EFAC] hover:underline cursor-pointer"
          >
            Ver avisos y alertas <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#C8DDE3] dark:border-[#35525C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 flex flex-col justify-between gap-4">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#43869A] dark:bg-[#60A5FA]" />
          <div className="space-y-2">
            <span className="w-9 h-9 rounded-lg bg-[#EDF5F7] dark:bg-[#60A5FA]/15 text-[#356D7E] dark:text-[#60A5FA] border border-[#C8DDE3] dark:border-[#60A5FA]/30 inline-flex items-center justify-center">
              <LineChart className="w-5 h-5" />
            </span>
            <h3 className="text-sm font-bold text-[#26332D] dark:text-[#EDF2E9]">
              3. Consulta historiales e informes
            </h3>
            <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
              En <strong>Mediciones → Historial</strong> puedes ver cómo cambió el clima en las últimas horas o días y descargar reportes listos para compartir.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('analytics')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#164734] dark:text-[#86EFAC] hover:underline cursor-pointer"
          >
            Ir a Mediciones → Historial <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Accesos adicionales para propietario */}
      {isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="console-card p-3 sm:p-5 flex items-start gap-3.5">
            <Thermometer className="w-5 h-5 text-[#164734] dark:text-[#86EFAC] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#26332D] dark:text-[#EDF2E9]">
                Ajustar rangos ideales
              </h4>
              <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
                En <strong>Sensores</strong> puedes definir las temperaturas y humedades ideales de cada cultivo.
              </p>
            </div>
          </div>
          <div className="console-card p-3 sm:p-5 flex items-start gap-3.5">
            <Cpu className="w-5 h-5 text-[#164734] dark:text-[#86EFAC] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#26332D] dark:text-[#EDF2E9]">
                ¿Qué puede hacer cada perfil?
              </h4>
              <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
                El administrador configura dispositivos y sensores. El operador consulta las mediciones y atiende alertas en las zonas asignadas.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Diccionario en lenguaje sencillo */}
      <div className="console-card p-3 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#164734] dark:text-[#86EFAC]" />
          <h3 className="text-base font-bold text-[#26332D] dark:text-[#EDF2E9]">
            Qué significa cada término en SIMOA
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SIMPLE_GLOSSARY.map((item) => (
            <div
              key={item.term}
              className="p-4 rounded-xl bg-[#F7F8F3] dark:bg-[#1D2B23] border border-[#DDE3D5] dark:border-[#32463A] space-y-1"
            >
              <p className="text-sm font-bold text-[#164734] dark:text-[#86EFAC]">{item.term}</p>
              <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
