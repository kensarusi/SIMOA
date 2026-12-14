import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#D5DFD2] bg-white text-[#26332D] hover:bg-[#EBF2E4] hover:text-[#164734] dark:border-[#35483C] dark:bg-[#1D2B23] dark:text-[#EDF2E9] dark:hover:bg-[#24372C] dark:hover:text-[#A8C58F] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164734] dark:focus-visible:outline-[#A8C58F] shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#A8C58F]" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#164734]" aria-hidden="true" />
      )}
    </button>
  );
};
