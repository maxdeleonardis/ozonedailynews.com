#!/usr/bin/env ts-node
// scripts/alfred-gate.ts
// ALFANSO / ALFASA / ALFRED SEO AUTOMATED SYSTEM — LAYER 1 PUBLISH GATE
// Runs before every publish. Hard blocks + E-E-A-T score on every article.
// Usage: npx ts-node --project tsconfig.scripts.json scripts/alfred-gate.ts --file path/to/json
//        npx ts-node --project tsconfig.scripts.json scripts/alfred-gate.ts --file path/to/json --json
//        npx ts-node --project tsconfig.scripts.json scripts/alfred-gate.ts --file path/to/json --skip-gate

import fs from 'fs';
import path from 'path';
import { evaluateArticle } from '../lib/alfred-core';

// ─── Arg parsing ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const fileFlag = args.indexOf('--file');
const skipGate = args.includes('--skip-gate');
const jsonMode = args.includes('--json');

if (fileFlag === -1 || !args[fileFlag + 1]) {
  console.error('Usage: npx ts-node --project tsconfig.scripts.json scripts/alfred-gate.ts --file path/to/article.json [--json]');
  process.exit(1);
}

const filePath = path.resolve(args[fileFlag + 1]);

if (!fs.existsSync(filePath)) {
  if (jsonMode) {
    console.log(JSON.stringify({ passed: false, error: `File not found: ${filePath}` }));
  } else {
    console.error(`File not found: ${filePath}`);
  }
  process.exit(1);
}

// ─── Load article ─────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const article: Record<string, any> = JSON.parse(fs.readFileSync(filePath, 'utf8'));

// ─── Bypass path ─────────────────────────────────────────────────────────────

if (skipGate) {
  if (jsonMode) {
    console.log(JSON.stringify({ passed: true, skippedGate: true, slug: article.slug ?? path.basename(filePath) }));
  } else {
    console.log('\n⚠️  ALFRED GATE BYPASSED — --skip-gate flag detected.');
    console.log('   This bypass is logged. Use only for genuine breaking-news emergencies.\n');
  }
  logToSession(article.slug ?? path.basename(filePath), true, 0, 'F', 0, true);
  process.exit(0);
}

// ─── Evaluate ─────────────────────────────────────────────────────────────────

const result = evaluateArticle(article);

if (jsonMode) {
  console.log(
    JSON.stringify(
      {
        slug: article.slug ?? path.basename(filePath),
        title: article.title ?? null,
        author: article.author_slug ?? null,
        ...result,
      },
      null,
      2,
    ),
  );
  if (result.passed) {
    logToSession(article.slug ?? path.basename(filePath), false, result.score, result.grade, result.warnings.length, true);
    process.exit(0);
  }
  process.exit(1);
}

console.log('\n╔══════════════════════════════════════════════════════════════╗');
console.log('║         ALFRED / ALFANSO SEO — E-E-A-T PUBLISH GATE         ║');
console.log('╚══════════════════════════════════════════════════════════════╝');
console.log(`\n  Article: ${article.title ?? path.basename(filePath)}`);
console.log(`  Author:  ${article.author_name ?? 'MISSING'} (${article.author_slug ?? 'MISSING'})`);
console.log(`  Words:   ${result.wordCount} | Links: ${result.internalLinks} int, ${result.externalLinks} ext (${result.primarySourceLinks} primary)`);
console.log(`\n  E-E-A-T Score: ${result.score}/100  (Grade: ${result.grade})\n`);

if (result.hardBlocks.length > 0) {
  console.log('  ✖ HARD BLOCKS (publish aborted):');
  result.hardBlocks.forEach((b) => console.log(`    • ${b}`));
}

if (result.warnings.length > 0) {
  console.log('\n  ⚠ WARNINGS:');
  result.warnings.forEach((w) => console.log(`    • ${w}`));
}

if (result.hardBlocks.length === 0) {
  console.log('\n  ✔ All hard block checks passed.');
}

console.log('\n────────────────────────────────────────────────────────────────\n');

if (!result.passed) {
  console.log('PUBLISH ABORTED. Fix all hard blocks before publishing.\n');
  process.exit(1);
}

logToSession(article.slug ?? path.basename(filePath), false, result.score, result.grade, result.warnings.length, true);
console.log('ALFRED GATE PASSED. Article cleared for publish.\n');
process.exit(0);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function logToSession(
  slug: string,
  skipped: boolean,
  eeaScore = 0,
  eeaGrade = 'F',
  warningCount = 0,
  passed = false,
) {
  const logDir = path.join(process.cwd(), '.alfasa');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logPath = path.join(logDir, 'session_log.json');
  let log: unknown[] = [];
  try {
    log = JSON.parse(fs.readFileSync(logPath, 'utf8'));
  } catch {
    log = [];
  }

  log.push({
    date: new Date().toISOString(),
    slug,
    eeaScore,
    eeaGrade,
    gatePassed: !skipped && passed,
    skippedGate: skipped,
    warnings: warningCount,
  });

  if (log.length > 50) log = log.slice(-50);

  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
}
