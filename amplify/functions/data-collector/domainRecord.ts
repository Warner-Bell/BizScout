/**
 * RDAP Domain Record Lookup
 * Free, public, keyless replacement for WHOIS. Uses the rdap.org bootstrap
 * service, which redirects each query to the authoritative registry (e.g.
 * Verisign for .com) and returns structured JSON.
 *
 * Endpoint: https://rdap.org/domain/{domain}
 * Docs: https://about.rdap.org/
 *
 * Provides domain age (registration date), registrar, and nameserver
 * infrastructure - useful signals for company maturity and hosting choices
 * without needing to scrape or parse legacy WHOIS text.
 */

import type { CollectedDataSource } from './types';

interface RdapEvent {
  eventAction: string;
  eventDate: string;
}

interface RdapEntityVcard {
  vcardArray?: [
    string,
    Array<[string, Record<string, unknown>, string, string]>,
  ];
}

interface RdapResponse {
  ldhName?: string;
  handle?: string;
  status?: string[];
  events?: RdapEvent[];
  nameservers?: Array<{ ldhName?: string }>;
  secureDNS?: { delegationSigned?: boolean };
  entities?: Array<RdapEntityVcard & { roles?: string[] }>;
}

function extractDomain(website: string): string {
  try {
    const url = new URL(
      website.startsWith('http') ? website : `https://${website}`
    );
    return url.hostname.replace(/^www\./, '');
  } catch {
    return website.replace(/^www\./, '').split('/')[0];
  }
}

function findVcardValue(
  entity: RdapEntityVcard,
  field: string
): string | undefined {
  const vcard = entity.vcardArray?.[1];
  if (!vcard) return undefined;
  const entry = vcard.find((v) => v[0] === field);
  return entry ? String(entry[3]) : undefined;
}

/**
 * Look up public domain registration data for a company's website domain.
 * Returns null (not an error) if the domain's registry doesn't expose RDAP
 * or the lookup otherwise fails - this is a supplementary signal, not
 * required for a usable analysis.
 */
export async function lookupDomainRecord(
  website: string
): Promise<CollectedDataSource | null> {
  const domain = extractDomain(website);
  if (!domain) return null;

  try {
    console.log(`Looking up RDAP domain record for: ${domain}`);

    const response = await fetch(`https://rdap.org/domain/${domain}`, {
      headers: {
        Accept: 'application/rdap+json',
        'User-Agent': 'BizScout/1.0',
      },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
    });

    if (!response.ok) {
      console.log(`RDAP lookup returned ${response.status} for ${domain}`);
      return null;
    }

    const data: RdapResponse = await response.json();

    const registrationEvent = data.events?.find(
      (e) => e.eventAction === 'registration'
    );
    const expirationEvent = data.events?.find(
      (e) => e.eventAction === 'expiration'
    );
    const lastChangedEvent = data.events?.find(
      (e) => e.eventAction === 'last changed'
    );

    const registrarEntity = data.entities?.find((e) =>
      e.roles?.includes('registrar')
    );
    const registrarName = registrarEntity
      ? findVcardValue(registrarEntity, 'fn')
      : undefined;

    const registrationDate = registrationEvent?.eventDate;
    const domainAgeYears = registrationDate
      ? Math.floor(
          (Date.now() - new Date(registrationDate).getTime()) /
            (1000 * 60 * 60 * 24 * 365)
        )
      : undefined;

    console.log(`✓ RDAP: domain record found for ${domain}`);

    return {
      sourceType: 'DOMAIN_RECORD' as const,
      content: {
        source: 'RDAP (Registration Data Access Protocol)',
        domain,
        registrar: registrarName,
        registrationDate,
        expirationDate: expirationEvent?.eventDate,
        lastChangedDate: lastChangedEvent?.eventDate,
        domainAgeYears,
        nameservers: (data.nameservers || [])
          .map((ns) => ns.ldhName)
          .filter(Boolean),
        dnssecEnabled: data.secureDNS?.delegationSigned ?? false,
        note: 'Domain age and registrar are indirect signals only - not proof of company age or size.',
      },
      // Structural/registry data is highly reliable but indirect.
      reliability: 0.8,
      url: `https://rdap.org/domain/${domain}`,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('RDAP domain lookup error:', error);
    return null;
  }
}
