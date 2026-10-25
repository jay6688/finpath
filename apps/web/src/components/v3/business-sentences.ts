import type { BusinessModelProfile, RevenueOriginTrace } from "@/content/business-models";

// Plain-language copy for the Business Model lesson. Every sentence and row
// only restates the money paths in that company's reviewed profile: no amounts,
// no rankings. Each entry is bound to the filing it was written from; if the
// reviewed filing changes, the profile's own wording is used instead.

type PlainPath = { payer: string; gets: string; pays: string };

// `short` is the completed Part 1 checkup line: the same paths, fewer words.
const copy: Record<string, { accession: string; sentence: string; short: string; paths: Record<string, PlainPath> }> = {
  AAPL: {
    accession: "0000320193-25-000079",
    sentence:
      "Apple gets paid when people buy its devices, and again when they pay for services such as subscriptions, AppleCare, advertising or licensing.",
    short: "Apple gets paid when people buy its devices, and again when they pay for services.",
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
    short: "Microsoft gets paid for software and devices, for cloud subscriptions and usage, and for advertising and support.",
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
    short: "Walmart gets paid when people buy goods in its stores, clubs and online, plus memberships and seller services.",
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
  return boundCopy(profile)?.short ?? howItGetsPaid(profile);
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
