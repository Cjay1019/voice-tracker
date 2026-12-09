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

function webTemplate(stage: "dev" | "prod") {
  const app = new cdk.App();
  const certStack =
    stage === "prod"
      ? new CertStack(app, "Cert", { env: { ...env, region: "us-east-1" }, crossRegionReferences: true, domain })
      : undefined;
  const stack = new WebStack(app, "Web", {
    env,
    crossRegionReferences: true,
    stage,
    webAssetPath,
    domain: certStack && domain,
    certificate: certStack?.certificate,
  });
  return Template.fromStack(stack);
}

describe("WebStack", () => {
  it("blocks public access and requires TLS on both buckets", () => {
    const t = webTemplate("prod");
    t.resourceCountIs("AWS::S3::Bucket", 2);
    t.allResourcesProperties("AWS::S3::Bucket", {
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

  it("serves the web bucket through an origin access control", () => {
    const t = webTemplate("prod");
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

  it("restricts audio CORS to the site and local dev", () => {
    webTemplate("prod").hasResourceProperties("AWS::S3::Bucket", {
      CorsConfiguration: {
        CorsRules: [
          Match.objectLike({
            AllowedOrigins: ["http://localhost:3000", "https://app.example.com"],
            AllowedMethods: ["GET", "HEAD", "POST"],
          }),
        ],
      },
    });
  });

  it("aborts incomplete multipart uploads on the audio bucket", () => {
    webTemplate("prod").hasResourceProperties("AWS::S3::Bucket", {
      LifecycleConfiguration: {
        Rules: [Match.objectLike({ AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 } })],
      },
    });
  });

  it("retains prod audio and destroys dev audio", () => {
    const retained = (t: Template) =>
      Object.values(t.findResources("AWS::S3::Bucket", { Properties: { CorsConfiguration: Match.anyValue() } })).map(
        (r) => r.DeletionPolicy,
      );
    expect(retained(webTemplate("prod"))).toEqual(["Retain"]);
    expect(retained(webTemplate("dev"))).toEqual(["Delete"]);
  });

  it("creates alias records for the custom domain in prod", () => {
    const t = webTemplate("prod");
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({ Aliases: ["app.example.com"] }),
    });
    t.hasResourceProperties("AWS::Route53::RecordSet", { Type: "A", Name: "app.example.com." });
    t.hasResourceProperties("AWS::Route53::RecordSet", { Type: "AAAA", Name: "app.example.com." });
  });

  it("uses the CloudFront domain and creates no DNS records in dev", () => {
    const t = webTemplate("dev");
    t.resourceCountIs("AWS::Route53::RecordSet", 0);
    t.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({ Aliases: Match.absent() }),
    });
  });

  it("rejects a domain without a certificate", () => {
    const app = new cdk.App();
    expect(() => new WebStack(app, "Web", { env, stage: "prod", webAssetPath, domain })).toThrow(
      /provided together/,
    );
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
