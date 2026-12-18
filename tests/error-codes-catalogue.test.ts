import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ERROR_CODES } from '@/lib/error-codes'

// Catalogue guard: every `code: 'SOME_CODE'` literal emitted by a route
// handler must be registered in lib/error-codes.ts (and therefore in
// docs/ERROR_CODES.md). Dynamic codes built from variables are out of scope.

const API_ROOT = resolve(__dirname, '../app/api')

// Literals that look like codes but are not API error codes: promo codes,
// asset tickers, Prisma error codes, and test fixtures.
const NON_API_CODES = new Set([
  'ABC123',
  'FLAT10',
  'SAVE10',
  'SAVE20',
  'SPRING10',
  'SUMMER20',
  'WELCOME10',
  'USDC',
  'XLM',
  'TEST',
  'P2002',
  'P2025',
  'P2034',
  'ETIMEDOUT',
])

function* routeFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) yield* routeFiles(p)
    else if (entry === 'route.ts') yield p
  }
}

const CODE_LITERAL = /\bcode:\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g

describe('error code catalogue', () => {
  it('every route-emitted code literal is registered in ERROR_CODES', () => {
    const missing: string[] = []
    for (const file of routeFiles(API_ROOT)) {
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(CODE_LITERAL)) {
        const code = match[1]
        if (NON_API_CODES.has(code)) continue
        if (!(code in ERROR_CODES)) {
          missing.push(`${file.replace(API_ROOT, 'app/api')}: ${code}`)
        }
      }
    }
    expect(missing, `Uncatalogued error codes — add them to lib/error-codes.ts and docs/ERROR_CODES.md`).toEqual([])
  })

  it('catalogue entries have a status and remedy', () => {
    for (const [code, entry] of Object.entries(ERROR_CODES)) {
      expect(entry.status, code).toBeGreaterThanOrEqual(400)
      expect(entry.status, code).toBeLessThan(600)
      expect(entry.meaning.length, code).toBeGreaterThan(0)
      expect(entry.remedy.length, code).toBeGreaterThan(0)
    }
  })
})
