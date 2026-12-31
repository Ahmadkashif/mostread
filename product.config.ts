/** Everything a product changes first. Safe to import anywhere: no secrets here. */
export type Limits = { members: number; storageMb: number } & Record<string, number>;
export type Plan = {
  id: string;
  name: string;
  /** Shown to buyers. The amount charged is set in Stripe under the price id. */
  monthly: number;
  currency: string;
  /** Name of the environment variable that holds the Stripe price id. */
  stripePriceEnv?: string;
  limits: Limits;
};

export const product = {
  name: "Mostread",
  /** Short, lower case. Used for cookies and file names. */
  slug: "mostread",
  port: 5223,
  trialDays: 30,
  /** What a new workspace gets during its trial, and what a sample workspace gets. */
  trial: { id: "trial", name: "Free trial", monthly: 0, currency: "USD", limits: { members: 3, storageMb: 500, documents: 25 } } as Plan,
  plans: [
    { id: "town", name: "Town", monthly: 99, currency: "USD", stripePriceEnv: "STRIPE_PRICE_TOWN", limits: { members: 5, storageMb: 10000, documents: 500 } },
    { id: "county", name: "County", monthly: 249, currency: "USD", stripePriceEnv: "STRIPE_PRICE_COUNTY", limits: { members: 25, storageMb: 50000, documents: 5000 } },
  ] as Plan[],
  uploads: {
    maxMb: 60,
    /** Checked against the bytes of the file, not its name. */
    types: ["application/pdf", "application/zip"],
  },
};
