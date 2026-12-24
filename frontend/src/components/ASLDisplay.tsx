import React from 'react';

interface ASLDisplayProps {
  text: string;
}

const ASLDisplay: React.FC<ASLDisplayProps> = ({ text }) => {
  const normalizedText = text.replace(/\s+/g, ' ').trim();
  const chars = normalizedText ? normalizedText.toUpperCase().split('') : [];

  return (
    <div className="flex flex-wrap gap-2 sm:gap-3 p-2 sm:p-3 items-center justify-start">
      {chars.map((char, index) => {
        const isLetter = /^[A-Z]$/.test(char);

        if (isLetter) {
          return (
            <div
              key={`${char}-${index}`}
              className="flex flex-col items-center w-[58px] h-[84px] sm:w-[66px] sm:h-[90px] overflow-hidden border border-gray-700 bg-white rounded-md shadow-sm"
            >
              <div
                className="w-full h-[60px] sm:h-[66px] overflow-hidden flex items-start justify-center"
                title={`ASL sign for ${char}`}
              >
                <img
                  src={`/asl/${char}.png`}
                  alt={`ASL hand sign for ${char}`}
                  className="w-full h-full object-contain object-top"
                  loading="lazy"
                />
              </div>
              <span className="flex-1 w-full flex items-center justify-center border-t border-gray-400 text-xs sm:text-sm font-semibold text-gray-800">
                {char}
              </span>
            </div>
          );
        }

        if (char === ' ') {
          return <span key={`space-${index}`} className="w-2 sm:w-3" aria-hidden="true" />;
        }

        return (
          <div key={`${char}-${index}`} className="flex items-center justify-center w-[58px] h-[96px] sm:w-[66px] sm:h-[104px] border border-gray-300 bg-gray-50 rounded-md text-lg font-bold text-gray-700">
            {char}
          </div>
        );
      })}
    </div>
  );
};

export default ASLDisplay;
