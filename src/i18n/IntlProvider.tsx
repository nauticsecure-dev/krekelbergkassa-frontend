'use client';

import React, { createContext, useContext, useMemo } from 'react';
import type { Locale } from './config';

type Dict = Record<string, unknown>;

interface IntlContextValue {
  locale: Locale;
  messages: Dict;
  catalogFallbacks: Record<string, string>;
  t: (path: string, vars?: Record<string, string | number | undefined>) => string;
}

const IntlContext = createContext<IntlContextValue | null>(null);
const emptyCatalog: Record<string, string> = {};
const emptyMessages: Dict = {};

function getByPath(dict: Dict, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Dict)) {
      return (acc as Dict)[key];
    }
    return undefined;
  }, dict);
}

function interpolate(value: string, vars?: Record<string, string | number | undefined>) {
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] != null ? String(vars[k]) : `{${k}}`
  );
}

function readableMissingKey(path: string) {
  const leaf = path.split('.').at(-1) ?? path;
  return leaf
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function IntlProvider({
  locale,
  messages,
  serializedMessages,
  children,
  overrides = {},
  catalogFallbacks = emptyCatalog,
}: {
  locale: Locale;
  messages?: Dict;
  serializedMessages?: Record<string, string>;
  children: React.ReactNode;
  overrides?: Record<string, string>;
  catalogFallbacks?: Record<string, string>;
}) {
  // Flight decodes only the namespace strings. Parse each group on first use,
  // keeping private/CMS copy available without decoding it during public hydration.
  const dictionary = useMemo<Dict>(() => {
    if (!serializedMessages) return messages ?? emptyMessages;
    const result: Dict = {};
    for (const [key, encoded] of Object.entries(serializedMessages)) {
      Object.defineProperty(result, key, {
        enumerable: true, configurable: true,
        get() {
          const value: unknown = JSON.parse(encoded);
          Object.defineProperty(result, key, { value, enumerable: true });
          return value;
        },
      });
    }
    return result;
  }, [messages, serializedMessages]);
  const value = useMemo<IntlContextValue>(
    () => ({
      locale,
      messages: dictionary,
      catalogFallbacks,
      t: (path, vars) => {
        const v = overrides[path] ?? getByPath(dictionary, path);
        if (typeof v === 'string') return interpolate(v, vars);
        const fallback = vars?.defaultValue;
        return interpolate(
          typeof fallback === 'string' ? fallback : readableMissingKey(path),
          vars
        );
      },
    }),
    [locale, dictionary, overrides, catalogFallbacks]
  );
  return <IntlContext.Provider value={value}>{children}</IntlContext.Provider>;
}

export function useIntl() {
  const ctx = useContext(IntlContext);
  if (!ctx) throw new Error('useIntl must be used inside IntlProvider');
  return ctx;
}

export function useT() {
  return useContext(IntlContext)?.t ?? ((p: string) => p);
}
