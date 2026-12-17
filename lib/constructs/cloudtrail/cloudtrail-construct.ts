import * as cloudtrail from 'aws-cdk-lib/aws-cloudtrail';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { CLOUDTRAIL_TRAIL_NAME } from '../../config/accounts';


export const cloudtrailConstruct = (scope: Construct, logBucket: s3.IBucket ) => {
    const trail =  new cloudtrail.Trail(scope, 'CloudTrail', {
        bucket: logBucket,
        enableFileValidation: true,
        trailName: CLOUDTRAIL_TRAIL_NAME
    });

    return trail;
};
