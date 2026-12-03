# SQS, Lambda, SNS and the dead-letter queue

SQS buffers order IDs while Lambda workers process messages. The standard queue can deliver duplicates. It uses SQS-managed encryption, four-day default retention, and a 361-second visibility timeout, six times the Lambda timeout plus the batching window. After five receives, unsuccessful messages move to the encrypted 14-day DLQ. Limit access to the source queue and inspect or redrive only after resolving the underlying failure.

Lambda runs Node.js 24 in the private application subnets, with the existing Lambda security group. It uses TLS to reach RDS and Secrets Manager through the NAT route. The SQS poller invokes Lambda and submits batch item failures for individual messages. Batch size defaults to two with a one-second window. Reserved and mapping concurrency are both two. CloudWatch retains structured execution logs for 14 days.

```mermaid
sequenceDiagram
  participant API
  participant RDS
  participant SQS
  participant Lambda
  participant SNS
  API->>RDS: Commit pending order
  API->>SQS: Publish order ID and correlation ID
  SQS->>Lambda: Deliver batch
  Lambda->>RDS: Lock order and commit stock/status
  Lambda->>SNS: Publish synthetic admin notification
  Lambda->>SQS: Report failed message IDs
```

```mermaid
flowchart LR
  Queue[Source queue] --> Lambda
  Lambda -->|Transient failure| Queue
  Lambda -->|Committed and notification recorded| Done[Message removed]
  Queue -->|Receive limit reached| DLQ[Dead-letter queue]
  DLQ -->|Operator reviews and fixes cause| Queue
```

The EC2 role sends only to the source queue. The Lambda role consumes that queue and publishes only to the order topic. Network permissions allow the Lambda service to manage its ENIs. Configure the administrator email endpoint only after approval, then wait for confirmation. SNS accepting a publication and delivering a confirmed email are separate outcomes. A lost acknowledgement can lead to a duplicate notification. SNS never receives a shipping address, email address or payment data.
