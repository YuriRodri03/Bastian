// src/components/MarkdownMessage.jsx
import React from 'react';
import { parseInlineTokens, parseMarkdownBlocks } from '../utils/markdownParser';

function InlineTokens({ text }) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-white">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={idx} className="italic text-slate-200">
              {tok.value}
            </em>
          );
        }
        if (tok.type === 'code') {
          return (
            <code
              key={idx}
              className="px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300 font-mono text-[11px] border border-slate-700/70"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'link') {
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-300 underline decoration-cyan-500/50 hover:text-cyan-200"
            >
              {tok.label}
            </a>
          );
        }
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
      })}
    </>
  );
}

export default function MarkdownMessage({ text }) {
  const blocks = parseMarkdownBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-base font-bold text-white'
              : block.level === 2
                ? 'text-sm font-bold text-cyan-200'
                : 'text-xs font-bold uppercase tracking-wider text-cyan-300';
          return (
            <p key={idx} className={`${sizeClass} pt-1`}>
              <InlineTokens text={block.text} />
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-1">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <InlineTokens text={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-1.5 pl-1">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-xs font-mono font-bold text-cyan-400 mt-0.5 shrink-0">{i + 1}.</span>
                  <span className="min-w-0">
                    <InlineTokens text={item} />
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="space-y-1">
            {block.lines.map((line, i) => (
              <React.Fragment key={i}>
                {i > 0 && <br />}
                <InlineTokens text={line} />
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
