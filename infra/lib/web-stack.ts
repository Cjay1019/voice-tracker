import * as cdk from "aws-cdk-lib";
import type * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as targets from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import type { DomainConfig } from "./config.js";

export interface WebStackProps extends cdk.StackProps {
  stage: "dev" | "prod";
  /** Directory containing the built client (`client/build`). */
  webAssetPath: string;
  /** Custom domain and its us-east-1 certificate. Omit both to serve from the CloudFront domain. */
  domain?: DomainConfig;
  certificate?: acm.ICertificate;
}

/** Static hosting, audio storage, and the CloudFront distribution in front of them. */
export class WebStack extends cdk.Stack {
  readonly webBucket: s3.Bucket;
  readonly audioBucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);

    const { stage, webAssetPath, domain, certificate } = props;
    if (Boolean(domain) !== Boolean(certificate)) {
      throw new Error("domain and certificate must be provided together.");
    }

    this.webBucket = new s3.Bucket(this, "WebBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const audioOrigins = ["http://localhost:3000"];
    if (domain) audioOrigins.push(`https://${domain.domainName}`);

    this.audioBucket = new s3.Bucket(this, "AudioBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: stage !== "prod",
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: cdk.Duration.days(7) }],
      cors: [
        {
          allowedOrigins: audioOrigins,
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.HEAD, s3.HttpMethods.POST],
          allowedHeaders: ["*"],
          exposedHeaders: ["ETag"],
          maxAge: 3000,
        },
      ],
    });

    // Rewrites extensionless paths to the SPA entry point. Attached to the default
    // behavior only, so other behaviors (e.g. /api/*) are unaffected.
    const spaRewrite = new cloudfront.Function(this, "SpaRewrite", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        [
          "function handler(event) {",
          "  var request = event.request;",
          '  if (request.uri.indexOf(".") === -1) request.uri = "/index.html";',
          "  return request;",
          "}",
        ].join("\n"),
      ),
    });

    this.distribution = new cloudfront.Distribution(this, "Distribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        functionAssociations: [{ function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      domainNames: domain ? [domain.domainName] : undefined,
      certificate,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });

    // Hashed build output is immutable; everything else revalidates on each request.
    const assets = new s3deploy.BucketDeployment(this, "DeployAssets", {
      sources: [s3deploy.Source.asset(webAssetPath)],
      destinationBucket: this.webBucket,
      exclude: ["*"],
      include: ["static/*"],
      cacheControl: [s3deploy.CacheControl.fromString("public,max-age=31536000,immutable")],
    });

    const shell = new s3deploy.BucketDeployment(this, "DeployShell", {
      sources: [s3deploy.Source.asset(webAssetPath)],
      destinationBucket: this.webBucket,
      exclude: ["static/*"],
      cacheControl: [s3deploy.CacheControl.fromString("no-cache")],
      distribution: this.distribution,
      distributionPaths: ["/*"],
    });
    shell.node.addDependency(assets);

    if (domain) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, "Zone", {
        hostedZoneId: domain.hostedZoneId,
        zoneName: domain.hostedZoneName,
      });
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(this.distribution));
      new route53.ARecord(this, "AliasA", { zone, recordName: domain.domainName, target });
      new route53.AaaaRecord(this, "AliasAAAA", { zone, recordName: domain.domainName, target });
    }

    new cdk.CfnOutput(this, "SiteUrl", {
      value: domain ? `https://${domain.domainName}` : `https://${this.distribution.distributionDomainName}`,
    });
    new cdk.CfnOutput(this, "DistributionId", { value: this.distribution.distributionId });
    new cdk.CfnOutput(this, "WebBucketName", { value: this.webBucket.bucketName });
    new cdk.CfnOutput(this, "AudioBucketName", { value: this.audioBucket.bucketName });
  }
}
