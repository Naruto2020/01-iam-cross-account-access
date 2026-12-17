# 09 — Centralized CloudTrail Audit Logging and Cross-Account EventBridge Monitoring

## 1. Objective and AWS Accounts

This implementation establishes a centralized audit logging and security monitoring architecture across three AWS accounts.

- **Management:** AWS Organizations management and IAM Identity Center.
- **Security:** centralized audit storage and security monitoring.
- **Workload:** CloudTrail activity recording and security event forwarding.

| Account | Account ID | Responsibility |
|---|---|---|
| Management | `362403300269` | Organization management |
| Security | `631749621147` | Audit storage and monitoring |
| Workload | `494166748570` | Workload resources and API activity |

**AWS Region:** `eu-west-1`

The implementation uses CloudTrail, S3, EventBridge, IAM and CloudWatch.

The objective is to demonstrate how audit logs and selected security events can be collected in a Workload account and centrally managed in a separate Security account.

**Status:** Infrastructure deployed. S3 log delivery verified. EventBridge and CloudWatch configurations verified. End-to-end event delivery and metric generation still require runtime validation.

---

## 2. Centralized Audit Storage — Security Account

### 2.1 S3 audit bucket

The Security account hosts the centralized audit bucket:

`cloudtrail-audit-631749621147-euw1-v2`

The bucket receives CloudTrail log files from the Workload account.

| Configuration | Value |
|---|---|
| Public access | Blocked |
| Encryption | SSE-S3 (`AES256`) |
| Versioning | Enabled |
| Object Lock | Enabled |
| Retention mode | Compliance |
| Default retention | 90 days |
| HTTPS enforcement | Enabled |

Object Lock Compliance protects retained object versions against deletion or modification during the retention period, including by the account root user.

### 2.2 Bucket policy

The bucket policy authorizes the CloudTrail service to:

- Verify bucket ownership using `s3:GetBucketAcl`.
- Deliver log files using `s3:PutObject`.

The policy restricts delivery to the expected Workload trail through `aws:SourceArn` and requires the `bucket-owner-full-control` ACL.

The permitted log prefix is:

`AWSLogs/494166748570/*`

### 2.3 Delivery verification

CloudTrail log files and digest files were observed in the Security bucket under:

`AWSLogs/494166748570/CloudTrail/eu-west-1/`

This confirms successful CloudTrail-to-S3 delivery.

---

## 3. CloudTrail Configuration — Workload Account

A multi-Region CloudTrail trail named `workload-account-trail` was deployed in the Workload account.

| Configuration | Value |
|---|---|
| Trail name | `workload-account-trail` |
| Destination | Security S3 audit bucket |
| Multi-Region | Enabled |
| Global service events | Included |
| Log file validation | Enabled |
| Event selection | Management events |
| Data events | Not configured |

CloudTrail records management API activity, including read and write management events.

Examples include IAM policy modifications, CloudTrail configuration changes and EC2 management operations.

The trail is account-level, not an organization trail.

**Runtime verification:** `IsLogging = true`, with CloudTrail log files successfully delivered to the Security bucket.

---

## 4. Cross-Account EventBridge Architecture

The EventBridge implementation has two responsibilities:

1. Filter selected security events in Workload.
2. Forward matching events to the Security account for centralized monitoring.

### 4.1 Security custom event bus

The Security account hosts the custom event bus:

`central-security-event-bus-v2`

Its resource policy authorizes the Workload account (`494166748570`) to publish events using:

`events:PutEvents`

The permission is restricted to this specific event bus.

### 4.2 Workload forwarding role

The Workload account contains the IAM role:

`EventBridgeForwardingRole`

Its trust policy allows the EventBridge service (`events.amazonaws.com`) to assume the role.

Its identity-based policy grants only:

- Action: `events:PutEvents`
- Resource: `arn:aws:events:eu-west-1:631749621147:event-bus/central-security-event-bus-v2`

This provides the identity-based permission required for cross-account event forwarding.

The role's trust policy and inline permissions were verified using AWS CLI.

### 4.3 Workload event filtering

The EventBridge rule `SecurityAuditRule` is deployed on the Workload default event bus.

It selects six CloudTrail management API events in two categories:

| Category | Event source | API event names |
|---|---|---|
| CloudTrail configuration | `cloudtrail.amazonaws.com` | `StopLogging`, `DeleteTrail`, `UpdateTrail` |
| IAM policy modifications | `iam.amazonaws.com` | `CreatePolicy`, `AttachRolePolicy`, `PutRolePolicy` |

The event pattern uses `AWS API Call via CloudTrail`, the originating service and the API event name to identify matching events.

Other management events remain available through CloudTrail S3 delivery but are not forwarded by this rule.

### 4.4 Cross-account target

The rule forwards matching events to:

