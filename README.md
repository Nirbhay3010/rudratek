# Project Management API
Simple Assessment for RudraTek
A backend service for managing projects with support for querying, filtering, and state transitions.

## Table of Contents
- [Setup Instructions](#setup-instructions)
- [API Documentation](#api-documentation)
- [Architecture](#architecture)
- [Assumptions and Trade-offs](#assumptions-and-trade-offs)
- [AI Usage Disclosure](#ai-usage-disclosure)

## Setup Instructions

### Prerequisites
- Node.js (v18.0.0 or higher recommended)
- npm

### Installation

1. Clone the repository
```bash
git clone <repository-url>
cd RudraTek\ Assessment
```

2. Install dependencies
```bash
npm install
```

3. Start the server
```bash
npm start
```

The server will start on `http://localhost:3000`

### Development Mode
```bash
npm run dev
```
Uses Node.js `--watch` flag for auto-restart on file changes.

### Running Tests
```bash
npm test
```

## API Documentation

### Base URL
```
http://localhost:3000
```

### Response Format
All responses follow this structure:
```json
{
  "success": true|false,
  "data": {...},
  "error": "error message" // only on failure
}
```

### Endpoints

#### 1. Create Project
**POST** `/projects`

Creates a new project with validation.

**Request Body:**
```json
{
  "name": "Website Redesign",
  "clientName": "Acme Corp",
  "status": "active",
  "startDate": "2024-01-15T00:00:00.000Z",
  "endDate": "2024-06-30T00:00:00.000Z",
  "priority": "high"
}
```

**Required Fields:**
- `name` (string): Project name
- `clientName` (string): Client name
- `startDate` (ISO 8601 date): Project start date

**Optional Fields:**
- `status` (enum): One of `active`, `on_hold`, `completed` (default: `active`)
- `endDate` (ISO 8601 date): Project end date (must be after startDate)
- `priority` (enum): One of `low`, `medium`, `high` (default: `medium`)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "name": "Website Redesign",
    "clientName": "Acme Corp",
    "status": "active",
    "startDate": "2024-01-15T00:00:00.000Z",
    "endDate": "2024-06-30T00:00:00.000Z",
    "priority": "high",
    "createdAt": "2024-01-10T12:00:00.000Z",
    "updatedAt": "2024-01-10T12:00:00.000Z"
  }
}
```

**Error Responses:**
- `400 Bad Request`: Invalid input (missing fields, invalid dates, etc.)

---

#### 2. List Projects
**GET** `/projects`

Retrieves all non-deleted projects with optional filtering and sorting.

**Query Parameters:**
- `status` (optional): Filter by status (`active`, `on_hold`, `completed`)
- `search` (optional): Search in project name or client name (case-insensitive)
- `sort` (optional): Sort by field (`createdAt`, `startDate`) - descending order

**Examples:**
```bash
# Get all projects
GET /projects

# Filter by status
GET /projects?status=active

# Search by name or client
GET /projects?search=acme

# Combine filters and sort
GET /projects?status=active&search=website&sort=startDate
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "name": "Website Redesign",
      "clientName": "Acme Corp",
      "status": "active",
      "startDate": "2024-01-15T00:00:00.000Z",
      "endDate": "2024-06-30T00:00:00.000Z",
      "priority": "high",
      "createdAt": "2024-01-10T12:00:00.000Z",
      "updatedAt": "2024-01-10T12:00:00.000Z"
    }
  ],
  "count": 1
}
```

**Error Responses:**
- `400 Bad Request`: Invalid query parameters

---

#### 3. Get Project by ID
**GET** `/projects/:id`

Retrieves a specific project by its ID.

**Parameters:**
- `id` (path): Project UUID

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "name": "Website Redesign",
    "clientName": "Acme Corp",
    "status": "active",
    "startDate": "2024-01-15T00:00:00.000Z",
    "endDate": "2024-06-30T00:00:00.000Z",
    "priority": "high",
    "createdAt": "2024-01-10T12:00:00.000Z",
    "updatedAt": "2024-01-10T12:00:00.000Z"
  }
}
```

**Error Responses:**
- `404 Not Found`: Project does not exist or has been deleted

---

#### 4. Update Project Status
**PATCH** `/projects/:id/status`

