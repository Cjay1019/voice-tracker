export interface DomainConfig {
  /** Fully qualified site domain, e.g. `app.example.com`. */
  domainName: string;
  hostedZoneId: string;
  /** Route 53 hosted zone name, e.g. `example.com`. */
  hostedZoneName: string;
}

/** Reads the custom domain settings from the process environment. */
export function resolveDomain(): DomainConfig {
  const domainName = process.env.DOMAIN_NAME;
  const hostedZoneId = process.env.HOSTED_ZONE_ID;
  const hostedZoneName = process.env.HOSTED_ZONE_NAME;

  if (!domainName || !hostedZoneId || !hostedZoneName) {
    throw new Error("DOMAIN_NAME, HOSTED_ZONE_ID and HOSTED_ZONE_NAME must be set for the prod stage.");
  }
  return { domainName, hostedZoneId, hostedZoneName };
}
