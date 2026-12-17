# E2E Test — Global IAM Events Monitoring

## 1. Objective

The purpose of this test is to verify the collection and centralization of global IAM events generated in the **Workload** account, in the `us-east-1` region, and forwarded to the **Security** account in `eu-west-1`.

The event used for this test is `CreatePolicy`.

The objective is to validate the entire monitoring pipeline:

1. Event generation by CloudTrail.
2. Event detection by an EventBridge rule in the Workload account.
3. Cross-account and cross-region forwarding to the Security account.
4. Event reception by EventBridge in the Security account.
5. Centralization in CloudWatch Logs.
6. CloudWatch metric generation based on the received event.

## 2. Test Architecture

| Element | Value |
|---|---|
| Source account | Workload (`494166748570`) |
| Source region | `us-east-1` |
| Destination account | Security (`631749621147`) |
| Destination region | `eu-west-1` |
| Tested event | `CreatePolicy` |
| CloudWatch Logs group | `/security/v2/iam` |
| Metric namespace | `SecurityAudit/IAM` |
| Metric | `CreatePolicyCount` |

### Event Flow

```text
Workload Account (us-east-1)
        |
        v
CloudTrail
        |
        v
EventBridge - GlobalIamMonitoringRule
        |
        | EventBridgeIamGlobalForwardingRole
        v
Security Account (eu-west-1)
        |
        v
EventBridge - WorkloadGlobalIamMonitoringRule
        |
        v
CloudWatch Logs
/security/v2/iam
        |
        v
Metric Filter
CreatePolicyCount
        |
        v
CloudWatch Metrics
SecurityAudit/IAM
```

## 3. Test Execution and Evidence

### 01 — CloudTrail: Global IAM Event Generation

The test consists of creating an IAM policy in the Workload account.

**Account:** Workload  
**Region:** `us-east-1`  
**Event:** `CreatePolicy`

The CloudTrail Event History confirms that a `CreatePolicy` event was generated in the `us-east-1` region.

The policy used for this test is `E2E-EventBridge-Test-Global-20261217`.

This initial verification confirms that the IAM event is correctly recorded by CloudTrail in the source region.

![CloudTrail CreatePolicy event in the Workload account](images/monitoring-test01-global-iam-event-active-us2026-12-17%20193808.png)

### 02 — EventBridge Workload: Global Monitoring Rule

**Rule:** `GlobalIamMonitoringRule`  
**Bus:** `default`  
**Region:** `us-east-1`  
**Status:** Enabled

This rule detects IAM events matching the `iamMonitoringEventPattern`.

It is configured to capture the following events:

- `CreatePolicy`
- `AttachRolePolicy`
- `PutRolePolicy`

The rule is deployed in `us-east-1` to detect global IAM events observed in this region.

This verification confirms that the regional detection rule is correctly configured and enabled.

![Global IAM monitoring rule in the Workload account](images/monitoring-test02-evenbridge-rule-us-active-2026-12-17%20194244.png)

### 03 — EventBridge Workload: Forwarding Target

**IAM Role:** `EventBridgeIamGlobalForwardingRole`

The rule target is configured to point to the `default` event bus of the Security account in the `eu-west-1` region.

The forwarding operation uses the dedicated IAM role `EventBridgeIamGlobalForwardingRole`.

This role allows the EventBridge service to publish events to the destination event bus using the `events:PutEvents` action.

This configuration enables event forwarding between two different AWS accounts and regions.

![EventBridge Workload cross-account forwarding target](images/monitoring-test02bis-evenbridge-target-security-custum-bus-2026-12-17%20194734.png)

### 04 — EventBridge Security: Event Reception

**Rule:** `WorkloadGlobalIamMonitoringRule`  
**Account:** Security  
**Region:** `eu-west-1`  
**Bus:** `default`  
**Target:** `/security/v2/iam`

In the Security account, the `WorkloadGlobalIamMonitoringRule` receives events originating from the Workload account.

The rule is configured on the `default` event bus and filters IAM events matching the defined event pattern.

Matching events are then forwarded to the `/security/v2/iam` CloudWatch Logs group.

