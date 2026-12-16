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
import { webBucketName } from "./names.js";

export interface WebStackProps extends cdk.StackProps {
  /** Directory containing the built client (`client/build`). */
  webAssetPath: string;
  /** API Gateway endpoint URL that `/api/*` is forwarded to. */
  apiEndpoint: string;
  /** Custom domain and its us-east-1 certificate. Omit both to serve from the CloudFront domain. */
  domain?: DomainConfig;
  certificate?: acm.ICertificate;
}

/** Static hosting for the client, and the CloudFront distribution that fronts both it and the API. */
export class WebStack extends cdk.Stack {
  readonly webBucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);

    const { webAssetPath, apiEndpoint, domain, certificate } = props;
    if (Boolean(domain) !== Boolean(certificate)) {
      throw new Error("domain and certificate must be provided together.");
    }

    this.webBucket = new s3.Bucket(this, "WebBucket", {
      bucketName: webBucketName("prod"),
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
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

    // The API is served from the same domain as the client, so the browser needs no CORS.
    const apiOrigin = new origins.HttpOrigin(cdk.Fn.select(2, cdk.Fn.split("/", apiEndpoint)), {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
    });

    this.distribution = new cloudfront.Distribution(this, "Distribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        functionAssociations: [{ function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        "/api/*": {
          origin: apiOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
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
  }
}