`central-security-event-bus-v2`

The target references `EventBridgeForwardingRole`, which EventBridge assumes automatically during delivery.

The deployed rule, target ARN and role ARN were verified.

---

## 5. Security-Side Event Processing — Security Account

Two EventBridge rules were deployed on `central-security-event-bus-v2`.

| Monitoring rule | Selected events | CloudWatch target |
|---|---|---|
| CloudTrail monitoring | `StopLogging`, `DeleteTrail`, `UpdateTrail` | `/security/v2/cloudtrail` |
| IAM monitoring | `CreatePolicy`, `AttachRolePolicy`, `PutRolePolicy` | `/security/v2/iam` |

These rules separate CloudTrail configuration monitoring from IAM policy monitoring.

Both rules are enabled, and their CloudWatch Log Group targets were verified.

The end-to-end delivery of a matching event still needs to be tested.

---

## 6. CloudWatch Monitoring — Security Account

CloudWatch provides the centralized monitoring and visualization layer.

### 6.1 Log Groups

Two Log Groups were deployed with a 30-day retention period.

| Log Group | Purpose |
|---|---|
| `/security/v2/cloudtrail` | Selected CloudTrail configuration events |
| `/security/v2/iam` | Selected IAM policy events |

Their existence and retention configuration were verified.

At the last verification, both Log Groups contained no log streams. This means successful runtime ingestion has not yet been demonstrated.

### 6.2 Metric Filters

Six CloudWatch Metric Filters were deployed.

| Log Group | Metric Filters |
|---|---|
| `/security/v2/cloudtrail` | `StopLoggingCount`, `DeleteTrailCount`, `UpdateTrailCount` |
| `/security/v2/iam` | `CreatePolicyCount`, `AttachRolePolicyCount`, `PutRolePolicyCount` |

Metric Filters extract numerical metrics from matching events already ingested into CloudWatch Logs.

The processing sequence is:

1. EventBridge delivers an event to a Log Group.
2. CloudWatch Logs receives the event.
3. The corresponding Metric Filter evaluates it.
4. A matching event contributes to a CloudWatch metric.

### 6.3 CloudWatch Dashboard

The Security account hosts the dashboard:

`security-audit-dashboard`

It contains two graph widgets:

| Widget | Metrics |
|---|---|
| CloudTrail Configuration Changes | `StopLoggingCount`, `DeleteTrailCount`, `UpdateTrailCount` |
| IAM Policy Changes | `CreatePolicyCount`, `AttachRolePolicyCount`, `PutRolePolicyCount` |

All six metrics use the `Sum` statistic with a five-minute period.

The dashboard is deployed. Actual metric visualization depends on successful event ingestion and Metric Filter processing.

**V1 scope:** CloudWatch Logs, Metric Filters and Dashboard are included. CloudWatch Alarms and SNS notifications are postponed.

---

## 7. End-to-End Architecture

The implementation has two independent paths originating from CloudTrail.

### Path A — Audit log storage

1. CloudTrail records Workload management API activity.
2. CloudTrail delivers log files directly to the Security S3 bucket.
3. S3 stores the logs with encryption, versioning and Object Lock Compliance retention.

This path has been verified at runtime.

### Path B — Security event monitoring

1. CloudTrail management events become available on the Workload default EventBridge bus.
2. `SecurityAuditRule` filters the six selected API events.
3. EventBridge assumes `EventBridgeForwardingRole`.
4. Matching events are forwarded to `central-security-event-bus-v2`.
5. Security-side EventBridge rules route events to their respective CloudWatch Log Groups.
6. Metric Filters extract security metrics.
7. `security-audit-dashboard` visualizes the metrics.

The infrastructure for this monitoring path has been deployed and its configuration verified. End-to-end event delivery and metric generation remain to be demonstrated.

### Architecture overview

```text
                  WORKLOAD ACCOUNT
                         |
                      CloudTrail
                         |
             +-----------+-----------+
             |                       |
             v                       v
        S3 delivery             EventBridge
             |                 SecurityAuditRule
             |                       |
             v                       v
       SECURITY S3           Forwarding IAM Role
                                     |
                                     v
                         SECURITY ACCOUNT
                                     |
                         central-security-event-bus-v2
                                     |
                         +-----------+-----------+
                         |                       |
                         v                       v
                   CloudTrail rule           IAM rule
                         |                       |
                         v                       v
                  CloudWatch Logs        CloudWatch Logs
                         |                       |
                         v                       v
                   Metric Filters         Metric Filters
                         |                       |
                         +-----------+-----------+
                                     |
                                     v
                            CloudWatch Dashboard
```

The S3 path stores durable audit records. The EventBridge path forwards selected event objects for monitoring. These are independent delivery mechanisms.

---

## 8. CDK Implementation Structure

