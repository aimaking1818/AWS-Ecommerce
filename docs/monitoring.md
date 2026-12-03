# Monitoring CloudCommerce

Set `enable_monitoring=true` in an approved plan to create the dashboard, infrastructure SNS topic and alarms for enabled tiers. The optional EC2 host agent ships cloud-init and package logs and publishes ASG memory/root-filesystem metrics. Enable it only after reviewing custom telemetry costs, then promote a launch template containing the agent. EC2 basic metrics use five-minute alarm periods. Detailed EC2 monitoring would provide finer sampling at additional cost. Backend, Lambda and optional EC2 logs default to seven days. Infrastructure email requires an approved address and a separate SNS confirmation. The order topic is independent.

| Tier | Dashboard data and first response |
|---|---|
| EC2 | CPU and status checks, with optional memory and disk. Check ASG activities and inspect the node through SSM. |
| ALB | Healthy/unhealthy targets, requests, latency, and separate ALB and target 5xx counts. ALB 5xx usually warrant origin, target health or network checks. Target 5xx warrant application logs and readiness checks. |
| RDS | CPU, connections, free storage and memory. Inspect PostgreSQL activity and aggregate connection pool sizes. |
| SQS | Visible backlog, in-flight messages, oldest age and DLQ depth. A visible message awaits a worker. In-flight messages are hidden for their visibility timeout. Compare age with Lambda throttles and processing logs. |
| Lambda | Invocations, errors, duration, throttles and concurrency. AWS Errors primarily counts invocation failures. Partial-batch record failures also require application logs and queue metrics. Reserved concurrency 2 and a pool of 1 per execution environment limit database pressure. |

Thresholds are defaults for a small lab and can be changed via `monitoring_thresholds`. Most alerts require two of three five-minute datapoints. Missing healthy-target measurements are treated as breaching; sparse error counters are treated as healthy. Test alarm state changes with a dedicated temporary alarm or a controlled synthetic scenario after approval. Read SQS attributes and metrics to diagnose queues without receiving, hiding or deleting messages.

```mermaid
flowchart LR
  EC2 --> Metrics[CloudWatch metrics]
  ALB --> Metrics
  RDS --> Metrics
  SQS --> Metrics
  Lambda --> Metrics
  Metrics --> Dashboard[CloudCommerce dashboard]
  Metrics --> Alarms[Threshold alarms] --> SNS[Infrastructure alerts topic]
  Backend --> Logs[CloudWatch Logs]
  Lambda --> Logs
  Agent[Optional EC2 agent] --> Logs
```

## Logs Insights

Start with a short time range and select only the backend or Lambda log groups you need. Use the request ID from the API response, then compare the checkout log's order ID and correlation ID with the Lambda log.

```sql
# Backend 500s
fields @timestamp, requestId, route, status
| filter event = "http.request" and status = 500
| sort @timestamp desc
| limit 50
```

```sql
# Authentication failures and rejected access
fields @timestamp, requestId, route, status
| filter event = "http.request" and status in [401, 403]
| sort @timestamp desc
| limit 50
```

```sql
# Order processing failures and rejections
fields @timestamp, service, correlationId, orderId, event, code
| filter event in ["order.dispatch_pending", "order.message_failed", "order.notification_failed"] or status = "REJECTED"
| sort @timestamp desc
| limit 50
```

```sql
# Slow requests and drill-down
fields @timestamp, requestId, correlationId, orderId, event, durationMs
| filter durationMs > 1000 or requestId = "REQUEST_ID" or orderId = 123
| sort @timestamp desc
| limit 50
```
