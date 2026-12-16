/**
 * Physical names for the resources people look at in the console. The table and buckets are
 * stateful, so renaming one replaces it: CloudFormation creates the new resource and the
 * retained old one has to be cleaned up by hand. S3 names are global, so check availability
 * before changing them.
 */
export const tableName = (stage: string) => `voice-tracker-${stage}`;
export const audioBucketName = (stage: string) => `voice-tracker-${stage}-audio`;
export const webBucketName = (stage: string) => `voice-tracker-${stage}-web`;

/** `createCharacter` becomes `voice-tracker-prod-create-character`. */
export const functionName = (stage: string, routeName: string) =>
  `voice-tracker-${stage}-${routeName.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
