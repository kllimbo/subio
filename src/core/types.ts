export type Currency = 'RUB' | 'USD' | 'EUR';
export interface Rates {
  currency: Currency;
  rate: number | null;
  eurRate: number | null;
}
export interface Subscription {
  id: string;
  name: string;
  currency: Currency;
  price: number;
  status: 'active' | 'trial' | 'cancelled' | 'done';
  next: string;
  period: 'week' | 'month' | 'year' | 'once' | 'other';
  interval?: number;
  auto: boolean;
  alerts: number[];
  archived?: boolean;
  iconData?: string;
  comment?: string;
  url?: string;
  billingDay?: number;
}
export interface UserData {
  subscriptions: Subscription[];
  trash: Array<{ id: string; entry: Subscription; deletedAt: number; index: number }>;
  customCatalog: Array<{ id: string; name: string; url: string }>;
}
export interface Preferences {
  currency: Currency;
  theme: 'system' | 'light' | 'dark';
  language: 'system' | 'ru' | 'en';
  showIcons: boolean;
  showPeriod: boolean;
  showComment: boolean;
}
export interface DeviceSettings {
  notificationsEnabled: boolean;
  privatePush: boolean;
  pushRevision?: string;
}
export type Snapshot = UserData & Preferences & DeviceSettings & Rates;
export interface Repository {
  readonly active: boolean;
  start(seed: Snapshot, blocked: boolean): Promise<Snapshot>;
  read(): Promise<Snapshot | null>;
  commit(base: Snapshot, next: Snapshot, replace?: boolean): Promise<Snapshot | null>;
  listen(refresh: () => void): void;
}
