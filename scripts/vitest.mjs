// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

/**
 * Starts Vitest from a path with an upper-case Windows drive letter (#201).
 *
 * VS Code opens the workspace as `c:\...`, so npm runs the Vitest binary from
 * `c:\...\node_modules`. Vite resolves the `vitest` import in each test file
 * to `C:\...`, and Node treats the two spellings as different modules. The
 * tests then load a second copy of Vitest that has no runner, and every file
 * fails with "Vitest failed to find the runner".
 *
 * Importing the CLI through the upper-case path makes both spellings agree.
 * On other platforms, and on an upper-case path already, it changes nothing.
 */

import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** `c:\foo` becomes `C:\foo`; any other path is returned unchanged. */
const upperDrive = (p) => p.replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const root = upperDrive(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const cli = path.join(root, 'node_modules', 'vitest', 'vitest.mjs')

process.chdir(upperDrive(process.cwd()))
// Vitest reads its arguments from argv[2] onwards; argv[1] names the entry point
process.argv[1] = cli
await import(pathToFileURL(cli).href)
