/**
 * Minimal ambient declarations for the Node built-ins the golden harness
 * uses. The harness runs only in the Vitest `node` environment; it never
 * reaches the browser bundle, so the project's DOM-only type environment
 * does not need full Node type packages.
 */

declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding?: string): string;
  export function writeFileSync(path: string | URL, data: string): void;
  export function existsSync(path: string | URL): boolean;
  export function mkdirSync(path: string | URL, options?: { recursive?: boolean }): void;
  export function readdirSync(path: string | URL, options?: { recursive?: boolean }): string[];
  export interface Dirent {
    name: string;
    isDirectory(): boolean;
    isFile(): boolean;
  }
  export function readdirSync(path: string | URL, options: { withFileTypes: true }): Dirent[];
}
