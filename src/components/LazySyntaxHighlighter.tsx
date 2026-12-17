import React from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const customTheme = {
  ...vscDarkPlus,
  function: {
    color: '#facc15',
  },
  'class-name': {
    color: '#34d399',
  },
  keyword: {
    color: '#60a5fa',
  },
  string: {
    color: '#fb923c',
  },
  comment: {
    color: '#525252',
    fontStyle: 'italic',
  },
};

const getSyntaxTheme = (appTheme?: string) => {
  switch (appTheme) {
    case 'matrix':
      return {
        ...customTheme,
        keyword: { color: '#00ff00', fontWeight: 'bold' },
        string: { color: '#008f11' },
        comment: { color: '#003b00', fontStyle: 'italic' },
        function: { color: '#00cc00' },
        'class-name': { color: '#00ff41' },
        operator: { color: '#00ff41' },
      };
    case 'cyberpunk':
      return {
        ...customTheme,
        keyword: { color: '#fdf500', fontWeight: 'bold' },
        string: { color: '#ff00ff' },
        comment: { color: '#00ff9f', fontStyle: 'italic' },
        function: { color: '#3700ff' },
        'class-name': { color: '#ff0055' },
      };
    case 'light':
      return {
        ...customTheme,
      };
    default:
      return customTheme;
  }
};

export interface LazySyntaxHighlighterProps {
  language: string;
  appTheme?: string;
  code: string;
  lineNumberStyle?: React.CSSProperties;
  customStyle?: React.CSSProperties;
}

const LazySyntaxHighlighter: React.FC<LazySyntaxHighlighterProps> = ({
  language,
  appTheme,
  code,
  lineNumberStyle,
  customStyle,
}) => {
  return (
    <SyntaxHighlighter
      language={language}
      style={getSyntaxTheme(appTheme)}
      showLineNumbers={true}
      lineNumberStyle={lineNumberStyle}
      customStyle={customStyle}
      codeTagProps={{
        style: {
          fontFamily: 'inherit',
        },
      }}
    >
      {code}
    </SyntaxHighlighter>
  );
};

export default LazySyntaxHighlighter;
