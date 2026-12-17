# Monitoring and Audit Architecture

## Objective

Describe the centralized security monitoring architecture across AWS accounts. The solution collects audit logs, forwards selected security-related events to a dedicated Security account, and provides visibility through CloudWatch metrics and dashboards.

## 1. Account Responsibilities

| Account | Responsibility |
|---|---|
| Management | AWS Organization administration and IAM Identity Center |
| Workload | Generates AWS API activity and forwards selected security events |
| Security | Centralized audit-log storage, event processing, and security monitoring |

## 2. Monitoring Architecture

The architecture uses two complementary pipelines.

### 2.1 Centralized Audit Logging

- **AWS CloudTrail:** Records Workload account management API activity across regions, including global service events.
- **Amazon S3:** Stores CloudTrail audit logs centrally in the Security account.
- **S3 Object Lock:** Protects stored audit logs through a default 90-day compliance retention period.

CloudTrail delivers its logs directly to the centralized S3 bucket:

`cloudtrail-audit-631749621147-euw1-v2`

The bucket also uses versioning, server-side encryption (SSE-S3), public-access blocking, and SSL enforcement.

### 2.2 Cross-Account Security Event Monitoring

- **Amazon EventBridge:** Detects selected CloudTrail events in the Workload account and forwards matching events to the Security account.
- **Cross-account event bus:** Receives events through `central-security-event-bus-v2`.
- **Security-side EventBridge rules:** Route received events to their corresponding CloudWatch log groups.
- **Amazon CloudWatch Logs:** Stores selected events for inspection and metric extraction.
- **CloudWatch Metric Filters:** Extract numerical metrics from matching log events.
- **Amazon CloudWatch Dashboard:** Displays security activity through dedicated monitoring widgets.

The current implementation monitors these events:

| Category | Event source | Event names |
|---|---|---|
| CloudTrail configuration | `cloudtrail.amazonaws.com` | `StopLogging`, `DeleteTrail`, `UpdateTrail` |
| IAM policy changes | `iam.amazonaws.com` | `CreatePolicy`, `AttachRolePolicy`, `PutRolePolicy` |

The corresponding CloudWatch log groups are:

- `/security/v2/cloudtrail`
- `/security/v2/iam`

Each log group has a 30-day retention period.

Six metric filters track the selected events:

- `StopLoggingCount`
- `DeleteTrailCount`
- `UpdateTrailCount`
- `CreatePolicyCount`
- `AttachRolePolicyCount`
- `PutRolePolicyCount`

The `security-audit-dashboard` dashboard displays these metrics in two graph widgets: CloudTrail Configuration Changes and IAM Policy Changes.

## 3. Example Detection Scenario — Future Enhancement

A possible future detection scenario is identifying repeated failed IAM user deletion attempts.

Example conditions:

- Event source: `iam.amazonaws.com`
- Event name: `DeleteUser`
- Error code: `AccessDenied`
- Threshold: 50 failed attempts within two minutes.

Expected flow:

1. CloudTrail records the API attempts in the Workload account.
2. EventBridge detects matching events using an appropriate event pattern.
3. Matching events are forwarded to the Security account.
4. A CloudWatch metric filter extracts the relevant failed attempts from the corresponding log events.
5. A CloudWatch Alarm evaluates the metric against the configured threshold.
6. An alarm action can trigger an SNS notification.

**Implementation note:** This scenario is not part of the current monitoring configuration. It requires additional event rules, metric filters, alarms, and potentially SNS integration.

## 4. End-to-End Architecture

The current architecture separates audit storage from event-based monitoring:

**Audit logging pipeline**

`Workload CloudTrail → Security S3 audit bucket`

**Security monitoring pipeline**

`Workload CloudTrail events → Workload EventBridge rule → Security EventBridge bus → Security EventBridge rules → CloudWatch Logs → Metric Filters → CloudWatch Dashboard`

This separation provides centralized, durable audit-log storage while allowing selected security events to be processed and monitored independently.

## 5. Implementation Status

| Component | Status |
|---|---|
| CloudTrail management-event logging | Deployed |
| Multi-region CloudTrail configuration | Deployed |
| Centralized S3 audit storage | Deployed |
| S3 versioning and SSE-S3 encryption | Deployed |
| S3 Object Lock — 90-day compliance retention | Deployed |
| Cross-account EventBridge forwarding | Deployed |
| Security-side EventBridge rules | Deployed |
| CloudWatch log groups and retention | Deployed |
| Six CloudWatch metric filters | Deployed |
| CloudWatch security dashboard | Deployed |
| End-to-end event forwarding and metric generation | Not yet verified |
| CloudWatch Alarms | Postponed to V2 |
| SNS notifications | Postponed to V2 |
| Additional detection scenarios | Future enhancement |

**Verification note:** CloudTrail delivery to the centralized S3 bucket has been verified. The EventBridge rules, targets, forwarding role, and permissions have also been inspected. However, the CloudWatch log groups had no log streams during the latest verification. End-to-end event forwarding and metric generation therefore remain to be demonstrated.

## 6. Future Improvements — V2

Potential improvements include:

- CloudWatch Alarms for threshold-based security detection.
- SNS notifications for actionable alerts.
- Additional IAM and CloudTrail event categories.
- More granular detection scenarios, including failed API attempts.
- CloudWatch Logs Insights for detailed event investigation.
- Expanded monitoring and multi-region routing capabilities.
- Automated infrastructure testing.

## 7. Cost and Security Constraints

No additional monitoring infrastructure or potentially billable feature should be enabled without first reviewing its AWS pricing, free-tier eligibility, and potential ongoing charges.

In particular, CloudWatch Logs ingestion and storage, custom metrics, alarms, SNS notifications, and additional CloudTrail event types must be evaluated before implementation.

Any feature that could introduce additional costs requires explicit approval before deployment.