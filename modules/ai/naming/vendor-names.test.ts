import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Naming rule (Akshay, 6 Dec 2026): people only ever see the engine names Resigna Basic
 * (Free), Motif (Pro) and Chorus (Atlas), never the vendor or model behind them. This
 * scans app code for vendor names inside string literals and fails on a new one.
 * Add a file to ALLOWED only for a consent note or the privacy page, or, with a TODO, a
 * leak that is already known and waits for a decision.
 */
const VENDORS = /\b(Sarvam|Claude|Gemini|OpenAI|Anthropic)\b/;

const ALLOWED: Record<string, string> = {
  'modules/ai/engine.ts':
    'TODO: paid "Claude" and the openai/gemini test engines; consent EARLY_ACCESS_PROVIDER',
  'modules/ai/components/AISettingsPanel.tsx': 'consent note names the company receiving text',
  'modules/ai/providers/anthropic.provider.ts':
    'TODO: provider.name "Claude" shows in progress steps',
  'modules/ai/providers/openai-compatible.provider.ts':
    'TODO: openai/gemini preset names (test engines)',
  'modules/billing/domain/plans.ts':
    'TODO: plan copy names Claude; billing is held, rename with 8c',
  'modules/billing/domain/state.ts': 'TODO: billing copy names Claude; rename with 8c',
  'app/(marketing)/privacy': 'privacy page may name processors',
};

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === 'eval') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\./.test(name)) out.push(path);
  }
  return out;
}

function leaks(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found: string[] = [];
  for (const line of code.split('\n')) {
    if (/^\s*(import|export .* from)\b/.test(line)) continue;
    const strings = line.match(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? [];
    for (const s of strings) if (VENDORS.test(s)) found.push(s);
    if (
      /^\s*[^'"`{}()=;<>]*[A-Za-z].*$/.test(line) &&
      !strings.length &&
      /<[^>]*>[^<]*\b(Sarvam|Claude|Gemini|OpenAI|Anthropic)\b/.test(line)
    ) {
      found.push(line.trim());
    }
  }
  return found;
}

describe('vendor names stay out of user-facing text', () => {
  it('finds none outside the allowed files', () => {
    const bad: string[] = [];
    for (const file of [...files('app'), ...files('modules')]) {
      if (Object.keys(ALLOWED).some((a) => file.startsWith(a))) continue;
      for (const hit of leaks(readFileSync(file, 'utf8'))) bad.push(`${file}: ${hit}`);
    }
    expect(bad).toEqual([]);
  });

  it('catches a vendor name in a string', () => {
    expect(leaks("const x = 'Reading with Sarvam';")).toHaveLength(1);
    expect(leaks('// Sarvam is fine in a comment')).toHaveLength(0);
  });
});