The infrastructure is organized into the existing CDK project.

| Component | Responsibility |
|---|---|
| `SecurityStack` | S3 audit bucket, custom event bus, monitoring rules, Log Groups, Metric Filters and Dashboard |
| `WorkloadStack` | CloudTrail, forwarding role and Workload EventBridge rule |
| `IdentityCenterStack` | CDK-managed IAM Identity Center resources |
| `cloudtrail-construct.ts` | CloudTrail creation |
| `audit-bucket-policy.ts` | S3 delivery permissions |
| `eventbridge-bus-policy.ts` | EventBridge resource policy |
| `security-audit-event-pattern.ts` | Selected security event patterns |

The separation between infrastructure and event patterns keeps filtering logic independent from the stack definitions.

---

## 9. Deployment and Validation

### 9.1 Deployment status

| Component | Account | Status |
|---|---|---|
| S3 audit bucket and policy | Security | Deployed and verified |
| CloudTrail trail | Workload | Deployed and verified |
| Security custom event bus and policy | Security | Deployed and verified |
| Forwarding IAM role and permissions | Workload | Deployed and verified |
| Workload EventBridge rule and target | Workload | Deployed and verified |
| Security-side EventBridge rules | Security | Deployed and verified |
| CloudWatch Log Groups | Security | Deployed and verified |
| Six Metric Filters | Security | Deployed |
| CloudWatch Dashboard | Security | Deployed |

### 9.2 Remaining runtime validation

The following end-to-end test remains:

- Trigger a matching CloudTrail management event.
- Verify that Workload EventBridge forwards it to the Security event bus.
- Confirm delivery to the corresponding CloudWatch Log Group.
- Confirm log stream creation and event ingestion.
- Verify that the corresponding Metric Filter generates a metric.
- Confirm that the metric appears in the CloudWatch Dashboard.

Until this test is completed, successful EventBridge-to-CloudWatch event delivery must not be considered proven.

### 9.3 Cost considerations

The implementation uses CloudTrail management events without data event selectors, EventBridge, S3, CloudWatch Logs, Metric Filters and a Dashboard.

AWS pricing and free-tier eligibility must be considered before expanding the monitoring scope or enabling additional services.

No additional potentially billable feature should be deployed without cost review and explicit approval.

---

## 10. V1 Scope and V2 Roadmap

### V1 — Implemented

- Centralized CloudTrail audit logging.
- Protected S3 storage with Object Lock.
- Cross-account EventBridge forwarding.
- Security-side event filtering.
- CloudWatch Logs centralization.
- Six CloudWatch Metric Filters.
- CloudWatch Dashboard with two monitoring graphs.

The remaining V1 task is end-to-end runtime validation.

### V2 — Planned improvements

**1. CI/CD with GitHub Actions and AWS OIDC**

Implement a secure CI/CD pipeline to automate CDK infrastructure validation and deployment.

Planned capabilities:

- Create GitHub Actions workflows for CDK synthesis and deployment.
- Configure authentication between GitHub Actions and AWS using OpenID Connect (OIDC).
- Create dedicated AWS IAM deployment roles that GitHub Actions can assume through OIDC federation.
- Apply least-privilege permissions to deployment roles.
- Use AWS STS `AssumeRoleWithWebIdentity` to obtain temporary credentials.
- Avoid storing long-lived AWS access keys or permanent AWS credentials in GitHub repository secrets.
- Separate deployment permissions and workflows for the Security and Workload accounts where appropriate.

The objective is to automate infrastructure deployment while maintaining secure, short-lived authentication between GitHub and AWS.

**2. CloudWatch Alarms and SNS**

- CloudWatch Alarms for automated threshold-based detection.
- SNS notifications for security alert delivery.

**3. Monitoring improvements**

- CloudWatch Logs Insights for detailed event investigation.
- Additional security event categories and more granular monitoring.
- Multi-region monitoring and routing improvements.

**4. Infrastructure quality and testing**

- Unit tests for CDK constructs and event patterns.
- Additional automated infrastructure validation.

These improvements are planned for V2 and are not part of the current V1 deployment.

---

## 11. Final Summary

This implementation establishes a multi-account security architecture that separates centralized audit storage from event-based monitoring.

CloudTrail records Workload management activity and delivers protected audit logs to S3 in Security. EventBridge filters selected security events and forwards them across accounts using a dedicated IAM role. Security-side rules route these events to CloudWatch Logs, where Metric Filters extract security metrics for visualization in a centralized Dashboard.

S3 delivery and the monitoring infrastructure have been deployed and verified. End-to-end event delivery and metric generation remain the final V1 runtime validation steps.

V2 will extend the project with a secure GitHub Actions CI/CD pipeline using AWS OIDC federation, alongside additional monitoring, alerting and automated testing capabilities.