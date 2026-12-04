declare module "node:fs" { export function mkdirSync(path: string, options?: unknown): void; export function readFileSync(path: string, encoding: string): string; export function readFileSync(path: string): Uint8Array; export function renameSync(from: string, to: string): void; export function writeFileSync(path: string, data: string, encoding?: string): void; export function existsSync(path: string): boolean; export function unlinkSync(path: string): void; }
declare module "node:path" { export const sep: string; export function dirname(path: string): string; export function extname(path: string): string; export function join(...paths: string[]): string; export function resolve(...paths: string[]): string; }
declare module "node:url" { export function pathToFileURL(path: string): { href: string }; }
declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<unknown> { method?: string; url?: string }
  export interface ServerResponse { writeHead(status: number, headers?: Record<string, string>): void; end(data?: string | Uint8Array): void }
  export interface Server { listen(port: number, host?: string, callback?: () => void): this; address(): { port: number } | string | null; close(callback?: () => void): this }
  export function createServer(handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>): Server;
}
declare const process: { env: Record<string, string | undefined>; argv: string[] };