Updates the status of a project with state transition validation.

**Request Body:**
```json
{
  "status": "completed"
}
```

**State Transition Rules:**
| From Status | Allowed Transitions |
|------------|---------------------|
| `active` | `on_hold`, `completed` |
| `on_hold` | `active`, `completed` |
| `completed` | None (final state) |

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "name": "Website Redesign",
    "clientName": "Acme Corp",
    "status": "completed",
    "startDate": "2024-01-15T00:00:00.000Z",
    "endDate": "2024-06-30T00:00:00.000Z",
    "priority": "high",
    "createdAt": "2024-01-10T12:00:00.000Z",
    "updatedAt": "2024-01-10T14:30:00.000Z"
  }
}
```

**Error Responses:**
- `400 Bad Request`: Invalid status value
- `404 Not Found`: Project does not exist
- `409 Conflict`: Invalid state transition

---

#### 5. Delete Project
**DELETE** `/projects/:id`

Soft deletes a project (sets `isDeleted` flag). Deleted projects do not appear in list results.

**Response (204 No Content):**
No response body.

**Error Responses:**
- `404 Not Found`: Project does not exist or already deleted

---

### Health Check
**GET** `/health`

Returns server status.

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Server is running",
  "timestamp": "2024-01-10T12:00:00.000Z"
}
```

---

## Architecture

### Project Structure
```
src/
├── config/
│   └── constants.js       # Application constants and enums
├── controllers/
│   └── ProjectController.js   # Request handling and response formatting
├── middleware/
│   └── errorHandler.js    # Global error handling
├── models/
│   └── Project.js         # Project entity definition
├── routes/
│   └── projectRoutes.js   # API route definitions
├── services/
│   └── ProjectService.js  # Business logic layer
├── store/
│   └── ProjectStore.js    # In-memory data store
├── utils/
│   ├── errors.js          # Custom error classes
│   └── validation.js      # Input validation utilities
└── index.js               # Application entry point
```

### Layer Separation

1. **Routes** (`src/routes/`)
   - Define API endpoints
   - Map HTTP methods to controller actions
   - No business logic

2. **Controllers** (`src/controllers/`)
   - Handle HTTP request/response cycle
   - Extract data from requests
   - Format responses
   - Delegate business logic to services

3. **Services** (`src/services/`)
   - Contain all business logic
   - Validate data using validation utilities
   - Orchestrate data store operations
   - Return domain objects

4. **Store** (`src/store/`)
   - Data access layer
   - CRUD operations on in-memory data structure
   - Abstracted as if it were a database

5. **Models** (`src/models/`)
   - Domain entity definitions
   - Data structure and serialization

### Design Decisions

#### In-Memory Store
- Used `Map` for O(1) lookup by ID
- Structured with clear CRUD methods as if persistence existed
- Easy to replace with actual database adapter

#### Soft Delete
- Projects are flagged as `isDeleted` rather than removed
- Preserves data integrity and allows for potential recovery
- Deleted projects excluded from all queries

#### State Machine
- Explicit state transition rules in constants
- Validation prevents invalid transitions
- Clear error messages for failed transitions

#### Error Handling
- Custom `AppError` class for operational errors
- Consistent JSON error format
- Proper HTTP status codes
- Distinction between operational and programming errors

#### Additional Field: Priority
- Justification: In real-world project management, prioritization is essential
- Values: `low`, `medium`, `high`
- Helps teams focus on high-impact projects
- Optional field with sensible default

---

## Assumptions and Trade-offs

### Assumptions
1. **Single Server Instance**: No consideration for distributed systems or race conditions
2. **Data Loss Acceptable**: In-memory store means data is lost on restart (acceptable for assessment)
3. **No Authentication**: API is open (would require auth in production)
4. **No Pagination**: List endpoint returns all results (would need pagination at scale)
5. **UUID as ID**: Using Node.js crypto.randomUUID() for unique identifiers
6. **ISO 8601 Dates**: All dates stored and returned in ISO 8601 format
7. **Case-Insensitive Search**: Search functionality is case-insensitive for better UX

### Trade-offs

