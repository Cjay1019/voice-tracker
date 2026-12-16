import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import type { DomainConfig } from "../lib/config.js";
import { DataStack } from "../lib/data-stack.js";

const domain: DomainConfig = {
  domainName: "app.example.com",
  hostedZoneId: "Z0000000000000000000",
  hostedZoneName: "example.com",
};

function template(stage: "dev" | "prod", withDomain = false) {
  const app = new cdk.App();
  const stack = new DataStack(app, "Data", {
    env: { account: "111111111111", region: "us-east-2" },
    stage,
    domain: withDomain ? domain : undefined,
  });
  return Template.fromStack(stack);
}

const audioBucketPolicies = (t: Template) => Object.values(t.findResources("AWS::S3::Bucket"));

describe("DataStack names", () => {
  it("names the table and audio bucket after the stage", () => {
    template("prod").hasResourceProperties("AWS::DynamoDB::GlobalTable", { TableName: "voice-tracker-prod" });
    template("prod").hasResourceProperties("AWS::S3::Bucket", { BucketName: "voice-tracker-prod-audio" });
    template("dev").hasResourceProperties("AWS::DynamoDB::GlobalTable", { TableName: "voice-tracker-dev" });
    template("dev").hasResourceProperties("AWS::S3::Bucket", { BucketName: "voice-tracker-dev-audio" });
  });
});

describe("DataStack table", () => {
  it("creates an on-demand single table keyed by PK and SK", () => {
    const t = template("prod");
    t.resourceCountIs("AWS::DynamoDB::GlobalTable", 1);
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      BillingMode: "PAY_PER_REQUEST",
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      AttributeDefinitions: [
        { AttributeName: "PK", AttributeType: "S" },
        { AttributeName: "SK", AttributeType: "S" },
      ],
    });
  });

  it("enables point-in-time recovery", () => {
    template("prod").hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true } })],
    });
  });

  it("protects and retains the prod table", () => {
    const t = template("prod");
    t.hasResource("AWS::DynamoDB::GlobalTable", { DeletionPolicy: "Retain" });
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ DeletionProtectionEnabled: true })],
    });
  });

  it("lets the dev table be destroyed", () => {
    const t = template("dev");
    t.hasResource("AWS::DynamoDB::GlobalTable", { DeletionPolicy: "Delete" });
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ DeletionProtectionEnabled: false })],
    });
  });
});

describe("DataStack audio bucket", () => {
  it("blocks public access and requires TLS", () => {
    const t = template("prod");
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

  it("restricts CORS to the site and local dev", () => {
    template("prod", true).hasResourceProperties("AWS::S3::Bucket", {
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

  it("allows only local dev origins when there is no custom domain", () => {
    template("dev").hasResourceProperties("AWS::S3::Bucket", {
      CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: ["http://localhost:3000"] })] },
    });
  });

  it("aborts incomplete multipart uploads", () => {
    template("prod").hasResourceProperties("AWS::S3::Bucket", {
      LifecycleConfiguration: {
        Rules: [Match.objectLike({ AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 } })],
      },
    });
  });

  it("retains prod audio and destroys dev audio", () => {
    expect(audioBucketPolicies(template("prod")).map((r) => r.DeletionPolicy)).toEqual(["Retain"]);
    expect(audioBucketPolicies(template("dev")).map((r) => r.DeletionPolicy)).toEqual(["Delete"]);
  });
});