This verification confirms that the central Security account has a properly configured event reception rule.

![EventBridge Security global IAM event reception rule](images/monitoring-test03-security-eventbridge-rule-eu-2026-12-17%20195507.png)

### 05 — CloudWatch Logs: JSON Event

**Log Group:** `/security/v2/iam`

The forwarded event appears in CloudWatch Logs in the Security account.

The JSON payload makes it possible to verify the event's origin and nature through the following fields:

- `account`: Workload account ID.
- `region`: `us-east-1`.
- `source`: `aws.iam`.
- `detail.eventSource`: `iam.amazonaws.com`.
- `detail.eventName`: `CreatePolicy`.
- `detail.requestParameters.policyName`: name of the created policy.

The event appeared in CloudWatch Logs approximately two seconds after its CloudTrail event timestamp.

This step confirms that the event successfully passed through the EventBridge forwarding pipeline and was centralized in the Security account.

![Centralized IAM JSON event in CloudWatch Logs](images/monitoring-test04-cloudwatch-log-event-content-2026-12-17%20201247.png)

### 06 — CloudWatch Logs: Metric Filter

**Metric Filter:** `CreatePolicyCount`  
**Namespace:** `SecurityAudit/IAM`

A metric filter is configured on the `/security/v2/iam` log group.

It uses the following filter pattern:

```text
{ $.detail.eventName = "CreatePolicy" }
```

This filter detects `CreatePolicy` events and publishes a metric with a value of `1` for each matching event.

The metric is published in the `SecurityAudit/IAM` namespace.

This configuration makes it possible to transform centralized IAM events from CloudWatch Logs into measurable data that can be monitored through CloudWatch Metrics.

![CloudWatch CreatePolicyCount metric filter configuration](images/monitoring-test05-cloudwatch-check-event-metrics-2026-12-17%20201813.png)

### 07 — CloudWatch: Dashboard Metric

**Namespace:** `SecurityAudit/IAM`  
**Metric:** `CreatePolicyCount`

The `CreatePolicyCount` metric is available in CloudWatch Metrics.

A metric datapoint is visible on the graph around `16:21 UTC`, corresponding to the test execution on December 17, 2026.

This final verification confirms that the metric filter successfully processed the received event and generated a CloudWatch metric datapoint.

![CloudWatch CreatePolicyCount metric datapoint](images/monitoring-test06-cloudwatch-dashboard-2026-12-17%20202327.png)

## 4. Test Results

**E2E test successfully completed for the `CreatePolicy` IAM event.**

The complete monitoring pipeline has been validated:

- CloudTrail recorded the event in the Workload account, in `us-east-1`.
- EventBridge Workload detected the event.
- Cross-account and cross-region forwarding to Security worked successfully.
- EventBridge Security received the event.
- CloudWatch Logs stored the JSON event in `/security/v2/iam`.
- The metric filter generated a datapoint for `CreatePolicyCount`.

The test demonstrates that global IAM events can be collected from the Workload account, even when they are observed in a region different from the infrastructure's primary region, and then centralized in the Security account.

## 5. Test Limitations

This test validates only the `CreatePolicy` scenario.

The following events are configured in the infrastructure but have not been individually tested:

- `AttachRolePolicy`
- `PutRolePolicy`

The following CloudTrail monitoring events have also not been tested:

- `StopLogging`
- `DeleteTrail`
- `UpdateTrail`

Therefore, this test should not be considered a comprehensive validation of every configured security event.

It validates the end-to-end operation for one global IAM event generated in `us-east-1` and centralized in `eu-west-1`.

## 6. Test Information

| Information | Value |
|---|---|
| Date | December 17, 2026 |
| Time | Approximately 16:21 UTC |
| Event | `CreatePolicy` |
| Test policy | `E2E-EventBridge-Test-Global-20261217` |
| Source account | Workload |
| Source region | `us-east-1` |
| Central account | Security |
| Central region | `eu-west-1` |
| CloudWatch Logs group | `/security/v2/iam` |
| Metric | `CreatePolicyCount` |
