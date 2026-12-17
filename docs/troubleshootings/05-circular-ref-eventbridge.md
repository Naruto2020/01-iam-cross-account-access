# Troubleshooting: Circular Reference in EventBridge Bus Policy

## 1. Issue

During the implementation of cross-account EventBridge forwarding, CDK synthesis failed with the following error:

```text
CircularReferenceDetected
Unable to resolve object tree with circular reference.
```

The issue occurred while configuring the resource policy of the custom EventBridge bus in the Security account.

## 2. Context

The architecture requires the Security account's custom EventBridge bus to authorize the Workload account to publish events.

The policy statement was created using an IAM account principal:

```typescript
export const createEventBusPolicy = () => {
    return new iam.PolicyStatement({
        sid: 'AllowWorkloadAccount',
        effect: iam.Effect.ALLOW,
        actions: ['events:PutEvents'],
        principals: [
            new iam.AccountPrincipal(AWS_ACCOUNTS.WORKLOAD),
        ],
    });
};
```

Initially, the policy was attached using the `events.EventBusPolicy` construct:

```typescript
new events.EventBusPolicy(this, 'SecurityEventBusPolicy', {
    eventBus: centralSecurityEventBus,
    statement: policyStatement,
    statementId: 'AllowWorkloadAccount',
});
```

## 3. Cause

The circular-reference error appeared during CDK synthesis with this explicit `EventBusPolicy` configuration.

The exact internal reference cycle was not independently isolated. However, the error disappeared after changing the way the policy was attached to the EventBridge bus.

## 4. Resolution

Instead of creating an explicit `events.EventBusPolicy` construct, we used the EventBus resource's built-in `addToResourcePolicy()` method.

Updated implementation:

```typescript
const policyStatement = createEventBusPolicy();

centralSecurityEventBus.addToResourcePolicy(policyStatement);
```

The policy helper remained unchanged.

This approach lets CDK attach the resource policy directly to the EventBus construct and generate the corresponding CloudFormation resource.

## 5. Validation

After the change, we ran:

```bash
npm run build
npx cdk synth SecurityStack
```

Synthesis completed successfully.

The generated CloudFormation template contained an `AWS::Events::EventBusPolicy` resource with:

- **Action:** `events:PutEvents`
- **Effect:** `Allow`
- **Principal:** Workload AWS account (`494166748570`)
- **Statement ID:** `cdk-AllowWorkloadAccount`

The generated principal was:

```text
arn:aws:iam::494166748570:root
```

This represents the Workload AWS account principal, not an authorization limited to its root user.

## 6. Final Status

**Resolved at CDK synthesis level.**

The Security EventBridge bus policy is correctly represented in the synthesized CloudFormation template.

The infrastructure has not yet been deployed, so cross-account event delivery has not been tested at runtime.

## 7. Lesson Learned

When attaching a resource policy to an EventBridge bus with AWS CDK, `EventBus.addToResourcePolicy()` is an alternative to explicitly instantiating `events.EventBusPolicy`.

In this implementation, switching to `addToResourcePolicy()` resolved the synthesis error while preserving the intended cross-account authorization.