export function installEntryInterceptor(): void;
export function checkEntryOnline(): Promise<boolean>;
export const selector: {
  readonly isProduction: boolean;
  currentName(now?: number): string;
  currentUrl(now?: number): string;
  allServers(): Array<{ name: string; url: string }>;
  recordResponse(headers: Headers | Record<string, string>, now?: number): void;
  markFailed(failedName: string, now?: number): string;
};
