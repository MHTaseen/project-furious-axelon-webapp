/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import bn from '@/locales/bn.json';
import en from '@/locales/en.json';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childKey, childVal] of collectLeafKeys(
        value as Record<string, unknown>,
        fullKey,
      )) {
        result.set(childKey, childVal);
      }
    } else if (typeof value === 'string') {
      result.set(fullKey, value);
    }
  }
  return result;
}

function walkSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name) &&
      entry.name !== 'database.types.ts'
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractTranslationKeys(source: string): string[] {
  const keys: string[] = [];
  // Match t('namespace.key' ...) or t("namespace.key" ...)
  const callRe = /\bt\(\s*(['"])([a-zA-Z0-9_.-]+)\1/g;
  for (const match of source.matchAll(callRe)) {
    const key = match[2];
    if (key && key.includes('.')) {
      keys.push(key);
    }
  }
  // Match labelKey: 'namespace.key' or titleKey: 'namespace.key'
  const propRe = /\b(?:labelKey|titleKey|descriptionKey)\s*:\s*(['"])([a-zA-Z0-9_.-]+)\1/g;
  for (const match of source.matchAll(propRe)) {
    const key = match[2];
    if (key && key.includes('.')) {
      keys.push(key);
    }
  }
  return keys;
}

describe('i18n EN & BN translation integrity', () => {
  const enMap = collectLeafKeys(en as Record<string, unknown>);
  const bnMap = collectLeafKeys(bn as Record<string, unknown>);

  it('has identical keys in en.json and bn.json with no empty strings', () => {
    const missingInBn = Array.from(enMap.keys()).filter((k) => !bnMap.has(k));
    const missingInEn = Array.from(bnMap.keys()).filter((k) => !enMap.has(k));
    const emptyEn = Array.from(enMap.entries())
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);
    const emptyBn = Array.from(bnMap.entries())
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);

    expect(missingInBn).toEqual([]);
    expect(missingInEn).toEqual([]);
    expect(emptyEn).toEqual([]);
    expect(emptyBn).toEqual([]);
  });

  it('every t(...) translation key used in src/ exists in both en.json and bn.json', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const files = walkSourceFiles(srcDir);
    const missingFromEn: string[] = [];
    const missingFromBn: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(srcDir, file).replace(/\\/g, '/');
      for (const key of extractTranslationKeys(content)) {
        if (!enMap.has(key)) missingFromEn.push(`${key} (${rel})`);
        if (!bnMap.has(key)) missingFromBn.push(`${key} (${rel})`);
      }
    }

    expect(missingFromEn).toEqual([]);
    expect(missingFromBn).toEqual([]);
  });
});
