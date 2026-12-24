import type { BusinessModelProfile, RevenueOriginTrace } from "@/content/business-models";


// Plain-language copy for the Business Model lesson. Every sentence and row
// only restates the money paths in that company's reviewed profile: no amounts,
// no rankings. Each entry is bound to the filing it was written from; if the
// reviewed filing changes, the profile's own wording is used instead.

type PlainPath = { payer: string; gets: string; pays: string };
/** One paper ticket in lesson 1: two short lines, and the sentence that goes with it. */
export type PayerTicket = { name: string; detail: string; sentence: string };

// `short` opens the completed Part 1 line (no full stop): the same paths, fewer words.
const copy: Record<
  string,
  { accession: string; sentence: string; short: string; paths: Record<string, PlainPath>; tickets: Record<string, PayerTicket> }
> = {
  AAPL: {
    accession: "0000320193-26-000026",
    sentence:
      "Apple gets paid when people buy its devices, and again when they pay for services such as subscriptions, AppleCare, advertising or licensing.",
    short: "Apple gets paid when people buy its devices and pay for services",
    tickets: {
      "apple-product-sale": { name: "People buy a device", detail: "once each time", sentence: "people, and shops that resell to them, buy a device." },
      "apple-subscription": { name: "Subscribers pay", detail: "again and again", sentence: "Subscribers pay for digital content and services, again and again." },
      "apple-support": { name: "AppleCare customers pay", detail: "a fee for cover", sentence: "AppleCare customers pay a fee for support and repair cover." },
      "apple-advertising": { name: "Advertisers and licensees pay", detail: "a fee", sentence: "Advertisers, and companies that license something from Apple, pay fees too." },
    },
    paths: {
      "apple-product-sale": { payer: "People, and stores that resell Apple products", gets: "An Apple device or accessory", pays: "They buy it" },
      "apple-subscription": { payer: "Subscribers", gets: "Digital content and services", pays: "A recurring subscription" },
      "apple-support": { payer: "AppleCare customers", gets: "Support and repair coverage", pays: "A fee for the coverage" },
      "apple-advertising": { payer: "Advertisers, and companies that license from Apple", gets: "Ad space, or the right to use something Apple licenses", pays: "Advertising or licensing fees" },
    },
  },
  MSFT: {
    accession: "0001193125-26-323660",
    sentence:
      "Microsoft gets paid for software and devices, for ongoing cloud and subscription access, for the cloud resources customers use, for advertising, and for support work.",
    short: "Microsoft gets paid for software, devices, cloud subscriptions and usage, advertising and support",
    tickets: {
      "msft-license-sale": { name: "Buyers pay for software", detail: "or for a device", sentence: "businesses, people and device makers pay for software or a device." },
      "msft-subscription": { name: "Subscribers pay", detail: "again and again", sentence: "Subscribers pay again and again for cloud software and content." },
      "msft-consumption": { name: "Cloud customers pay", detail: "for what they use", sentence: "Cloud customers pay for the computing they use." },
      "msft-advertising": { name: "Advertisers pay", detail: "a fee for ads", sentence: "Advertisers pay for ads that are shown, or for what people do after seeing them." },
      "msft-services": { name: "Support customers pay", detail: "a fee for help", sentence: "Customers who need support or consulting work pay a fee for it." },
    },
    paths: {
      "msft-license-sale": { payer: "Businesses, people and device makers", gets: "Software or a device", pays: "A license or a purchase" },
      "msft-subscription": { payer: "Organizations and people who subscribe", gets: "Ongoing cloud software or content", pays: "A recurring subscription" },
      "msft-consumption": { payer: "Cloud customers", gets: "Cloud computing they use", pays: "Paying for what they use" },
      "msft-advertising": { payer: "Advertisers", gets: "Ads shown, or actions completed from ads", pays: "Advertising fees" },
      "msft-services": { payer: "Customers who need help", gets: "Support or consulting work", pays: "A fee for the service" },
    },
  },
  WMT: {
    accession: "0000104169-26-000055",
    sentence:
      "Walmart gets paid when people buy goods in its stores, clubs and online, plus membership fees and services it sells to brands and sellers.",
    short: "Walmart gets paid when people buy goods in its stores, clubs and online, plus memberships and seller services",
    tickets: {
      "wmt-merchandise-sale": { name: "Shoppers buy goods", detail: "in stores, clubs, online", sentence: "shoppers buy goods in stores, in clubs and online." },
      "wmt-membership-fee": { name: "Members pay", detail: "a membership fee", sentence: "Walmart+ and Sam’s Club members pay a membership fee." },
      "wmt-partner-services": { name: "Brands and sellers pay", detail: "a fee for services", sentence: "Brands, marketplace sellers and suppliers pay for advertising, delivery and other services." },
    },
    paths: {
      "wmt-merchandise-sale": { payer: "Shoppers and club members", gets: "Goods bought in stores, clubs or online", pays: "They buy it" },
      "wmt-membership-fee": { payer: "Walmart+ and Sam’s Club members", gets: "Membership benefits", pays: "A membership fee" },
      "wmt-partner-services": { payer: "Brands, marketplace sellers and suppliers", gets: "Advertising, marketplace, delivery or data services", pays: "A fee for the service" },
    },
  },
};

function boundCopy(profile: BusinessModelProfile) {
  const entry = copy[profile.company.ticker];
  return entry && entry.accession === profile.filing.accession ? entry : null;
}

export function howItGetsPaid(profile: BusinessModelProfile): string {
  return boundCopy(profile)?.sentence ?? (/^.*?[.!?](\s|$)/u.exec(profile.summary)?.[0] ?? profile.summary).trim();
}

/** The completed Part 1 line: the lesson 1 sentence, condensed. */
export function howItGetsPaidShort(profile: BusinessModelProfile): string {
  return boundCopy(profile)?.short ?? howItGetsPaid(profile).replace(/[.!?]$/u, "");
}

export function plainPaths(
  profile: BusinessModelProfile,
  trace: RevenueOriginTrace,
): Array<{ id: string } & PlainPath> {
  const entry = boundCopy(profile);
  return trace.paths.map((path) => ({
    id: path.id,
    ...(entry?.paths[path.id] ?? { payer: path.counterparty, gets: path.offering, pays: path.exchange }),
  }));
}

/** Lesson 1's tickets, one per money path. Another filing falls back to the profile's own wording. */
export function payerTickets(profile: BusinessModelProfile, trace: RevenueOriginTrace): PayerTicket[] {
  const entry = boundCopy(profile);
  return trace.paths.map(
    (path) =>
      entry?.tickets[path.id] ?? { name: path.counterparty, detail: path.exchange, sentence: `${path.counterparty}: ${path.exchange}.` },
  );
}