#### In-Memory vs Database
**Chosen**: In-memory store with Map structure
**Trade-off**:
- ✅ Simpler to set up and test
- ✅ No external dependencies
- ✅ Fast read/write operations
- ❌ Data lost on restart
- ❌ Not suitable for production
**Justification**: Acceptable for technical assessment; architecture makes database swap straightforward

#### Soft Delete vs Hard Delete
**Chosen**: Soft delete
**Trade-off**:
- ✅ Data preservation
- ✅ Audit trail
- ✅ Reversible operation
- ❌ Slightly more complex queries
- ❌ Storage accumulation
**Justification**: Better matches real-world requirements where data should be recoverable

#### No ORM
**Chosen**: Direct data store access
**Trade-off**:
- ✅ Full control over data operations
- ✅ No magic or hidden behavior
- ✅ Clear query logic
- ❌ More boilerplate code
- ❌ No automatic migrations
**Justification**: Per assignment requirements, avoids ORMs that hide logic

#### Validation at Service Layer
**Chosen**: Validate in service methods
**Trade-off**:
- ✅ Business logic centralized
- ✅ Consistent validation across entry points
- ✅ Easy to test
- ❌ Controller layer is thin
**Justification**: Ensures validation happens regardless of how service is called

#### Async/Await Throughout
**Chosen**: All methods are async
**Trade-off**:
- ✅ Consistent API
- ✅ Easy to swap in async operations (DB calls)
- ✅ Future-proof
- ❌ Slight overhead for synchronous operations
**Justification**: Makes codebase ready for real async operations without refactoring

---

## AI Usage Disclosure

### Tools Used
- **Claude (Anthropic)**: Primary AI assistant for ReadME generation and basic scaffolding

### Purpose and Usage

#### What AI Was Used For:
1. **Project Structure**: Initial scaffolding and folder organization
2. **Boilerplate Code**: Basic Express setup, middleware structure
3. **Documentation**: README template and API documentation format
4. **Test Structure**: Test file organization and test case ideas

#### What Was Modified:
1. **Validation Logic**: Enhanced date validation and error messages
2. **State Transition Rules**: Refined the state machine implementation
3. **Error Handling**: Improved error messages for better clarity
4. **Store Implementation**: Changed from array to Map for better performance
5. **Test Coverage**: Added additional edge case tests

#### What Was Rejected:
1. **Over-abstraction**: AI suggested repository pattern - rejected as unnecessary for this scope
2. **Configuration Files**: Suggested extensive config system - kept minimal
3. **Logging Libraries**: Suggested Winston/Morgan - used simple console.log for scope control
4. **Schema Validation Library**: Suggested Joi/Zod - implemented custom validation to avoid dependencies as this was just for an assignment

### Understanding Level

- Express routing and middleware chain
- Async/await error handling patterns
- In-memory data structure (Map) operations
- State machine pattern for status transitions
- Soft delete implementation
- Input validation logic
- HTTP status code usage
- Node.js native test runner

#### Partially Understand (~80%):
- UUID generation internals (use crypto.randomUUID but don't know low-level implementation)
- Express error handling edge cases in complex scenarios

### Code Explanation Readiness
I can explain:
- Why each layer exists and its responsibility
- How the state transition validation works
- Why soft delete was chosen over hard delete
- How the filtering and sorting logic combines
- Error propagation through the middleware chain
- Trade-offs made in architectural decisions

---

## Testing

Run the test suite:
```bash
npm test
```

### Test Coverage
- ✅ Project creation with validation
- ✅ Status transition rules
- ✅ Filtering and search functionality
- ✅ Error cases (404, 400, 409)
- ✅ Soft delete behavior
- ✅ Date validation
- ✅ Combined query parameters

---

## Future Improvements
(Not implemented due to time constraints but worth considering)

1. **Database Integration**: Replace in-memory store with PostgreSQL/MongoDB
2. **Pagination**: Add limit/offset or cursor-based pagination
3. **Authentication**: JWT-based auth with role permissions
4. **Rate Limiting**: Protect endpoints from abuse
5. **Input Sanitization**: Add XSS protection
6. **Audit Logging**: Track who changed what and when
7. **Full-text Search**: Better search using dedicated search engine
8. **API Versioning**: Support multiple API versions
9. **OpenAPI Spec**: Generate Swagger documentation
10. **Docker**: Containerize the application

---
# rudratek
