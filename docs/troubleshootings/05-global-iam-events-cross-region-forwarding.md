# Troubleshooting – Global IAM Events and Cross-Region EventBridge Forwarding

## 1. Issue Description

During the implementation of centralized security monitoring, I encountered an issue with global IAM events generated in the Workload Account.

IAM is a global AWS service. However, IAM API events can be recorded in AWS CloudTrail Event History in `us-east-1`.

The initial EventBridge monitoring rule was deployed only in `eu-west-1`, on the Workload Account's default event bus.

As a result, IAM events recorded in `us-east-1` were not detected by the existing EventBridge rule and were not forwarded to the Security Account.

## 2. Initial Investigation

I first verified the CloudTrail configuration:

- CloudTrail trail was enabled.
- Multi-region logging was enabled.
- Global service events were included.
- Management events were enabled.

I then checked CloudTrail Event History in both regions.

| Region | CreatePolicy event |
|---|---|
| `eu-west-1` | Not found |
| `us-east-1` | Found |

This confirmed that the IAM event was recorded in `us-east-1`, while the existing EventBridge rule was deployed in `eu-west-1`.

The issue was therefore related to regional EventBridge event processing, not to CloudTrail logging.

**Important:** CloudTrail multi-region logging does not automatically deploy EventBridge rules across all AWS regions. EventBridge rules are regional resources and must be deployed in the region where the relevant events are received.

## 3. Initial EventBridge Architecture

The initial architecture used the following event flow:

```text
WORKLOAD ACCOUNT                  SECURITY ACCOUNT
eu-west-1                         eu-west-1

Default Event Bus
       |
       v
Security Audit Rule
       |
       v
Cross-account forwarding
       |
       v
Custom Event Bus
central-security-event-bus-v2
       |
       v
CloudWatch Logs
```

This architecture worked for the security events processed in `eu-west-1`.

However, it did not capture the IAM global events recorded in `us-east-1`, because no corresponding EventBridge rule existed in that region.

## 4. EventBridge Event-Bus Forwarding Limitation

During the investigation, I also identified an architectural limitation concerning EventBridge event-bus forwarding.

EventBridge does not support an event-bus forwarding chain in which an event is forwarded to another event bus and then forwarded again to a third event bus.

The proposed architecture would therefore not work as intended:

```text
Workload Default Event Bus
          |
          v
Security Custom Event Bus
          |
          v
Security Default Event Bus
          |
          v
CloudWatch Logs
```

The issue is not a general limitation on the number of event buses that can exist in an AWS account.

The limitation concerns forwarding events between event buses through successive forwarding stages.

To avoid this unsupported forwarding chain, the Security Account's default event bus was selected as the final receiving bus.

This allowed the receiving rule to route events directly to CloudWatch Logs.

## 5. Implemented Solution

The solution required two changes:

1. Deploy a dedicated EventBridge rule in the Workload Account in `us-east-1`.
2. Configure the Security Account's default event bus to receive the events and route them directly to CloudWatch Logs.

### 5.1 Workload Account – us-east-1

A new CDK stack, `WorkloadGlobalEventsStack`, was introduced and deployed in `us-east-1`.

It creates:

- A dedicated EventBridge rule on the Workload Account's default event bus.
- An IAM role named `EventBridgeIamGlobalForwardingRole`.
- An IAM permission allowing EventBridge to publish events to the Security Account's default event bus.

The rule reuses the existing `iamMonitoringEventPattern` to detect the following IAM API events:

- `CreatePolicy`
- `AttachRolePolicy`
- `PutRolePolicy`

The destination is:

```text
arn:aws:events:eu-west-1:631749621147:event-bus/default
```

The forwarding role is restricted to the required `events:PutEvents` permission on this destination.

### 5.2 Security Account – eu-west-1

The Security Account's default event bus was configured with a resource-based policy allowing the Workload Account to publish events.

A new EventBridge receiving rule was also created on the Security Account's default event bus.

This rule:

- Matches the selected IAM security events.
- Filters events originating from the Workload Account.
- Routes matching events directly to the existing CloudWatch Logs group.

The destination remains:

```text
/security/v2/iam
```

This approach reuses the existing CloudWatch Logs group, metric filters, and security dashboard.

No additional EventBridge event-bus forwarding stage is required.

## 6. Final Architecture

The resulting architecture is:

```text
WORKLOAD ACCOUNT                         SECURITY ACCOUNT
us-east-1                                eu-west-1

IAM API Event
     |
     v
CloudTrail Event
     |
     v
Default Event Bus
     |
     v
Global IAM Monitoring Rule
     |
     v
EventBridgeIamGlobalForwardingRole
     |
     | Cross-account / Cross-region
     |
     +------------------------------------>
                                          |
                                          v
                                  Default Event Bus
                                          |
                                          v
                                  IAM Receiving Rule
                                          |
                                          v
                                  CloudWatch Logs
                                  /security/v2/iam
                                          |
                                          v
                                  CloudWatch Metric Filters
                                          |
                                          v
                                  CloudWatch Metrics
                                          |
                                          v
                                  Security Dashboard
```

### Event Processing Responsibilities

| AWS Service | Responsibility |
|---|---|
| CloudTrail | Records IAM API activity. |
| EventBridge – Workload | Detects IAM events in `us-east-1`. |
| IAM forwarding role | Authorizes cross-account event publishing. |
| EventBridge – Security | Receives and routes events from the Workload Account. |
| CloudWatch Logs | Stores centralized IAM event records. |
| CloudWatch Metric Filters | Extract metrics from matching log events. |
| CloudWatch Metrics | Stores generated metric datapoints. |
| CloudWatch Dashboard | Displays security monitoring metrics. |

## 7. End-to-End Validation

To validate the new architecture, I created a temporary IAM policy in the Workload Account.

Test policy:

```text
E2E-EventBridge-Test-Global-20261217
```

The test was performed using the Workload Account in `us-east-1`.

The following results were verified:

1. CloudTrail recorded the `CreatePolicy` event in `us-east-1`.
2. The Workload Account's EventBridge rule detected the event.
3. EventBridge forwarded the event to the Security Account's default event bus in `eu-west-1`.
4. The Security Account's receiving rule delivered the event to `/security/v2/iam`.
5. The event appeared in CloudWatch Logs.
6. The `CreatePolicyCount` metric filter processed the event and generated a CloudWatch metric datapoint.
7. The metric datapoint appeared in the Security Account's CloudWatch Metrics and Dashboard.

The end-to-end event delivery was successfully validated.

## 8. Key Takeaways

This troubleshooting exercise highlighted several important AWS concepts:

- CloudTrail multi-region logging and EventBridge regional rules are separate mechanisms.
- Global IAM events may be recorded in `us-east-1`.
- EventBridge rules must be deployed in the region where the relevant events are received.
- Cross-account event forwarding requires sender-side IAM permissions and receiver-side event bus permissions.
- EventBridge event-bus forwarding chains have architectural limitations.
- The receiving account can route events directly from its default event bus to CloudWatch Logs.
- CloudWatch Metric Filters can process centralized JSON events without requiring additional event buses.
- Existing monitoring resources can be reused when the destination CloudWatch Logs group remains unchanged.

The final implementation preserves the existing same-region monitoring architecture while extending it to capture and centralize global IAM events from `us-east-1`.

## 9. References

- [Amazon EventBridge – Sending and receiving events between event buses](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-bus-to-event-bus.html)
- [Amazon EventBridge – Event buses](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-bus.html)
- [AWS CloudTrail – Multi-region trails](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-multi-region-trails.html)
- [Amazon CloudWatch Logs – Creating metrics from log events](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html)