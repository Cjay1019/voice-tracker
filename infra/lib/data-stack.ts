import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";
import type { DomainConfig } from "./config.js";
import { audioBucketName, tableName } from "./names.js";

export interface DataStackProps extends cdk.StackProps {
  stage: "dev" | "prod";
  /** Site domain allowed to upload audio directly from the browser. */
  domain?: DomainConfig;
}

/**
 * Persistent storage: the single table for profiles and characters, and the audio bucket.
 *
 * | Item      | PK            | SK              |
 * |-----------|---------------|-----------------|
 * | Profile   | `USER#<sub>`  | `PROFILE`       |
 * | Character | `USER#<sub>`  | `CHAR#<id>`     |
 */
export class DataStack extends cdk.Stack {
  readonly table: dynamodb.TableV2;
  readonly audioBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);

    const isProd = props.stage === "prod";

    this.table = new dynamodb.TableV2(this, "Table", {
      tableName: tableName(props.stage),
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    const uploadOrigins = ["http://localhost:3000"];
    if (props.domain) uploadOrigins.push(`https://${props.domain.domainName}`);

    this.audioBucket = new s3.Bucket(this, "AudioBucket", {
      bucketName: audioBucketName(props.stage),
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: cdk.Duration.days(7) }],
      cors: [
        {
          allowedOrigins: uploadOrigins,
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.HEAD, s3.HttpMethods.POST],
          allowedHeaders: ["*"],
          exposedHeaders: ["ETag"],
          maxAge: 3000,
        },
      ],
    });

    new cdk.CfnOutput(this, "TableName", { value: this.table.tableName });
    new cdk.CfnOutput(this, "AudioBucketName", { value: this.audioBucket.bucketName });
  }
}
