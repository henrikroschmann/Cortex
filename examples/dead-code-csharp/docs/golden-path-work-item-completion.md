# Golden Path: Work Item Completion

Use this as the intended implementation pattern for command-style features in this sample.

## Approved Structure

- `src/Api/*Controller.cs` accepts request DTOs and logs request start with `correlationId`.
- `src/Contracts/*Request.cs` and `*Dto.cs` keep external shapes separate from domain models.
- `src/Domain/*Service.cs` owns business rules and publishes events.
- `src/Events/*Completed.cs` carries workflow events between services.
- `src/ReviewService/*Subscriber.cs` handles asynchronous projections for the second service.
- `scenarios/*Scenario.cs` provides a runnable feature-shaped verification path.

## Pattern

1. Controller receives a command.
2. Controller logs request entry with correlation id.
3. Domain service validates policy.
4. Domain service persists through infrastructure.
5. Domain service publishes an event.
6. A second service consumes the event or receives a request through a client.
7. Scenario verifies the public DTO returned by the controller.

## Intentional Anti-Patterns

- `ReviewProjectionSubscriber` mutates state without structured logs or metrics.
- `legacy-sync-enabled` remains configured even though it only logs a rollback placeholder.
- `LegacyWorkItemDto` and `LegacyCsvExporter` show old integration shapes that should be cleanup candidates.
