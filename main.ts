// Token Radar runner: a sealed snapshot in, a ranked board and dashboard out.
//
// The program reads the frozen protocol snapshot (the grader's /input/snapshot.json,
// or a path given with --input), scores every pre-token protocol with the radar-2
// model in lib/model.ts, and lays out the grader's output tree: board.json with the
// ranked rows, data.js carrying the same board for the page, a copy of this repo's
// dashboard/ and screenshots/, and dossier.json, the dossier the judge reads,
// built from that output tree with the vendored library. The output directory is
// /output, or MAKEFUN_OUTPUT_DIR when it is set. Node 22, standard library only,
// and the run is deterministic: two runs write identical bytes.

import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { buildRadar, boardIssue, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier as makeDossier } from './vendor/makefun-board.ts';

/** The value after a `--flag value` argument, or null when the flag is absent. */
function flagValue(argv: string[], flag: string): string | null {
  const at = argv.indexOf(flag);
  if (at < 0 || at + 1 >= argv.length) return null;
  return argv[at + 1]!;
}

/** The directory this file lives in, from its own module URL. */
function repoDir(): string {
  return new URL('.', import.meta.url).pathname.replace(/\/$/, '');
}

/** The snapshot file to read: the --input path, or a snapshot.json inside it. */
function snapshotPath(input: string): string {
  return statSync(input).isDirectory() ? `${input}/snapshot.json` : input;
}

function run(): void {
  const argv = process.argv.slice(2);
  const input = flagValue(argv, '--input') ?? '/input/snapshot.json';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const root = repoDir();

  const snapshot = parseSnapshot(readFileSync(snapshotPath(input), 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const problem = boardIssue(board, snapshot);
  if (problem !== null) throw new Error(`the board is not one the gate takes: ${problem}`);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/board.json`, `${JSON.stringify({ rows: board })}\n`, 'utf8');
  writeFileSync(`${outDir}/data.js`, dataScript(radar), 'utf8');
  cpSync(`${root}/dashboard`, `${outDir}/dashboard`, { recursive: true });
  cpSync(`${root}/screenshots`, `${outDir}/screenshots`, { recursive: true });

  const dossier = makeDossier(outDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 512 * 1024 },
    dashboard: { max_files: 400, max_bytes: 4 * 1024 * 1024 },
  });
  writeFileSync(`${outDir}/dossier.json`, dossier);
}

try {
  run();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
