// This demonstration build sends no analytics. The components still call
// track() where the original recorded an event; it does nothing here.
export type AnalyticsProperties = Record<string, unknown>;

export function track(_event: string, _properties?: AnalyticsProperties): void {}
