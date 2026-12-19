export declare function resolveClientScriptEntry(resolveDir: string, importPath: string): string;
export declare function bundleClientScript(entryPath: string, absWorkingDir: string): Promise<string>;
export declare function bundleClientScriptWithDeps(
  entryPath: string,
  absWorkingDir: string,
): Promise<{ js: string; watchFiles: string[] }>;
