# Quick Start Guide

## 1. Install Dependencies
```bash
npm install
```

## 2. Start the Server
```bash
npm start
```
Server will be running at `http://localhost:3000`

## 3. Test the API

### Using curl

**Create a project:**
```bash
curl -X POST http://localhost:3000/projects \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Website Redesign",
    "clientName": "Acme Corp",
    "startDate": "2024-01-15T00:00:00.000Z",
    "endDate": "2024-06-30T00:00:00.000Z",
    "priority": "high"
  }'
```

**List all projects:**
```bash
curl http://localhost:3000/projects
```

**Get a specific project (replace PROJECT_ID):**
```bash
curl http://localhost:3000/projects/PROJECT_ID
```

**Update project status:**
```bash
curl -X PATCH http://localhost:3000/projects/PROJECT_ID/status \
  -H "Content-Type: application/json" \
  -d '{"status": "completed"}'
```

**Filter projects:**
```bash
curl "http://localhost:3000/projects?status=active&search=acme"
```

**Delete a project:**
```bash
curl -X DELETE http://localhost:3000/projects/PROJECT_ID
```

## 4. Using Postman

1. Import the `postman_collection.json` file into Postman
2. The collection includes all endpoints with examples
3. Use variables to store project IDs between requests

## 5. Running Tests
```bash
npm test
```

All tests should pass with output showing:
- 17 tests passed
- Test coverage for all major functionality

## Example Workflow

1. **Start server:** `npm start`
2. **Create a project** and note the returned `id`
3. **List projects** to see your created project
4. **Update status** from `active` to `on_hold`
5. **Search** for the project by name
6. **Delete** the project

## Troubleshooting

**Port already in use:**
```bash
# Change the port
PORT=3001 npm start
```

**Tests failing:**
```bash
# Make sure no server is running on port 3000
# Tests use the same store instance
```

## Project Structure Overview
```
src/
├── index.js              # Server entry point
├── routes/               # API endpoints
├── controllers/          # Request handlers
├── services/             # Business logic
├── store/                # Data layer
├── models/               # Entity definitions
├── middleware/           # Error handling
├── utils/                # Validation & errors
└── config/               # Constants
```
