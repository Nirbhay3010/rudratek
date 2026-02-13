#!/bin/bash

# Project Management API - Example Commands
# Make sure the server is running: npm start

BASE_URL="http://localhost:3000"

echo "================================"
echo "Project Management API Examples"
echo "================================"
echo ""

# Health Check
echo "1. Health Check"
echo "Command: curl $BASE_URL/health"
curl -s $BASE_URL/health | jq .
echo ""
echo ""

# Create Project 1
echo "2. Create Project (Website Redesign)"
echo "Command: curl -X POST $BASE_URL/projects -H 'Content-Type: application/json' -d '{...}'"
PROJECT_1=$(curl -s -X POST $BASE_URL/projects \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Website Redesign",
    "clientName": "Acme Corp",
    "startDate": "2024-01-15T00:00:00.000Z",
    "endDate": "2024-06-30T00:00:00.000Z",
    "priority": "high"
  }')
echo $PROJECT_1 | jq .
PROJECT_1_ID=$(echo $PROJECT_1 | jq -r '.data.id')
echo "Saved ID: $PROJECT_1_ID"
echo ""
echo ""

# Create Project 2
echo "3. Create Project (Mobile App)"
echo "Command: curl -X POST $BASE_URL/projects -H 'Content-Type: application/json' -d '{...}'"
PROJECT_2=$(curl -s -X POST $BASE_URL/projects \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mobile App Development",
    "clientName": "Tech Startup Inc",
    "startDate": "2024-02-01T00:00:00.000Z",
    "priority": "medium"
  }')
echo $PROJECT_2 | jq .
PROJECT_2_ID=$(echo $PROJECT_2 | jq -r '.data.id')
echo "Saved ID: $PROJECT_2_ID"
echo ""
echo ""

# Create Project 3
echo "4. Create Project (API Integration)"
echo "Command: curl -X POST $BASE_URL/projects -H 'Content-Type: application/json' -d '{...}'"
PROJECT_3=$(curl -s -X POST $BASE_URL/projects \
  -H "Content-Type: application/json" \
  -d '{
    "name": "API Integration",
    "clientName": "Enterprise Solutions",
    "startDate": "2024-03-01T00:00:00.000Z",
    "status": "on_hold",
    "priority": "low"
  }')
echo $PROJECT_3 | jq .
PROJECT_3_ID=$(echo $PROJECT_3 | jq -r '.data.id')
echo "Saved ID: $PROJECT_3_ID"
echo ""
echo ""

# List All Projects
echo "5. List All Projects"
echo "Command: curl $BASE_URL/projects"
curl -s $BASE_URL/projects | jq .
echo ""
echo ""

# Filter by Status
echo "6. Filter by Status (active)"
echo "Command: curl '$BASE_URL/projects?status=active'"
curl -s "$BASE_URL/projects?status=active" | jq .
echo ""
echo ""

# Search Projects
echo "7. Search Projects (acme)"
echo "Command: curl '$BASE_URL/projects?search=acme'"
curl -s "$BASE_URL/projects?search=acme" | jq .
echo ""
echo ""

# Get Specific Project
echo "8. Get Project by ID"
echo "Command: curl $BASE_URL/projects/$PROJECT_1_ID"
curl -s $BASE_URL/projects/$PROJECT_1_ID | jq .
echo ""
echo ""

# Update Status
echo "9. Update Project Status (active -> completed)"
echo "Command: curl -X PATCH $BASE_URL/projects/$PROJECT_1_ID/status -H 'Content-Type: application/json' -d '{...}'"
curl -s -X PATCH $BASE_URL/projects/$PROJECT_1_ID/status \
  -H "Content-Type: application/json" \
  -d '{"status": "completed"}' | jq .
echo ""
echo ""

# Try Invalid Transition (should fail)
echo "10. Try Invalid Transition (completed -> active) - Should Fail"
echo "Command: curl -X PATCH $BASE_URL/projects/$PROJECT_1_ID/status -H 'Content-Type: application/json' -d '{...}'"
curl -s -X PATCH $BASE_URL/projects/$PROJECT_1_ID/status \
  -H "Content-Type: application/json" \
  -d '{"status": "active"}' | jq .
echo ""
echo ""

# Update Status 2
echo "11. Update Project Status (on_hold -> active)"
echo "Command: curl -X PATCH $BASE_URL/projects/$PROJECT_3_ID/status -H 'Content-Type: application/json' -d '{...}'"
curl -s -X PATCH $BASE_URL/projects/$PROJECT_3_ID/status \
  -H "Content-Type: application/json" \
  -d '{"status": "active"}' | jq .
echo ""
echo ""

# Combined Filters
echo "12. Combined Filters (status=active, search=app, sort=startDate)"
echo "Command: curl '$BASE_URL/projects?status=active&search=app&sort=startDate'"
curl -s "$BASE_URL/projects?status=active&search=app&sort=startDate" | jq .
echo ""
echo ""

# Delete Project
echo "13. Delete Project"
echo "Command: curl -X DELETE $BASE_URL/projects/$PROJECT_2_ID"
curl -s -X DELETE $BASE_URL/projects/$PROJECT_2_ID -w "\nHTTP Status: %{http_code}\n"
echo ""
echo ""

# List After Delete
echo "14. List Projects After Delete (should not include deleted project)"
echo "Command: curl $BASE_URL/projects"
curl -s $BASE_URL/projects | jq .
echo ""
echo ""

# Try to Get Deleted Project (should fail)
echo "15. Try to Get Deleted Project - Should Return 404"
echo "Command: curl $BASE_URL/projects/$PROJECT_2_ID"
curl -s $BASE_URL/projects/$PROJECT_2_ID | jq .
echo ""
echo ""

echo "================================"
echo "All Examples Completed!"
echo "================================"
