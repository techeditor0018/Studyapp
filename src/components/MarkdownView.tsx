import { memo, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import 'katex/contrib/copy-tex';
import { stabilizeStreamingMarkdown } from '../utils/aiPerformance';
import { normalizeMathMarkdown } from '../utils/mathFormat';

const REMARK_PLUGINS: Parameters<typeof ReactMarkdown>[0]['remarkPlugins'] = [
  remarkGfm,
  [remarkMath, { singleDollarTextMath: true }],
];
const REHYPE_PLUGINS: Parameters<typeof ReactMarkdown>[0]['rehypePlugins'] = [
  [rehypeKatex, { strict: false, throwOnError: false, trust: false }],
];
const INLINE_COMPONENTS: Parameters<typeof ReactMarkdown>[0]['components'] = {
  p: ({ children }) => <>{children}</>,
};

interface MarkdownViewProps {
  content: string;
  className?: string;
  variant?: 'assistant' | 'user';
  inline?: boolean;
  streaming?: boolean;
}

function MarkdownViewBase({
  content,
  className = '',
  variant = 'assistant',
  inline = false,
  streaming = false,
}: MarkdownViewProps) {
  const normalized = useMemo(() => {
    const prepared = streaming ? stabilizeStreamingMarkdown(content) : content;
    return normalizeMathMarkdown(prepared);
  }, [content, streaming]);

  const toneClass =
    variant === 'user'
      ? 'study-markdown-user text-[#1D3528] dark:text-[#E5F2EA]'
      : 'text-[#232624] dark:text-[#EFECE6]';

  if (inline) {
    return (
      <span
        className={`study-markdown study-markdown-inline ${toneClass} min-w-0 max-w-full break-words ${className}`}
      >
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={REHYPE_PLUGINS}
          components={INLINE_COMPONENTS}
        >
          {normalized}
        </ReactMarkdown>
      </span>
    );
  }

  return (
    <div
      className={`study-markdown ${toneClass} text-sm min-w-0 max-w-full break-words leading-relaxed ${className}`}
    >
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS}>
        {normalized}
      </ReactMarkdown>
    </div>
  );
}

export const MarkdownView = memo(MarkdownViewBase);
