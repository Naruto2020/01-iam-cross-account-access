## Monitoring and Audit Security Decisions

### 1. Isolate Centralized Audit Logs

**Decision:** Store centralized CloudTrail audit logs in the Security account instead of the Workload account.

**Rationale:** If the Workload account is compromised, keeping audit logs in a separate Security account reduces the attacker's ability to modify or delete the evidence of their activity.

### 2. Restrict Access to Centralized Logs

**Decision:** Do not grant Workload account users or roles broad access to the centralized audit-log bucket.

The S3 bucket policy should allow the required CloudTrail service log delivery while restricting unauthorized access and modification.

**Rationale:** Separate log storage is only effective if the compromised Workload account cannot also compromise the stored logs.

### 3. Protect Log Retention and Integrity

**Decision:** Consider S3 Object Lock Compliance mode for centralized audit logs.

**Rationale:** Compliance mode prevents deletion or shortening of retention during the configured retention period, including by the account root user.

**Additional measure:** Use CloudTrail log file integrity validation to help detect modifications or deletion of delivered log files.

### 4. Separate Monitoring Responsibilities

**Decision:** Use distinct services for recording, event matching and threshold-based monitoring:

- CloudTrail records API activity.
- EventBridge matches and routes relevant events.
- CloudWatch metrics track numerical measurements.
- CloudWatch alarms evaluate thresholds and trigger configured actions.

**Rationale:** Separating these responsibilities makes the monitoring architecture easier to understand and maintain.

### 5. Control Monitoring Costs

**Decision:** Do not deploy monitoring infrastructure or enable potentially billable features without first reviewing pricing and obtaining explicit approval.

**Rationale:** The current project phase must avoid unexpected AWS charges.