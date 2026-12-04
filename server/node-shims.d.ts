declare module "node:crypto" {
  export function randomBytes(size: number): Buffer;
  export interface Hmac { update(data: string | Uint8Array): Hmac; digest(encoding: "base64url" | "hex"): string }
  export function createHmac(algorithm: string, key: string | Uint8Array): Hmac;
  export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
}
declare module "node:fs" {
  export function mkdirSync(path: string, options?: unknown): void;
  export function readFileSync(path: string, encoding: string): string;
  export function readFileSync(path: string): Uint8Array;
  export function renameSync(from: string, to: string): void;
  export function writeFileSync(path: string, data: string | Uint8Array, options?: unknown): void;
  export function existsSync(path: string): boolean;
  export function unlinkSync(path: string): void;
  export function statSync(path: string): { isFile(): boolean };
}
declare module "node:fs/promises" {
  export function mkdir(path: string, options?: unknown): Promise<void>;
  export function readFile(path: string, encoding: string): Promise<string>;
  export function writeFile(path: string, data: string | Uint8Array, options?: unknown): Promise<void>;
  export function rename(from: string, to: string): Promise<void>;
}
declare module "node:path" { export const sep: string; export function dirname(path: string): string; export function extname(path: string): string; export function join(...paths: string[]): string; export function resolve(...paths: string[]): string; }
declare module "node:url" { export function pathToFileURL(path: string): { href: string }; }
declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<unknown> { method?: string; url?: string; headers: Record<string, string | string[] | undefined>; socket: { remoteAddress?: string } }
  export interface ServerResponse { writeHead(status: number, headers?: Record<string, string>): void; end(data?: string | Uint8Array): void }
  export interface Server { listen(port: number, host?: string, callback?: () => void): this; address(): { port: number } | string | null; close(callback?: () => void): this }
  export function createServer(handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>): Server;
}
declare const Buffer: {
  from(value: string | Uint8Array, encoding?: string): Buffer;
  concat(values: readonly Uint8Array[]): Buffer;
  byteLength(value: string, encoding?: string): number;
};
interface Buffer extends Uint8Array { toString(encoding?: string): string }
declare const process: { env: Record<string, string | undefined>; argv: string[]; on(event: string, listener: () => void): void; exit(code?: number): never };
