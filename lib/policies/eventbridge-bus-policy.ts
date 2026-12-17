import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { AWS_ACCOUNTS } from '../config/accounts';


// Security account: EventBridge bus resource policy
export const createEventBusPolicy  = (eventBusArn: string) => {

    const eventBusPolicy = new iam.PolicyStatement({
        sid: 'AllowWorkloadAccount',
        effect: iam.Effect.ALLOW,
        actions: ["events:PutEvents"],
        principals:[new iam.AccountPrincipal(AWS_ACCOUNTS.WORKLOAD)],
        resources: [eventBusArn],
    });

    return eventBusPolicy;
};

// Workload account: forwarding role permissions policy
export const createEventBridgeForwardingPolicy = (
    securityEventBusArn: string
) => {
    return new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['events:PutEvents'],
        resources: [securityEventBusArn],
    });
};