import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { AWS_REGION, AWS_ACCOUNTS, CLOUDTRAIL_TRAIL_NAME } from '../config/accounts';

export const createAuditLogRolePolicies = (bucket: s3.IBucket) => ({
    s3AclPolicy: new iam.PolicyStatement({
       actions: ["s3:GetBucketAcl"],
       resources: [bucket.bucketArn],

       principals: [
          new iam.ServicePrincipal('cloudtrail.amazonaws.com')
       ],

       conditions: {
           "StringEquals": {
               'aws:SourceArn': `arn:aws:cloudtrail:${AWS_REGION.eu_west_1}:${AWS_ACCOUNTS.WORKLOAD}:trail/${CLOUDTRAIL_TRAIL_NAME}`
           }
        }

    }),

    s3AddLogsPolicy: new iam.PolicyStatement({
        actions: ["s3:PutObject"],

        resources: [`${bucket.bucketArn}/AWSLogs/${AWS_ACCOUNTS.WORKLOAD}/*`],

        principals: [
          new iam.ServicePrincipal('cloudtrail.amazonaws.com')
        ],

        conditions: {
           "StringEquals": {
               's3:x-amz-acl': 'bucket-owner-full-control',
               'aws:SourceArn': `arn:aws:cloudtrail:${AWS_REGION.eu_west_1}:${AWS_ACCOUNTS.WORKLOAD}:trail/${CLOUDTRAIL_TRAIL_NAME}`
           }
        }
    }),
});
