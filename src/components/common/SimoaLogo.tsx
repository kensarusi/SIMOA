import React from 'react';
import { useTheme } from '../../context/ThemeContext';

interface SimoaLogoProps {
  className?: string;
  forceDarkBackground?: boolean;
  alt?: string;
}

export const SimoaLogo: React.FC<SimoaLogoProps> = ({
  className = 'w-[160px] h-auto object-contain',
  forceDarkBackground = false,
  alt = 'SIMOA - Sistema Inteligente de Monitoreo Ambiental',
}) => {
  const { isDark } = useTheme();
  const useDarkAsset = forceDarkBackground || isDark;

  return (
    <img
      src={useDarkAsset ? '/assets/images/simoa-logo-dark.webp' : '/assets/images/simoa-logo.webp'}
      alt={alt}
      className={className}
    />
  );
};
