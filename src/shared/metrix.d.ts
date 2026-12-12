declare const $metrix: {
  caniuse(name: string): Promise<boolean>;
  system(command: "app.locale"): Promise<string>;
  invalidate(): void;
  secret(name: string): string;
  toast(message: string): void;
  openURL(url: string): void;
};
interface Navigator {
  clipboard: { writeText(text: string): Promise<void> };
}
