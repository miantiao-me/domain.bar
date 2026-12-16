declare const $metrix: {
  readonly platform?: string;
  caniuse?: (name: string) => Promise<boolean>;
  system(command: "app.locale"): Promise<string>;
  invalidate(): void;
  panel?: { open(): Promise<void> };
  settings?: { open(options?: { section?: string }): Promise<void> | void };
  secret(name: string): string;
  openURL(url: string): void;
};
interface Navigator {
  clipboard: { writeText(text: string): Promise<void> };
  readonly language?: string;
  readonly languages?: readonly string[];
}
