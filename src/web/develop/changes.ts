export interface Made {
  readonly id: string;
  readonly of: string;
  readonly root: string;
  readonly later: Readonly<Record<string, string>>;
  readonly saved: string;
  readonly mistake?: string;
}
