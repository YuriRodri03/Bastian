import { describe, it, expect } from 'vitest';
import { parseInlineTokens, parseMarkdownBlocks } from '../markdownParser';

describe('markdownParser — Formatação segura das respostas do Bastian', () => {
  it('converte negrito, itálico, código inline e links https sem quebrar asteriscos soltos', () => {
    const tokens = parseInlineTokens(
      'Saldo de **R$ 2.202,39** com *alerta* em `financas` (3 * 4 = 12) e [site](https://usebastian.vercel.app).'
    );

    expect(tokens).toEqual([
      { type: 'text', value: 'Saldo de ' },
      { type: 'bold', value: 'R$ 2.202,39' },
      { type: 'text', value: ' com ' },
      { type: 'italic', value: 'alerta' },
      { type: 'text', value: ' em ' },
      { type: 'code', value: 'financas' },
      { type: 'text', value: ' (3 * 4 = 12) e ' },
      { type: 'link', label: 'site', href: 'https://usebastian.vercel.app' },
      { type: 'text', value: '.' }
    ]);
  });

  it('bloqueia links javascript: tratando-os como texto comum', () => {
    const tokens = parseInlineTokens('[clique](javascript:alert(1))');
    expect(tokens).toEqual([{ type: 'text', value: '[clique](javascript:alert(1))' }]);
  });

  it('separa parágrafos, títulos, listas com marcadores e listas numeradas', () => {
    const blocks = parseMarkdownBlocks(`Boa noite, Yuri!

### Destaques
- **Clima em Fortaleza:** 28°C agora.
- **Mercado:** Dólar a R$ 5,72.

1. Primeiro passo
2. Segundo passo

Como posso ajudar?`);

    expect(blocks).toEqual([
      { type: 'paragraph', lines: ['Boa noite, Yuri!'] },
      { type: 'heading', level: 3, text: 'Destaques' },
      {
        type: 'ul',
        items: ['**Clima em Fortaleza:** 28°C agora.', '**Mercado:** Dólar a R$ 5,72.']
      },
      {
        type: 'ol',
        items: ['Primeiro passo', 'Segundo passo']
      },
      { type: 'paragraph', lines: ['Como posso ajudar?'] }
    ]);
  });
});
