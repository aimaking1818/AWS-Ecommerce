# Order processing and recovery

`ORDER_PROCESSING_MODE=local` uses the existing PostgreSQL worker and makes no AWS calls. AWS instances launch with checkout unavailable until the queue, mapping, consumer and notification path have been verified. In AWS mode the API commits the pending order and dispatch intent with checkout before publishing. The worker checks the order and correlation IDs, locks inventory in product order and reuses the original transactional processor. Insufficient stock is a committed business rejection. The SDK and SQS handle infrastructure failures separately.

A database timestamp records dispatch started before contacting SQS. A successful send or receipt records enqueue. A definitive first-attempt rejection clears the dispatch claim so reconciliation can retry. A network timeout, crash or ambiguous send outcome retains the claim for review to avoid blindly re-enqueuing a message that could be in flight or in the DLQ. The worker records receipt before processing so a failed business transaction does not erase it. Existing locally created orders are excluded from AWS reconciliation and AWS orders are excluded from the local worker.

## Operator commands

On an SSM-managed application instance, run the following with the same versioned release and runtime env file.

```sh
docker run --rm --network host --env-file /opt/cloudcommerce/runtime.env \
  "cloudcommerce-backend:$RELEASE" node backend/src/aws/start.js reconcile
```

This command processes at most 100 eligible rows. For a pending order with a dispatch claim but no enqueue marker, check API and Lambda logs by order ID and inspect the source queue and DLQ using the authorized operations role. When delivery is still possible, leave the claim in place. After verifying no live delivery and no DLQ entry, use `reconcile retry-reviewed <orderId>` to reset a claim older than seven minutes and retry that order. When the message is already in the DLQ, fix the cause and redrive it using the approved queue operation. Run the commands only against the intended account and environment.

If SNS fails, the handler reports a partial failure after inventory and order state commit. The retried SQS message skips inventory changes and retries the notification. Redriving a terminal order after fixing SNS permissions uses the same path. Compare `aws_notified_at`, SNS metrics and logs to investigate delivery. SNS can accept a message and the database write can still fail, leading to a duplicate notification.

This design records dispatch state on the order. A transactional outbox could store independently versioned events and make publishing observable through a dedicated consumer. Scheduled reconciliation would require separate scope and approval.
