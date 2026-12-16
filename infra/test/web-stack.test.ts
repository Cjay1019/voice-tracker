import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { CertStack } from "../lib/cert-stack.js";
import type { DomainConfig } from "../lib/config.js";
import { WebStack } from "../lib/web-stack.js";

const env = { account: "111111111111", region: "us-east-2" };
const apiEndpoint = "https://abc123.execute-api.us-east-2.amazonaws.com";
const domain: DomainConfig = {
  domainName: "app.example.com",
  hostedZoneId: "Z0000000000000000000",
  hostedZoneName: "example.com",
};

let webAssetPath: string;

beforeAll(() => {
  webAssetPath = mkdtempSync(join(tmpdir(), "web-build-"));
  mkdirSync(join(webAssetPath, "static"));
  writeFileSync(join(webAssetPath, "index.html"), "<html></html>");
  writeFileSync(join(webAssetPath, "static", "main.js"), "");
});

function webTemplate(withDomain: boolean) {
  const app = new cdk.App();
  const certStack = withDomain
    ? new CertStack(app, "Cert", { env: { ...env, region: "us-east-1" }, crossRegionReferences: true, domain })
    : undefined;
  const stack = new WebStack(app, "Web", {
    env,
    crossRegionReferences: true,
    webAssetPath,
    apiEndpoint,
    domain: certStack && domain,
    certificate: certStack?.certificate,
  });
  return Template.fromStack(stack);
}

describe("WebStack", () => {
  it("blocks public access and requires TLS on the web bucket", () => {
    const t = webTemplate(true);
    t.resourceCountIs("AWS::S3::Bucket", 1);
    t.hasResourceProperties("AWS::S3::Bucket", { BucketName: "voice-tracker-prod-web" });
    t.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    t.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Effect: "Deny", Condition: { Bool: { "aws:SecureTransport": "false" } } }),
        ]),
      },
    });
  });

  it("serves the web bucket through an origin access control with SPA path rewriting", () => {
    const t = webTemplate(true);
    t.resourceCountIs("AWS::CloudFront::OriginAccessControl", 1);
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: "redirect-to-https",
          FunctionAssociations: [Match.objectLike({ EventType: "viewer-request" })],
        }),
      }),
    });
  });

  it("forwards /api/* to the API uncached, over HTTPS, without the SPA rewrite", () => {
    const t = webTemplate(true);
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: "/api/*",
            ViewerProtocolPolicy: "https-only",
            AllowedMethods: ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"],
            FunctionAssociations: Match.absent(),
          }),
        ],
        Origins: Match.arrayWith([
          Match.objectLike({
            DomainName: "abc123.execute-api.us-east-2.amazonaws.com",
            CustomOriginConfig: Match.objectLike({ OriginProtocolPolicy: "https-only" }),
          }),
        ]),
      }),
    });
  });

  it("creates alias records for the custom domain", () => {
    const t = webTemplate(true);
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({ Aliases: ["app.example.com"] }),
    });
    t.hasResourceProperties("AWS::Route53::RecordSet", { Type: "A", Name: "app.example.com." });
    t.hasResourceProperties("AWS::Route53::RecordSet", { Type: "AAAA", Name: "app.example.com." });
  });

  it("uses the CloudFront domain and creates no DNS records without a custom domain", () => {
    const t = webTemplate(false);
    t.resourceCountIs("AWS::Route53::RecordSet", 0);
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({ Aliases: Match.absent() }),
    });
  });

  it("rejects a domain without a certificate", () => {
    const app = new cdk.App();
    expect(() => new WebStack(app, "Web", { env, webAssetPath, apiEndpoint, domain })).toThrow(/provided together/);
  });
});

describe("CertStack", () => {
  it("requests a DNS-validated certificate for the domain", () => {
    const app = new cdk.App();
    const stack = new CertStack(app, "Cert", { env: { ...env, region: "us-east-1" }, domain });
    Template.fromStack(stack).hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "app.example.com",
      ValidationMethod: "DNS",
    });
  });
});
