/**
 * The onboarding slice reaches the app through one file. ADR 0012 leaves
 * imports from `src/` into the legacy `app/` tree unguarded (until
 * PZB-1713), so the layer and segment rules can't see how much the tour
 * leans on app state. Here every import from `@/app/*` or from another
 * feature must be in `api/app-adapter.ts`: a store change then breaks the
 * tour in that one file.
 *
 * Static, like `tour-contract.test.ts`: the source is parsed with the
 * TypeScript compiler, which sees type-only and unused imports too. The
 * dependency-cruiser config works on compiled output, which drops them.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SLICE = "src/features/onboarding";
const ADAPTER = `${SLICE}/api/app-adapter.ts`;

/** A dynamic `import()` whose path is not a string literal. */
const COMPUTED = "<computed import() path>";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = posix.join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const isTestFile = (file: string) =>
  file.includes("/__tests__/") || /\.test\.[tj]sx?$/.test(file);

const SLICE_FILES = walk(SLICE).filter(
  (f) => /\.tsx?$/.test(f) && !f.endsWith(".d.ts") && !isTestFile(f)
);

/**
 * The modules a file names: imports (type-only too), re-exports, dynamic
 * `import()` and `import("…")` types.
 */
function importsOf(file: string): { spec: string; line: number }[] {
  const sf = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const found: { spec: string; line: number }[] = [];
  const add = (node: ts.Node, spec: ts.Node | undefined) =>
    found.push({
      spec: spec && ts.isStringLiteralLike(spec) ? spec.text : COMPUTED,
      line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1,
    });
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier
    )
      add(node, node.moduleSpecifier);
    else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    )
      add(node, node.arguments[0]);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      add(node, node.argument.literal);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** Whether `spec`, named in `file`, is the legacy `app/` tree or another feature. */
function reachesOutside(file: string, spec: string): boolean {
  if (spec === COMPUTED) return true;
  const path = spec.startsWith("@/")
    ? spec.slice(2)
    : spec.startsWith(".")
      ? posix.join(posix.dirname(file), spec)
      : null;
  return (
    path !== null &&
    (path.startsWith("app/") ||
      /^src\/features\/(?!onboarding(\/|$))/.test(path))
  );
}

describe("onboarding seam: the app only through the adapter", () => {
  it("scans the slice, adapter included", () => {
    expect(SLICE_FILES).toContain(ADAPTER);
  });

  it("only api/app-adapter.ts imports @/app/* or another feature", () => {
    const offenders = SLICE_FILES.filter((f) => f !== ADAPTER).flatMap((file) =>
      importsOf(file)
        .filter(({ spec }) => reachesOutside(file, spec))
        .map(({ spec, line }) => `${file}:${line}: ${spec}`)
    );
    expect(
      offenders,
      "Reach the app through api/app-adapter.ts: add a narrow, intent-named export there and import that"
    ).toEqual([]);
  });

  it("the adapter is plain code, without React", () => {
    const react = importsOf(ADAPTER).filter(({ spec }) =>
      /^react(-dom)?(\/|$)/.test(spec)
    );
    expect(
      react,
      "Keep React out of the adapter: components read it through ui/use-app-value.ts"
    ).toEqual([]);
  });
});
